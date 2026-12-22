export type Player = {
  name: string;
  id: string;
  avatar: string; // siehe avatars.ts, leer solange nichts gewählt ist
};

export type Bot = {
  id: string;
  name: string;
  avatar: string;
  archetype: string; // Name der Vorlage
  energy: number;
  tilt: number;
  chaos: number;
  humor: number;
  skill: number; // Spielstärke 1 bis 5
};

export type CustomBotConfig = {
  archetypeId: string;
  energy: number;
  tilt: number;
  chaos: number;
  humor: number;
  usesEmojis: boolean;
  usesGamingSlang: boolean;
  usesMemes: boolean;
  asksQuestions: boolean;
  skill: number; // Spielstärke 1 bis 5
};

// Vorlage für eigene Bots, kommt vom Server
export type BotPreset = Omit<CustomBotConfig, 'archetypeId' | 'skill'> & {
  id: string;
  name: string;
  summary: string;
};

export type LobbySettings = {
  name: string;
  maxPlayers: number;
  isPrivate: boolean;
  password: string;
  botsLocked?: boolean; // nur beim Ändern, neue Lobbys sind immer gesperrt
};

export type PrivateMessage = {
  id: number;
  senderID: string;
  content: string;
  sentAt: string;
};

export type Friend = Player & { isOnline: boolean };

// connected ist false, solange der Platz nach einem Verbindungsabbruch frei gehalten wird
export type LobbyPlayer = Player & { connected: boolean };

export type SensesCategory = 'colors' | 'tones' | 'rhythm' | 'shape' | 'time';

export type SensesConfig = {
  categories: SensesCategory[];
  perCategory: number;
};

export type BarkInsertMode = 'choose' | 'shuffle';

export type BarkConfig = {
  bombs: number;
  insertMode: BarkInsertMode;
};

export type yourLobby = {
  id: string;
  name: string;
  maxPlayers: number;
  isPrivate: boolean;
  players: LobbyPlayer[];
  bots: Bot[];
  gameStart: PlayersStarted[];
  game: string; // ausgewähltes Spiel, siehe games.ts
  sensesConfig?: SensesConfig; // Einstellungen für Sense Check
  barkConfig?: BarkConfig; // Einstellungen für Bark & Boom
  adminID: string;
  shareAdminKey: boolean;
  botKeyReady?: boolean;
  botsLocked: boolean; // nur der Admin darf Bots hinzufügen und entfernen
  playing: boolean;
  startsIn?: number; // Millisekunden bis zum Spiel, nur während des Countdowns
  matchPlayers?: MatchPlayer[]; // nur während eines Spiels
  seated?: string[]; // Mitglieder, die ihren Platz im Spiel noch haben
};

// Wer im laufenden Spiel sitzt, in der Reihenfolge der Plätze
export type MatchPlayer = Player & { isBot: boolean };

export type broadcastedLobby = {
  id: string;
  name: string;
  maxPlayers: number;
  isPrivate: boolean;
  players: Player[];
  bots: Bot[];
  gameStart: PlayersStarted[];
  adminID: string;
  game: string;
  playing: boolean;
  matchPlayers?: MatchPlayer[];
};

export type friendRequest = Player;

export type LobbyInvite = {
  lobbyID: string;
  lobbyName: string;
  inviterID: string;
  inviterName: string;
};

export type ChatMessage = {
  senderID: string;
  senderName: string;
  content: string;
  isBot: boolean;
  inGame?: boolean; // Spiel-Chat, getrennt vom Lobby-Chat
};

export type TypingPlayer = {
  playerID: string;
  playerName: string;
  inGame?: boolean;
};

