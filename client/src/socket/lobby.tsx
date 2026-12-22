import { toast } from 'sonner';
import { useGame } from '@/game/gameStore';
import { t, tServer } from '@/i18n';
import { useStore } from '@/store';
import { MessageTypes, Page, type BarkConfig, type CustomBotConfig, type LobbyInvite, type LobbySettings, type Player, type SensesConfig } from '@/structs';
import type { Handlers, Send } from './types';

// Lobbys: Liste, beitreten, verlassen, Einstellungen, Einladungen, Bots und der Lobby-Chat

const getPlayersLeft = (prev: Player[] = [], next: Player[] = []) => prev.filter((p) => !next.some((player) => player.id === p.id));
const getPlayersJoined = (prev: Player[] = [], next: Player[] = []) => next.filter((p) => !prev.some((pp) => pp.id === p.id));

export const lobbyHandlers: Handlers = {
  [MessageTypes.ResponseLobbyList]: (data) => {
    useStore.getState().setBroadcastedLobbies(data.lobbies);
  },

  [MessageTypes.ResponseLobbyListed]: (data) => {
    useStore.getState().upsertBroadcastedLobby(data.lobby);
  },

  [MessageTypes.ResponseLobbyUnlisted]: (data) => {
    useStore.getState().removeBroadcastedLobby(data.lobbyID);
  },

  [MessageTypes.ResponseLobbyCreated]: (data) => {
    useStore.getState().enterLobby({ lobby: data.lobby });
    toast(t('toast.lobbyCreated'));
  },

  [MessageTypes.ResponseJoinLobbySuccessful]: (data) => {
    useStore.getState().enterLobby({ lobby: data.lobby, chatMessages: data.chatHistory });
    useStore.getState().removeInvite(data.lobby.id);
    toast.dismiss();
    toast(t('toast.lobbyJoined'));
  },

  [MessageTypes.ResponseJoinLobbyFailed]: (data) => {
    useGame.getState().watch(null);
    const msg = tServer(data.code, data.params, data.message) || t('toast.lobbyJoinFailed');
    if (data.wrongPassword) useStore.getState().setFormError('joinPassword', msg);
    else toast(msg);
  },

  [MessageTypes.ResponseLobbyUpdated]: (data) => {
    const store = useStore.getState();

    const prevLobby = store.lobby;
    const newLobby = data.lobby;

    // Verspätete Updates einer bereits verlassenen Lobby ignorieren
    if (prevLobby.id !== newLobby.id) return;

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
        toast(t('toast.leftLobby', { name: p.name }));
      });

      joinedPlayers.forEach((p) => {
        toast(t('toast.joinedLobby', { name: p.name }));
      });
    }

    if (newLobby.adminID !== prevLobby.adminID) {
      const admin = newLobby.players.find((p: Player) => p.id === newLobby.adminID);
      toast(newLobby.adminID === store.player.id ? t('toast.youAdmin') : t('toast.nowAdmin', { name: admin?.name ?? '' }));
    }

    store.setLobby(newLobby);
  },

  [MessageTypes.ResponseLobbyLeft]: (data) => {
    useGame.getState().reset();
    useStore.getState().resetLobbyState(Page.MainMenu);
    if (data.code || data.message) toast(tServer(data.code, data.params, data.message));
  },

  [MessageTypes.ResponseInviteReceived]: (data) => {
    const invite: LobbyInvite = {
      lobbyID: data.lobbyID,
      lobbyName: data.lobbyName,
      inviterID: data.inviterID,
      inviterName: data.inviterName,
    };
    useStore.getState().addInvite(invite);

    toast(t('sidebar.invitedYou', { inviter: data.inviterName, lobby: data.lobbyName }), {
      id: `invite-${data.lobbyID}`,
    });
  },

  [MessageTypes.ResponseInviteSent]: (data) => {
    toast(tServer(data.code, data.params, data.message));
  },

  [MessageTypes.ResponseInviteDeclined]: (data) => {
    useStore.getState().removeInvite(data.lobbyID);
    toast.dismiss(`invite-${data.lobbyID}`);
  },

  [MessageTypes.ResponseBotCreating]: () => {
    useStore.getState().setBotCreating(true);
  },

  [MessageTypes.ResponseBotCreationFailed]: (data) => {
    useStore.getState().setBotCreating(false);
    toast(tServer(data.code, data.params, data.message) || t('toast.botAddFailed'));
  },

  [MessageTypes.ResponseBotJoined]: (data) => {
    useStore.getState().setBotCreating(false);
    useStore.getState().addBot(data.bot);
    toast(t('toast.joinedLobby', { name: data.bot.name }));
  },

  [MessageTypes.ResponseBotLeft]: (data) => {
    useStore.getState().removeBot(data.botID);
    toast(t('toast.leftLobby', { name: data.botName }));
  },

  [MessageTypes.ResponseBotKeyMissing]: () => {
    const { lobby, player } = useStore.getState();
    const isAdmin = lobby?.adminID === player?.id;
    toast(isAdmin ? t('toast.botKeyMissingAdmin') : t('toast.botKeyMissingMember'), {
      id: 'bot-key-missing',
      position: useGame.getState().view ? 'top-center' : undefined, // im Spiel nicht über dem Menü
    });
  },

  [MessageTypes.ResponseLobbyChatMessage]: (data) => {
    const msg = { senderID: data.senderID, senderName: data.senderName, content: data.content, isBot: data.isBot, inGame: data.inGame };
    if (data.inGame) useGame.getState().addChat(msg);
    else useStore.getState().addChatMessage(msg);
    useStore.getState().removeTypingPlayer(data.senderID);
  },

  [MessageTypes.ResponsePlayerTyping]: (data) => {
    if (data.isTyping) {
      useStore.getState().addTypingPlayer({ playerID: data.playerID, playerName: data.playerName, inGame: data.inGame });
    } else {
      useStore.getState().removeTypingPlayer(data.playerID);
    }
  },
};

