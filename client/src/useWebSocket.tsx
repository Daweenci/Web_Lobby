import { useCallback, useEffect, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { useGame } from './game/gameStore';
import { refreshSession } from './session';
import { friendHandlers, friendRequests } from './socket/friends';
import { gameHandlers, gameRequests } from './socket/game';
import { lobbyHandlers, lobbyRequests } from './socket/lobby';
import { cancelThemeSave, profileHandlers, profileRequests } from './socket/profile';
import { merge, type Data } from './socket/types';
import { useStore } from './store';
import type { ClientMessage } from './structs';
import { MessageTypes, Page } from './structs';
import { t, tServer, type TranslationKey } from './i18n';
import { applyTheme } from './theme';

// Die eine Verbindung zum Server: verbinden, neu verbinden, Sitzung erneuern. Was mit
// den einzelnen Nachrichten passiert, steht pro Bereich in socket/.

// Close-Codes des Servers
const CLOSE_DUPLICATE_LOGIN = 1008;
const CLOSE_SESSION_ENDED = 4001;

const CONNECTION_TOAST = 'connection';
const MAX_RECONNECT_DELAY = 10_000;

// Die Tokens liegen in HttpOnly-Cookies. Scripte können sie nicht lesen, der
// Browser schickt sie beim Handshake und bei /auth/* selbst mit.
const wsUrl = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;

const handlers = merge(lobbyHandlers, friendHandlers, gameHandlers, profileHandlers, {
  [MessageTypes.ResponseError]: (data) => {
    const raw = typeof data.error === 'string' ? data.error : '';
    const code = typeof data.code === 'string' ? data.code : '';
    const msg = tServer(code, data.params, raw) || t('toast.errorFallback');
    const isGemini = code.startsWith('srv.gemini')
      || code === 'srv.botsCantAnswer'
      || code.startsWith('srv.blankedGemini')
      || raw.includes('Google Gemini');
    if (isGemini) {
      toast.warning(msg, { duration: 5500 });
    } else {
      toast(msg);
    }
  },
});

export function useWebSocket() {

  const ws = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | undefined>(undefined);
  const reconnectAttempts = useRef(0);
  const isNewPlayer = useRef(false); // gerade registriert, für die Begrüßung

  useEffect(() => {
    const handleUnload = () => {
      if (!ws.current) return;
      ws.current.onclose = null;
      ws.current.close();
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  // Nach einem Abbruch immer wieder versuchen, mit wachsendem Abstand. Der Server
  // hält den Platz in der Lobby eine Minute frei.
  const scheduleReconnect = () => {
    const delay = Math.min(1000 * 2 ** reconnectAttempts.current, MAX_RECONNECT_DELAY);
    reconnectAttempts.current++;
    toast.loading(t('toast.connectionLost'), { id: CONNECTION_TOAST });
    window.clearTimeout(reconnectTimer.current);
    reconnectTimer.current = window.setTimeout(() => connect(), delay);
  };

  const handleUnreachable = () => {
    if (useStore.getState().currentPage === Page.Auth) toast(t('auth.serverUnreachable'));
    else scheduleReconnect();
  };

  const endSession = (messageKey: TranslationKey) => {
    useStore.getState().resetSession();
    toast.dismiss(CONNECTION_TOAST);
    reconnectAttempts.current = 0;
    toast(t(messageKey));
  };

  // Kommt nach jedem Verbinden: der ganze Stand auf einmal
  const welcome = (data: Data) => {
    useStore.getState().setPlayer(data.player);
    toast.dismiss(CONNECTION_TOAST);
    // Ein Spiel, das inzwischen vorbei ist oder bei dem man von außen zugeschaut hat, ist weg
    if (!data.lobby?.playing) useGame.getState().reset();
    if (data.lobby) {
      useStore.getState().enterLobby({ lobby: data.lobby, chatMessages: data.chatHistory });
    } else {
      if (useStore.getState().currentPage === Page.InLobby) toast(t('toast.noLongerInLobby'));
      useStore.getState().resetLobbyState(Page.MainMenu);
    }
    // Mit der alten Verbindung sind auch deren Einladungen verfallen
    useStore.getState().setPendingInvites([]);
    if (isNewPlayer.current) toast(t('toast.welcome', { name: data.player.name }));
    else if ((data.code || data.message) && reconnectAttempts.current === 0) toast(tServer(data.code, data.params, data.message));
    isNewPlayer.current = false;
    reconnectAttempts.current = 0;
    if (data.lobbies) useStore.getState().setBroadcastedLobbies(data.lobbies);
    if (data.pendingFriendRequests) useStore.getState().setPendingFriendRequests(data.pendingFriendRequests);
    if (data.friendsList) useStore.getState().setFriendsList(data.friendsList);
    useStore.getState().resetPrivateChats(data.unreadMessages);
    useStore.getState().setBotPresets(data.botPresets);
    useStore.getState().setHasApiKey(data.hasApiKey);
    useStore.getState().setKeySaver(Boolean(data.keySaver));
    useStore.getState().setOwnPicture(data.ownPicture);
    applyTheme(data.theme);
  };

  const connect = (afterRefresh = false) => {
    window.clearTimeout(reconnectTimer.current);
    // Immer neu verbinden, die alte Verbindung kann zu einer anderen Sitzung gehören
    if (ws.current) {
      ws.current.onopen = null;
      ws.current.onmessage = null;
      ws.current.onerror = null;
      ws.current.onclose = null;
      ws.current.close();
      ws.current = null;
    }

    const socket = new WebSocket(wsUrl);
    ws.current = socket;
    // Ohne gültiges Access-Token lehnt der Server schon den Handshake ab. Es lebt
    // nur 15 Minuten, deshalb erst einmal erneuern und noch einmal versuchen.
    let opened = false;

    socket.onopen = () => {
      opened = true; // der Server schickt von sich aus "welcome"
    };

    socket.onmessage = (event) => {
      if (ws.current !== socket) return;
      const data = JSON.parse(event.data);
      // Im Spiel kommt mehrmals pro Sekunde ein neuer Stand
      if (data.type !== MessageTypes.ResponseGameUpdate) console.log('WebSocket message received:', data);

      if (data.type === MessageTypes.ResponseWelcome) welcome(data);
      else if (handlers[data.type]) handlers[data.type](data);
      else console.warn('Unknown message type:', data.type);
    };

    socket.onerror = (err) => {
      if (ws.current !== socket || !opened) return; // abgelehnter Handshake: siehe onclose
      console.error('WebSocket error:', err);
    };

    socket.onclose = (event) => {
      if (ws.current !== socket) return;
      console.log('WebSocket closed', event.code, event.reason);
      ws.current = null;
      if (!opened) {
        if (afterRefresh) {
          handleUnreachable();
          return;
        }
        refreshSession().then((result) => {
          if (ws.current) return; // inzwischen hat sich der Nutzer angemeldet
          if (result === 'ok') connect(true);
          else if (result === 'unreachable') handleUnreachable();
          else if (useStore.getState().currentPage !== Page.Auth) endSession('toast.sessionExpired');
        });
        return;
      }
      if (event.code === CLOSE_DUPLICATE_LOGIN) {
        endSession('toast.duplicateLogin');
      } else if (event.code === CLOSE_SESSION_ENDED) {
        endSession('toast.sessionEnded');
      } else {
        scheduleReconnect();
      }
    };
  };

  const sendMessage = useCallback((msg: ClientMessage) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(msg));
      return true;
    }
    console.error('WebSocket is not connected');
    toast(t('toast.notConnected'));
    return false;
  }, []);

  // Was der Client schicken kann, pro Bereich. Bleibt über alle Renders gleich.
  const requests = useMemo(() => ({
    ...lobbyRequests(sendMessage),
    ...friendRequests(sendMessage),
    ...gameRequests(sendMessage),
    ...profileRequests(sendMessage),
  }), [sendMessage]);

  const logout = async () => {
    // Nur der Server kann die Cookies löschen und die Sitzung beenden
    const ok = await fetch('/auth/logout', { method: 'POST' }).then((r) => r.ok, () => false);
    if (!ok) {
      toast(t('toast.logoutFailed'));
      return;
    }
    window.clearTimeout(reconnectTimer.current);
    cancelThemeSave();
    if (ws.current) {
      ws.current.onopen = null;
      ws.current.onmessage = null;
      ws.current.onerror = null;
      ws.current.onclose = null;
      ws.current.close();
      ws.current = null;
    }
    toast.dismiss();
    useStore.getState().resetSession();
  };

  useEffect(() => {
    // Laufende Sitzung fortsetzen, auch in einem neuen Tab
    connect();

    return () => {
      window.clearTimeout(reconnectTimer.current);
      if (ws.current) {
        ws.current.onopen = null;
        ws.current.onmessage = null;
        ws.current.onerror = null;
        ws.current.onclose = null;
        ws.current.close();
        ws.current = null;
      }
    };
    // Nur einmal beim Öffnen: connect ist bei jedem Rendern neu und würde sonst ständig neu verbinden
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    connect: (newPlayer = false) => {
      isNewPlayer.current = newPlayer;
      connect();
    },
    logout,
    ...requests,
  };
}
