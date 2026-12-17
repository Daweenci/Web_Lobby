import { useCallback, useRef, useEffect } from 'react';
import type { ClientMessage, CustomBotConfig, LobbySettings, Player, LobbyInvite } from './structs';
import { MessageTypes, Page } from './structs';
import { toast } from 'sonner';
import { useStore } from './store';
import { useGame } from './game/gameStore';
import type { Move } from './game/types';
import { refreshSession } from './session';
import { applyTheme, type Theme } from './theme';

// Close-Codes des Servers
const CLOSE_DUPLICATE_LOGIN = 1008;
const CLOSE_SESSION_ENDED = 4001;

const CONNECTION_TOAST = 'connection';
const MAX_RECONNECT_DELAY = 10_000;

// Die Tokens liegen in HttpOnly-Cookies. Scripte können sie nicht lesen, der
// Browser schickt sie beim Handshake und bei /auth/* selbst mit.
const wsUrl = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;

// Wer tippt, meldet sich alle zwei Sekunden. Bleibt das aus, verschwindet die Anzeige
const TYPING_TIMEOUT = 5000;
const typingTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

function showFriendTyping(friendID: string, isTyping: boolean) {
  const { setFriendTyping } = useStore.getState();
  clearTimeout(typingTimeouts.get(friendID));
  if (isTyping) typingTimeouts.set(friendID, setTimeout(() => setFriendTyping(friendID, false), TYPING_TIMEOUT));
  setFriendTyping(friendID, isTyping);
}