export const lobbyRequests = (sendMessage: Send) => ({
  createLobby: ({ name, ...settings }: LobbySettings) =>
    sendMessage({ type: MessageTypes.RequestCreateLobby, lobbyName: name, ...settings }),

  updateLobby: (lobbyID: string, { name, ...settings }: LobbySettings) =>
    sendMessage({ type: MessageTypes.RequestUpdateLobby, lobbyID, lobbyName: name, ...settings }),

  kickPlayer: (lobbyID: string, targetID: string) =>
    sendMessage({ type: MessageTypes.RequestKickPlayer, lobbyID, targetID }),

  transferAdmin: (lobbyID: string, targetID: string) =>
    sendMessage({ type: MessageTypes.RequestTransferAdmin, lobbyID, targetID }),

  selectGame: (lobbyID: string, game: string) =>
    sendMessage({ type: MessageTypes.RequestSelectGame, lobbyID, game }),

  setSensesConfig: (lobbyID: string, config: SensesConfig) =>
    sendMessage({ type: MessageTypes.RequestSetSensesConfig, lobbyID, config }),

  setBarkConfig: (lobbyID: string, config: BarkConfig) =>
    sendMessage({ type: MessageTypes.RequestSetBarkConfig, lobbyID, config }),

  joinLobby: (lobbyID: string, password: string) =>
    sendMessage({ type: MessageTypes.RequestJoinLobby, lobbyID, password }),

  leaveLobby: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestLeaveLobby, lobbyID }),

  startGame: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestStartGame, lobbyID }),

  cancelGame: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestCancelGame, lobbyID }),

  inviteToLobby: (lobbyID: string, friendID: string) =>
    sendMessage({ type: MessageTypes.RequestInviteToLobby, lobbyID, friendID }),

  declineInvite: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestDeclineInvite, lobbyID }),

  addBotToLobby: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestAddBotToLobby, lobbyID }),

  removeBotFromLobby: (lobbyID: string, botID: string) =>
    sendMessage({ type: MessageTypes.RequestRemoveBotFromLobby, lobbyID, botID }),

  createCustomBot: (lobbyID: string, config: CustomBotConfig) =>
    sendMessage({ type: MessageTypes.RequestCreateCustomBot, lobbyId: lobbyID, ...config }),

  // inGame: im Chat des laufenden Spiels statt im Lobby-Chat
  sendLobbyChatMessage: (lobbyID: string, content: string, inGame = false) =>
    sendMessage({ type: MessageTypes.RequestSendLobbyChatMessage, lobbyID, content, inGame }),

  startedTyping: (lobbyID: string, inGame = false) =>
    sendMessage({ type: MessageTypes.RequestStartedTyping, lobbyID, isTyping: true, inGame }),

  stoppedTyping: (lobbyID: string, inGame = false) =>
    sendMessage({ type: MessageTypes.RequestStartedTyping, lobbyID, isTyping: false, inGame }),

  shareApiKey: (lobbyID: string, enabled: boolean) =>
    sendMessage({ type: MessageTypes.RequestShareAPIKey, lobbyID, enabled }),
});