export const MessageTypes = {
  // Requests (sent from client)
  RequestLogin: "login",
  RequestRegister: "register",
  RequestCreateLobby: "create_lobby",
  RequestJoinLobby: "join_lobby",
  RequestLeaveLobby: "leave_lobby",
  RequestStartGame: "start_game",
  RequestCancelGame: "cancel_game",
  RequestAddFriend: "add_friend",
  RequestRemoveFriend: "remove_friend",
  RequestAcceptFriendRequest: "accept_friend_request",
  RequestInviteToLobby: "invite_to_lobby",
  RequestDeclineInvite: "decline_invite",
  RequestAddBotToLobby: "add_bot_to_lobby",
  RequestCreateCustomBot: "create_custom_bot",
  RequestRemoveBotFromLobby: "remove_bot_from_lobby",
  RequestStartedTyping: "started_typing",
  RequestSendLobbyChatMessage: "send_lobby_chat_message",
  RequestSetAPIKey: "set_api_key",
  RequestShareAPIKey: "share_api_key",
  RequestSetKeySaver: "set_key_saver",
  RequestSelectGame: "select_game",
  RequestSetSensesConfig: "set_senses_config",
  RequestSetBarkConfig: "set_bark_config",
  RequestSetAvatar: "set_avatar",
  RequestSetTheme: "set_theme",
  RequestUpdateLobby: "update_lobby",
  RequestKickPlayer: "kick_player",
  RequestTransferAdmin: "transfer_admin",
  RequestSendPrivateMessage: "send_private_message",
  RequestOpenPrivateChat: "open_private_chat",
  RequestReadPrivateChat: "read_private_chat",
  RequestPrivateTyping: "private_typing",
  RequestPlayCard: "play_card",
  RequestNewHand: "new_hand",
  RequestLeaveGame: "leave_game",
  RequestReturnToGame: "return_to_game",
  RequestWatchGame: "watch_game",
  RequestStopWatching: "stop_watching",
  RequestEmote: "emote",
  RequestSensesGuess: "senses_guess",
  RequestBlankedSubmit: "blanked_submit",
  RequestBlankedJudge: "blanked_judge",
  RequestBlankedRedraw: "blanked_redraw",
  RequestBarkPlay: "bark_play",
  RequestBarkDraw: "bark_draw",
  RequestBarkNope: "bark_nope",
  RequestBarkPassNope: "bark_pass_nope",
  RequestBarkFavorGive: "bark_favor_give",
  RequestBarkInsert: "bark_insert",
  RequestBarkDismissPeek: "bark_dismiss_peek",
  RequestBarkNopeMode: "bark_nope_mode",

  // Responses (sent from server)
  ResponseWelcome: "welcome",
  ResponseLoginSuccessful: "login_successful",
  ResponseLoginFailed: "login_failed",
  ResponseRegisterSuccessful: "register_successful",
  ResponseRegisterFailed: "register_failed",
  ResponseLobbyCreated: "lobby_created",
  ResponseLobbyList: "lobby_list",
  ResponseLobbyListed: "lobby_listed",
  ResponseLobbyUnlisted: "lobby_unlisted",
  ResponseLobbyUpdated: "lobby_updated",
  ResponseJoinLobbySuccessful: "join_lobby_successful",
  ResponseJoinLobbyFailed: "join_lobby_failed",
  ResponseLobbyLeft: "lobby_left",
  ResponseFriendRequestSent: "friend_request_sent",
  ResponsePendingFriendRequests: "pending_friend_requests",
  ResponseFriendRequestReceived: "friend_request_received",
  ResponseFriendRequestAccepted: "friend_request_accepted",
  ResponseFriendOnlineStatus: "friend_online_status",
  ResponseFriendsList: "friends_list",
  ResponseInviteSent: "invite_sent",
  ResponseInviteReceived: "invite_received",
  ResponseBotCreating: "bot_creating",
  ResponseBotCreationFailed: "bot_creation_failed",
  ResponseBotJoined: "bot_joined",
  ResponseBotLeft: "bot_left",
  ResponsePlayerTyping: "player_typing",
  ResponseLobbyChatMessage: "lobby_chat_message",
  ResponseInviteDeclined: "invite_declined",
  ResponseError: "error",
  ResponseFriendRemoved: "friend_removed",
  ResponseAPIKeyStatus: "api_key_status",
  ResponseKeySaver: "key_saver",
  ResponseBotKeyMissing: "bot_key_missing",
  ResponseAvatarChanged: "avatar_changed",
  ResponsePrivateMessage: "private_message",
  ResponsePrivateChat: "private_chat",
  ResponseFriendTyping: "friend_typing",
  ResponseGameUpdate: "game_update",
  ResponseGameRejected: "game_rejected",
  ResponseGameEnded: "game_ended",
  ResponseGameEmote: "game_emote",
  ResponseGameLeft: "game_left",
  ResponseGameNotice: "game_notice",
  ResponseGameSpectators: "game_spectators",
} as const;

// Jede Nachricht hat einen bekannten Typ, die übrigen Felder hängen von ihm ab
export type ClientMessage = {
  type: typeof MessageTypes[keyof typeof MessageTypes];
  [field: string]: unknown;
};

export const Page = {
  Auth: "auth",
  MainMenu: "main_menu",
  InLobby: "in_lobby",
  LobbyScreen: "lobby_screen",
} as const;

export type PageType = typeof Page[keyof typeof Page];

type PlayersStarted = {
  playerID: string;
};