export function useWebSocket() {

  const ws = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | undefined>(undefined);
  const themeTimer = useRef<number | undefined>(undefined);
  const reconnectAttempts = useRef(0);
  const isNewPlayer = useRef(false); // gerade registriert, für die Begrüßung

  const getPlayersLeft = (prev: Player[] = [], next: Player[] = []) => {
    return prev.filter(
      (p) => !next.some((player) => player.id === p.id)
    );
  };

  const getPlayersJoined = (prev: Player[] = [], next: Player[] = []) => {
    return next.filter(
      (p) => !prev.some((pp) => pp.id === p.id)
    );
  };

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
    toast.loading('Connection lost, reconnecting...', { id: CONNECTION_TOAST });
    window.clearTimeout(reconnectTimer.current);
    reconnectTimer.current = window.setTimeout(() => connect(), delay);
  };

  const handleUnreachable = () => {
    if (useStore.getState().currentPage === Page.Auth) toast('Server is not reachable');
    else scheduleReconnect();
  };

  const endSession = (message: string) => {
    useStore.getState().resetSession();
    toast.dismiss(CONNECTION_TOAST);
    reconnectAttempts.current = 0;
    toast(message);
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

      switch (data.type) {

        case MessageTypes.ResponseWelcome:
          useStore.getState().setPlayer(data.player);
          toast.dismiss(CONNECTION_TOAST);
          // Ein Spiel, das inzwischen vorbei ist oder bei dem man von außen zugeschaut hat, ist weg
          if (!data.lobby?.playing) useGame.getState().reset();
          if (data.lobby) {
            useStore.getState().enterLobby({ lobby: data.lobby, chatMessages: data.chatHistory });
          } else {
            if (useStore.getState().currentPage === Page.InLobby) toast('You are no longer in the lobby');
            useStore.getState().resetLobbyState(Page.MainMenu);
          }
          // Mit der alten Verbindung sind auch deren Einladungen verfallen
          useStore.getState().setPendingInvites([]);
          if (isNewPlayer.current) toast(`Welcome, ${data.player.name}!`);
          else if (data.message && reconnectAttempts.current === 0) toast(data.message);
          isNewPlayer.current = false;
          reconnectAttempts.current = 0;
          if (data.lobbies) useStore.getState().setBroadcastedLobbies(data.lobbies);
          if (data.pendingFriendRequests) useStore.getState().setPendingFriendRequests(data.pendingFriendRequests);
          if (data.friendsList) useStore.getState().setFriendsList(data.friendsList);
          useStore.getState().resetPrivateChats(data.unreadMessages);
          useStore.getState().setBotPresets(data.botPresets);
          useStore.getState().setHasApiKey(data.hasApiKey);
          useStore.getState().setOwnPicture(data.ownPicture);
          applyTheme(data.theme);
          break;

        case MessageTypes.ResponseAvatarChanged:
          useStore.getState().changeAvatar(data.playerID, data.avatar);
          // Ein Pfad ist immer das zuletzt hochgeladene Bild
          if (data.playerID === useStore.getState().player.id && data.avatar.startsWith('/')) {
            useStore.getState().setOwnPicture(data.avatar);
          }
          break;

        case MessageTypes.ResponseLobbyList:
          useStore.getState().setBroadcastedLobbies(data.lobbies);
          break;

        case MessageTypes.ResponseLobbyListed:
          useStore.getState().upsertBroadcastedLobby(data.lobby);
          break;

        case MessageTypes.ResponseLobbyUnlisted:
          useStore.getState().removeBroadcastedLobby(data.lobbyID);
          break;

        case MessageTypes.ResponseLobbyCreated:
          useStore.getState().enterLobby({ lobby: data.lobby });
          toast('Lobby created successfully');
          break;

        case MessageTypes.ResponseJoinLobbySuccessful:
          useStore.getState().enterLobby({ lobby: data.lobby, chatMessages: data.chatHistory });
          useStore.getState().removeInvite(data.lobby.id);
          toast.dismiss();
          toast('Joined lobby successfully');
          break;

        case MessageTypes.ResponseJoinLobbyFailed:
          useGame.getState().watch(null);
          if (data.wrongPassword) useStore.getState().setFormError('joinPassword', data.message);
          else toast(data.message || 'Failed to join lobby');
          break;

        case MessageTypes.ResponseLobbyUpdated: {
          const store = useStore.getState();

          const prevLobby = store.lobby;
          const newLobby = data.lobby;

          // Verspätete Updates einer bereits verlassenen Lobby ignorieren
          if (prevLobby.id !== newLobby.id) break;

          const leftPlayers = getPlayersLeft(
            prevLobby.players,
            newLobby.players
          );

          const joinedPlayers = getPlayersJoined(
            prevLobby.players,
            newLobby.players
          );

          // Während eines Spiels meldet der Server selbst, wer geht und wer zuschaut
          if (!prevLobby.playing && !newLobby.playing) {
            leftPlayers.forEach((p) => {
              toast(`${p.name} left the lobby`);
            });

            joinedPlayers.forEach((p) => {
              toast(`${p.name} joined the lobby`);
            });
          }

          if (newLobby.adminID !== prevLobby.adminID) {
            const admin = newLobby.players.find((p: Player) => p.id === newLobby.adminID);
            toast(newLobby.adminID === store.player.id ? 'You are now the lobby admin' : `${admin?.name} is now the lobby admin`);
          }

          store.setLobby(newLobby);
          break;
        }

        case MessageTypes.ResponseLobbyLeft:
          useGame.getState().reset();
          useStore.getState().resetLobbyState(Page.MainMenu);
          if (data.message) toast(data.message);
          break;

        case MessageTypes.ResponsePendingFriendRequests: {
          const stillPending: Player[] = data.pendingFriendRequests;
          getPlayersLeft(useStore.getState().pendingFriendRequests, stillPending)
            .forEach((r) => toast.dismiss(`friend-request-${r.id}`));
          useStore.getState().setPendingFriendRequests(stillPending);
          break;
        }

        case MessageTypes.ResponseFriendsList:
          useStore.getState().setFriendsList(data.friendsList);
          break;

        case MessageTypes.ResponsePrivateChat:
          useStore.getState().setPrivateChat(data.friendID, data.messages);
          break;

        case MessageTypes.ResponsePrivateMessage:
          useStore.getState().addPrivateMessage(data.friendID, data.message);
          if (data.message.senderID === data.friendID) showFriendTyping(data.friendID, false);
          break;

        case MessageTypes.ResponseFriendTyping:
          showFriendTyping(data.friendID, data.isTyping);
          break;

        case MessageTypes.ResponseFriendRequestSent:
          if (data.success) toast(data.message);
          else useStore.getState().setFormError('friendName', data.message);
          break;

        case MessageTypes.ResponseFriendRequestReceived: {
          useStore.getState().addPendingFriendRequest(data.player);

          // Beantwortet wird in der Seitenleiste
          toast(<span><strong>{data.player.name}</strong> sent you a friend request</span>, {
            id: `friend-request-${data.player.id}`,
          });
          break;
        }

        case MessageTypes.ResponseFriendRequestAccepted:
          useStore.getState().addFriend(data.friend);
          toast('Friend request accepted by ' + data.friend.name);
          break;

        case MessageTypes.ResponseFriendOnlineStatus:
          useStore.getState().updateFriendStatus(data.friend);
          toast(`${data.friend.name} is now ${data.friend.isOnline ? 'online' : 'offline'}`);
          break;

        case MessageTypes.ResponseInviteReceived: {
          const invite: LobbyInvite = {
            lobbyID: data.lobbyID,
            lobbyName: data.lobbyName,
            inviterID: data.inviterID,
            inviterName: data.inviterName,
          };
          useStore.getState().addInvite(invite);

          toast(<span><strong>{data.inviterName}</strong> invited you to <strong>{data.lobbyName}</strong></span>, {
            id: `invite-${data.lobbyID}`,
          });
          break;
        }

        case MessageTypes.ResponseInviteSent:
          toast(data.message);
          break;

        case MessageTypes.ResponseInviteDeclined:
          useStore.getState().removeInvite(data.lobbyID);
          toast.dismiss(`invite-${data.lobbyID}`);
          break;

        case MessageTypes.ResponseBotCreating:
          useStore.getState().setBotCreating(true);
          break;

        case MessageTypes.ResponseBotCreationFailed:
          useStore.getState().setBotCreating(false);
          toast(data.message || 'Failed to add bot');
          break;

        case MessageTypes.ResponseBotJoined:
          useStore.getState().setBotCreating(false);
          useStore.getState().addBot(data.bot);
          toast(`${data.bot.name} joined the lobby`);
          break;

        case MessageTypes.ResponseBotLeft:
          useStore.getState().removeBot(data.botID);
          toast(`${data.botName} left the lobby`);
          break;

        case MessageTypes.ResponseLobbyChatMessage: {
          const msg = { senderID: data.senderID, senderName: data.senderName, content: data.content, isBot: data.isBot, inGame: data.inGame };
          if (data.inGame) useGame.getState().addChat(msg);
          else useStore.getState().addChatMessage(msg);
          useStore.getState().removeTypingPlayer(data.senderID);
          break;
        }

        case MessageTypes.ResponsePlayerTyping:
          if (data.isTyping) {
            useStore.getState().addTypingPlayer({ playerID: data.playerID, playerName: data.playerName, inGame: data.inGame });
          } else {
            useStore.getState().removeTypingPlayer(data.playerID);
          }
          break;
        
        case MessageTypes.ResponseFriendRemoved: {
          const friend = useStore.getState().friendsList.find((f) => f.id === data.friendID);
          useStore.getState().removeFriend(data.friendID);
          toast(`Removed ${friend?.name ?? ''} from friends list`);
          break;
        }

        case MessageTypes.ResponseAPIKeyStatus:
          useStore.getState().setHasApiKey(data.hasApiKey);
          if (data.error) useStore.getState().setFormError('apiKey', data.error);
          else toast(data.hasApiKey ? 'API key saved' : 'API key removed');
          break;

        case MessageTypes.ResponseBotKeyMissing: {
          const { lobby, player } = useStore.getState();
          const hint = lobby?.adminID === player?.id ? '' : ', or ask the lobby admin to turn on bot replies for everyone';
          toast(`Bots can't answer you yet. Add your Gemini API key in the settings${hint}`, {
            id: 'bot-key-missing',
            position: useGame.getState().view ? 'top-center' : undefined, // im Spiel nicht über dem Menü
          });
          break;
        }

        case MessageTypes.ResponseGameUpdate:
          useGame.getState().update(data.state, data.events, data.players, data.chat);
          break;

        case MessageTypes.ResponseGameEmote:
          if (data.seat < 0) useGame.getState().spectatorEmote(data.name, data.emote);
          else useGame.getState().emote(data.seat, data.emote);
          break;

        case MessageTypes.ResponseGameSpectators:
          useGame.getState().setSpectators(data.count);
          break;

        case MessageTypes.ResponseGameNotice:
          // Oben und kurz, damit es nicht über der Hand liegt
          toast(data.message, { position: 'top-center', duration: 3000 });
          break;

        case MessageTypes.ResponseGameLeft:
          useGame.getState().reset();
          break;

        case MessageTypes.ResponseGameRejected:
          useGame.getState().reject(data.message);
          break;

        case MessageTypes.ResponseGameEnded:
          useGame.getState().reset();
          toast(data.message);
          break;

        case MessageTypes.ResponseError:
          toast(data.error || 'An error occurred');
          break;

        default:
          console.warn('Unknown message type:', data.type);
      }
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
          else if (useStore.getState().currentPage !== Page.Auth) endSession('Session expired, please log in again');
        });
        return;
      }
      if (event.code === CLOSE_DUPLICATE_LOGIN) {
        endSession('Logged in on another device or tab');
      } else if (event.code === CLOSE_SESSION_ENDED) {
        endSession('Session ended, please log in again');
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
    toast('Not connected, please wait a moment');
    return false;
  }, []);

  const createLobby = ({ name, ...settings }: LobbySettings) =>
    sendMessage({ type: MessageTypes.RequestCreateLobby, lobbyName: name, ...settings });

  const updateLobby = (lobbyID: string, { name, ...settings }: LobbySettings) =>
    sendMessage({ type: MessageTypes.RequestUpdateLobby, lobbyID, lobbyName: name, ...settings });

  const kickPlayer = (lobbyID: string, targetID: string) =>
    sendMessage({ type: MessageTypes.RequestKickPlayer, lobbyID, targetID });

  const transferAdmin = (lobbyID: string, targetID: string) =>
    sendMessage({ type: MessageTypes.RequestTransferAdmin, lobbyID, targetID });

  const selectGame = (lobbyID: string, game: string) =>
    sendMessage({ type: MessageTypes.RequestSelectGame, lobbyID, game });

  const playCard = (lobbyID: string, move: Move) =>
    sendMessage({ type: MessageTypes.RequestPlayCard, lobbyID, ...move });

  const newHand = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestNewHand, lobbyID });

  const sendEmote = (lobbyID: string, emote: string) =>
    sendMessage({ type: MessageTypes.RequestEmote, lobbyID, emote });

  const leaveGame = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestLeaveGame, lobbyID });

  const returnToGame = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestReturnToGame, lobbyID });

  // Zuschauen von außen, ohne der Lobby beizutreten
  const watchGame = (lobbyID: string, password: string) => {
    useGame.getState().watch(lobbyID);
    sendMessage({ type: MessageTypes.RequestWatchGame, lobbyID, password });
  };

  const stopWatching = () => {
    useGame.getState().reset();
    sendMessage({ type: MessageTypes.RequestStopWatching });
  };

  const sendPrivateMessage = (friendID: string, content: string) =>
    sendMessage({ type: MessageTypes.RequestSendPrivateMessage, friendID, content });

  const openPrivateChat = useCallback((friendID: string) => {
    sendMessage({ type: MessageTypes.RequestOpenPrivateChat, friendID });
  }, [sendMessage]);

  const sendPrivateTyping = useCallback((friendID: string, isTyping: boolean) => {
    sendMessage({ type: MessageTypes.RequestPrivateTyping, friendID, isTyping });
  }, [sendMessage]);

  const readPrivateChat = useCallback((friendID: string) => {
    useStore.getState().markChatRead(friendID);
    sendMessage({ type: MessageTypes.RequestReadPrivateChat, friendID });
  }, [sendMessage]);

  const joinLobby = (lobbyID: string, password: string) =>
    sendMessage({ type: MessageTypes.RequestJoinLobby, lobbyID, password });

  const leaveLobby = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestLeaveLobby, lobbyID });

  const startGame = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestStartGame, lobbyID });

  const cancelGame = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestCancelGame, lobbyID });

  const addFriend = (friendName: string) =>
    sendMessage({ type: MessageTypes.RequestAddFriend, friendName });

  const removeFriend = (friendID: string) =>
    sendMessage({ type: MessageTypes.RequestRemoveFriend, friendID });

  const acceptFriendRequest = (friendID: string, acceptRequest: boolean) =>
    sendMessage({ type: MessageTypes.RequestAcceptFriendRequest, friendID, acceptRequest });

  const inviteToLobby = (lobbyID: string, friendID: string) =>
    sendMessage({ type: MessageTypes.RequestInviteToLobby, lobbyID, friendID });

  const declineInvite = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestDeclineInvite, lobbyID });

  const addBotToLobby = (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestAddBotToLobby, lobbyID });

  const removeBotFromLobby = (lobbyID: string, botID: string) =>
    sendMessage({ type: MessageTypes.RequestRemoveBotFromLobby, lobbyID, botID });

  // inGame: im Chat des laufenden Spiels statt im Lobby-Chat
  const sendLobbyChatMessage = (lobbyID: string, content: string, inGame = false) =>
    sendMessage({ type: MessageTypes.RequestSendLobbyChatMessage, lobbyID, content, inGame });

  const startedTyping = (lobbyID: string, inGame = false) =>
    sendMessage({ type: MessageTypes.RequestStartedTyping, lobbyID, isTyping: true, inGame });

  const stoppedTyping = (lobbyID: string, inGame = false) =>
    sendMessage({ type: MessageTypes.RequestStartedTyping, lobbyID, isTyping: false, inGame });

  const setApiKey = (apiKey: string) =>
    sendMessage({ type: MessageTypes.RequestSetAPIKey, apiKey });

  const setAvatar = (avatar: string) =>
    sendMessage({ type: MessageTypes.RequestSetAvatar, avatar });

  // Beim Ziehen im Farbwähler ändert sich die Farbe dauernd, gespeichert wird erst die letzte
  const setTheme = (theme: Theme) => {
    applyTheme(theme);
    window.clearTimeout(themeTimer.current);
    themeTimer.current = window.setTimeout(
      () => sendMessage({ type: MessageTypes.RequestSetTheme, theme }), 300,
    );
  };

  const shareApiKey = (lobbyID: string, enabled: boolean) =>
    sendMessage({ type: MessageTypes.RequestShareAPIKey, lobbyID, enabled });

  const createCustomBot = (lobbyID: string, config: CustomBotConfig) =>
    sendMessage({ type: MessageTypes.RequestCreateCustomBot, lobbyId: lobbyID, ...config });

  const logout = async () => {
    // Nur der Server kann die Cookies löschen und die Sitzung beenden
    const ok = await fetch('/auth/logout', { method: 'POST' }).then((r) => r.ok, () => false);
    if (!ok) {
      toast('Logout failed, server is not reachable');
      return;
    }
    window.clearTimeout(reconnectTimer.current);
    window.clearTimeout(themeTimer.current);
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
    addFriend,
    removeFriend,
    acceptFriendRequest,
    createLobby,
    joinLobby,
    leaveLobby,
    startGame,
    cancelGame,
    inviteToLobby,
    declineInvite,
    addBotToLobby,
    removeBotFromLobby,
    sendLobbyChatMessage,
    startedTyping,
    stoppedTyping,
    createCustomBot,
    setApiKey,
    setAvatar,
    setTheme,
    shareApiKey,
    updateLobby,
    kickPlayer,
    transferAdmin,
    selectGame,
    sendPrivateMessage,
    openPrivateChat,
    readPrivateChat,
    sendPrivateTyping,
    playCard,
    newHand,
    sendEmote,
    leaveGame,
    returnToGame,
    watchGame,
    stopWatching,
  };
}
