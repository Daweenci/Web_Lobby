package main

import (
	"sync"
	"sync/atomic"
	"time"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/game"
	"github.com/Daweenci/Web_Lobby/senses"
	"github.com/gorilla/websocket"
)

type MessageType string

const (
	Online  string = "online"
	Offline string = "offline"

	RequestLogin                MessageType = "login"
	RequestRegister             MessageType = "register"
	RequestCreateLobby          MessageType = "create_lobby"
	RequestJoinLobby            MessageType = "join_lobby"
	RequestLeaveLobby           MessageType = "leave_lobby"
	RequestStartGame            MessageType = "start_game"
	RequestCancelGame           MessageType = "cancel_game"
	RequestAddFriend            MessageType = "add_friend"
	RequestRemoveFriend         MessageType = "remove_friend"
	RequestAcceptFriendRequest  MessageType = "accept_friend_request"
	RequestInviteToLobby        MessageType = "invite_to_lobby"
	RequestDeclineInvite        MessageType = "decline_invite"
	RequestAddBotToLobby        MessageType = "add_bot_to_lobby"
	RequestRemoveBotFromLobby   MessageType = "remove_bot_from_lobby"
	RequestCreateCustomBot      MessageType = "create_custom_bot" //TODO
	RequestAddBotFriend         MessageType = "add_bot_friend"    //TODO
	RequestRemoveBotFriend      MessageType = "remove_bot_friend" //TODO
	RequestInviteBotFriend      MessageType = "invite_bot_friend" //TODO
	RequestStartedTyping        MessageType = "started_typing"
	RequestSendLobbyChatMessage MessageType = "send_lobby_chat_message"
	RequestSetAPIKey            MessageType = "set_api_key"
	RequestShareAPIKey          MessageType = "share_api_key"
	RequestSetKeySaver          MessageType = "set_key_saver"
	RequestSelectGame           MessageType = "select_game"
	RequestSetSensesConfig      MessageType = "set_senses_config"
	RequestSetBarkConfig        MessageType = "set_bark_config"
	RequestSetAvatar            MessageType = "set_avatar"
	RequestSetTheme             MessageType = "set_theme"
	RequestUpdateLobby          MessageType = "update_lobby"
	RequestKickPlayer           MessageType = "kick_player"
	RequestTransferAdmin        MessageType = "transfer_admin"
	RequestSendPrivateMessage   MessageType = "send_private_message"
	RequestOpenPrivateChat      MessageType = "open_private_chat"
	RequestReadPrivateChat      MessageType = "read_private_chat"
	RequestPrivateTyping        MessageType = "private_typing"
	RequestPlayCard             MessageType = "play_card"
	RequestNewHand              MessageType = "new_hand"
	RequestLeaveGame            MessageType = "leave_game"
	RequestReturnToGame         MessageType = "return_to_game"
	RequestWatchGame            MessageType = "watch_game"
	RequestStopWatching         MessageType = "stop_watching"
	RequestEmote                MessageType = "emote"
	RequestSensesGuess          MessageType = "senses_guess"
	RequestBlankedSubmit        MessageType = "blanked_submit"
	RequestBlankedJudge         MessageType = "blanked_judge"
	RequestBlankedRedraw        MessageType = "blanked_redraw"
	RequestBarkPlay             MessageType = "bark_play"
	RequestBarkDraw             MessageType = "bark_draw"
	RequestBarkNope             MessageType = "bark_nope"
	RequestBarkPassNope         MessageType = "bark_pass_nope"
	RequestBarkFavorGive        MessageType = "bark_favor_give"
	RequestBarkInsert           MessageType = "bark_insert"
	RequestBarkDismissPeek      MessageType = "bark_dismiss_peek"
	RequestBarkNopeMode         MessageType = "bark_nope_mode"

	ResponseWelcome               MessageType = "welcome"
	ResponseLoginSuccessful       MessageType = "login_successful"
	ResponseLoginFailed           MessageType = "login_failed"
	ResponseRegisterSuccessful    MessageType = "register_successful"
	ResponseRegisterFailed        MessageType = "register_failed"
	ResponseLobbyCreated          MessageType = "lobby_created"
	ResponseLobbyList             MessageType = "lobby_list"
	ResponseLobbyListed           MessageType = "lobby_listed"
	ResponseLobbyUnlisted         MessageType = "lobby_unlisted"
	ResponseLobbyUpdated          MessageType = "lobby_updated"
	ResponseJoinLobbySuccessful   MessageType = "join_lobby_successful"
	ResponseJoinLobbyFailed       MessageType = "join_lobby_failed"
	ResponseLobbyLeft             MessageType = "lobby_left"
	ResponseFriendRequestSent     MessageType = "friend_request_sent"
	ResponsePendingFriendRequests MessageType = "pending_friend_requests"
	ResponseFriendRequestReceived MessageType = "friend_request_received"
	ResponseFriendRequestAccepted MessageType = "friend_request_accepted"
	ResponseFriendOnlineStatus    MessageType = "friend_online_status"
	ResponseInviteDeclined        MessageType = "invite_declined"
	ResponseInviteReceived        MessageType = "invite_received"
	ResponseInviteSent            MessageType = "invite_sent"
	ResponseBotCreating           MessageType = "bot_creating"
	ResponseBotCreationFailed     MessageType = "bot_creation_failed"
	ResponseBotJoined             MessageType = "bot_joined"
	ResponseBotLeft               MessageType = "bot_left"
	ResponseBotFriendAdded        MessageType = "bot_friend_added"   //TODO
	ResponseBotFriendRemoved      MessageType = "bot_friend_removed" //TODO
	ResponsePlayerTyping          MessageType = "player_typing"
	ResponseLobbyChatMessage      MessageType = "lobby_chat_message"
	ResponseFriendsList           MessageType = "friends_list"
	ResponseError                 MessageType = "error"
	ResponseFriendRemoved         MessageType = "friend_removed"
	ResponseAPIKeyStatus          MessageType = "api_key_status"
	ResponseKeySaver              MessageType = "key_saver"
	ResponseBotKeyMissing         MessageType = "bot_key_missing"
	ResponseAvatarChanged         MessageType = "avatar_changed"
	ResponsePrivateMessage        MessageType = "private_message"
	ResponsePrivateChat           MessageType = "private_chat"
	ResponseFriendTyping          MessageType = "friend_typing"
	ResponseGameUpdate            MessageType = "game_update"
	ResponseGameRejected          MessageType = "game_rejected"
	ResponseGameEnded             MessageType = "game_ended" // abgebrochen, ohne Ergebnis
	ResponseGameEmote             MessageType = "game_emote"
	ResponseGameLeft              MessageType = "game_left"       // zurück in der Lobby, das Spiel läuft weiter
	ResponseGameNotice            MessageType = "game_notice"     // kurzer Hinweis an alle im Spiel
	ResponseGameSpectators        MessageType = "game_spectators" // so viele schauen gerade zu
)

// BotArchetype ist eine Vorlage: ein Charakter und die Werte, die dazu passen.
type BotArchetype struct {
	ID          string
	DisplayName string
	Summary     string // für den Spieler
	Description string // für Gemini, nur der Charakter, nichts zu den Werten
	Defaults    BotPersonality
}

type BotPresetDTO struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Summary string `json:"summary"`

	Energy int `json:"energy"`
	Tilt   int `json:"tilt"`
	Chaos  int `json:"chaos"`
	Humor  int `json:"humor"`

	UsesEmojis      bool `json:"usesEmojis"`
	UsesGamingSlang bool `json:"usesGamingSlang"`
	UsesMemes       bool `json:"usesMemes"`
	AsksQuestions   bool `json:"asksQuestions"`
}

type BotPersonality struct {
	ArchetypeID string

	EnergyLevel int
	TiltLevel   int
	ChaosLevel  int
	HumorLevel  int

	UsesEmojis      bool
	UsesGamingSlang bool
	UsesMemes       bool
	AsksQuestions   bool

	Skill int // Spielstärke von 1 bis 5, 0 bei alten Spielständen (zählt als 3)
}

type Bot struct {
	ID          string
	Name        string
	Avatar      string // aus botAvatars
	ArchetypeID string
	Personality BotPersonality
	done        chan struct{} // geschlossen, sobald der Bot entfernt wurde
	stopOnce    sync.Once
	voting      bool // stimmt gleich ab, geschützt durch lobby.Lock
}

type BotDTO struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Avatar    string `json:"avatar"`
	Archetype string `json:"archetype"` // Name der Vorlage, damit man in der Lobby sieht, wer da sitzt
	Energy    int    `json:"energy"`
	Tilt      int    `json:"tilt"`
	Chaos     int    `json:"chaos"`
	Humor     int    `json:"humor"`
	Skill     int    `json:"skill"` // Spielstärke 1 bis 5
}

type LobbyChatMessage struct {
	SenderID   string `json:"senderID"`
	SenderName string `json:"senderName"`
	IsBot      bool   `json:"isBot"`
	Content    string `json:"content"`
	InGame     bool   `json:"inGame,omitempty"` // Spiel-Chat, getrennt vom Lobby-Chat
}

type Player struct {
	ID        string
	Name      string
	SessionID string // Login, zu dem die Verbindung gehört
	Conn      *websocket.Conn
	Send      chan []byte // wird nie geschlossen, das Ende signalisiert done

	avatar    atomic.Value // string, ändert sich während der Verbindung
	done      chan struct{}
	closeOnce sync.Once
}

type PlayerDTO struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Avatar string `json:"avatar"`
}

// LobbyPlayerDTO ist ein Mitglied einer Lobby. Wer die Verbindung verliert,
// bleibt noch kurz Mitglied, Connected ist dann false.
type LobbyPlayerDTO struct {
	PlayerDTO
	Connected bool `json:"connected"`
}

type FriendDTO struct {
	PlayerDTO
	IsOnline bool `json:"isOnline"`
}

type PlayerStarted struct {
	ID string `json:"playerID"`
}

type LoginRequest struct {
	Type     MessageType `json:"type"`
	Name     string      `json:"name"`
	Password string      `json:"password"`
}

type RegisterRequest struct {
	Type     MessageType `json:"type"`
	Name     string      `json:"name"`
	Password string      `json:"password"`
}

type JoinLobbyRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	Password string      `json:"password"`
}

type CreateLobbyRequest struct {
	Type       MessageType `json:"type"`
	LobbyName  string      `json:"lobbyName"`
	MaxPlayers int         `json:"maxPlayers"`
	IsPrivate  bool        `json:"isPrivate"`
	Password   string      `json:"password"`
}

// UpdateLobbyRequest ändert eine bestehende Lobby. Ein leeres Passwort heißt bei
// einer schon privaten Lobby, dass das alte bleibt.
type UpdateLobbyRequest struct {
	Type       MessageType `json:"type"`
	LobbyID    string      `json:"lobbyID"`
	LobbyName  string      `json:"lobbyName"`
	MaxPlayers int         `json:"maxPlayers"`
	IsPrivate  bool        `json:"isPrivate"`
	Password   string      `json:"password"`
	BotsLocked bool        `json:"botsLocked"`
}

// LobbyMemberRequest betrifft einen anderen Spieler in der Lobby (kicken, zum Admin machen).
type LobbyMemberRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	TargetID string      `json:"targetID"`
}

type SendPrivateMessageRequest struct {
	Type     MessageType `json:"type"`
	FriendID string      `json:"friendID"`
	Content  string      `json:"content"`
}

// PrivateChatRequest öffnet einen Chat oder markiert ihn als gelesen.
type PrivateChatRequest struct {
	Type     MessageType `json:"type"`
	FriendID string      `json:"friendID"`
}

type PrivateTypingRequest struct {
	Type     MessageType `json:"type"`
	FriendID string      `json:"friendID"`
	IsTyping bool        `json:"isTyping"`
}

type FriendTypingResponse struct {
	BaseResponse
	FriendID string `json:"friendID"`
	IsTyping bool   `json:"isTyping"`
}

type PrivateMessageDTO struct {
	ID       int64     `json:"id"`
	SenderID string    `json:"senderID"`
	Content  string    `json:"content"`
	SentAt   time.Time `json:"sentAt"`
}

type PrivateMessageResponse struct {
	BaseResponse
	FriendID string            `json:"friendID"` // der andere im Chat, nicht unbedingt der Absender
	Message  PrivateMessageDTO `json:"message"`
}

type PrivateChatResponse struct {
	BaseResponse
	FriendID string              `json:"friendID"`
	Messages []PrivateMessageDTO `json:"messages"`
}

type LeaveLobbyRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
}

type AddFriendRequest struct {
	Type       MessageType `json:"type"`
	FriendName string      `json:"friendName"`
}

type RemoveFriendRequest struct {
	Type     MessageType `json:"type"`
	FriendID string      `json:"friendID"`
}

type AcceptFriendRequestRequest struct {
	Type          MessageType `json:"type"`
	FriendID      string      `json:"friendID"` //person that requested in the first place
	AcceptRequest bool        `json:"acceptRequest"`
}

type SendLobbyChatMessageRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Content string      `json:"content"`
	InGame  bool        `json:"inGame"`
}

type InviteToLobbyRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	FriendID string      `json:"friendID"`
}

type DeclineInviteRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
}

type TypingRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	IsTyping bool        `json:"isTyping"`
	InGame   bool        `json:"inGame"`
}

// Bereit zum Start und wieder zurück
type ReadyRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
}

type Lobby struct {
	ID           string
	Name         string
	MaxPlayers   int
	IsPrivate    bool
	PasswordHash string // leer bei öffentlichen Lobbys
	Players      []*Player
	Bots         []*Bot
	GameStart    []PlayerStarted
	ChatHistory  []LobbyChatMessage
	unsavedChat  []LobbyChatMessage // noch nicht in der Datenbank

	// Für den Regisseur der Bots (bot_chat.go)
	chatSeq    int           // Nummer der letzten Nachricht seit dem Serverstart
	wantedSeq  int           // letzte Nachricht, auf die die Bots eingehen sollen
	plannedSeq int           // letzte Nachricht, die ein Skript berücksichtigt hat
	lastCall   time.Time     // wann wantedSeq dazukam
	directing  bool          // der Regisseur läuft
	interrupt  chan struct{} // unterbricht das laufende Skript
	planTimes  []time.Time   // Anfragen der letzten Minute, nur für den Regisseur
	botRoom    *match        // Spiel, in dessen Chat die Bots zuletzt geplant haben, nil = Lobby-Chat
	outburst   *outburst     // ein Bot will ungefragt etwas loswerden (game_chat.go)
	Memories   []RoundMemory // die letzten Spiele, für die Bots (round_memory.go)

	Game          string        // ausgewähltes Spiel (games.go)
	SensesConfig  senses.Config   // Einstellungen für Sense Check
	BarkConfig    barkboom.Config // Einstellungen für Bark & Boom
	BotsLocked    bool          // nur der Admin darf Bots hinzufügen und entfernen
	AdminID       string // Ersteller, nach dessen Weggang der nächste Spieler
	ShareAdminKey bool   // Bots antworten allen auf Kosten des Admins

	match      *match      // läuft gerade, sonst nil (match.go)
	startTimer *time.Timer // Countdown vor dem Spiel, sonst nil
	startAt    time.Time   // Ende des Countdowns

	Closed bool // Lobby ist leer und wird gelöscht, niemand darf mehr beitreten
	Lock   sync.RWMutex
}

type Response interface {
	GetType() MessageType
}

type BaseResponse struct {
	Type MessageType `json:"type"`
}

func newBaseResponse(t MessageType) BaseResponse {
	return BaseResponse{Type: t}
}

func (r BaseResponse) GetType() MessageType {
	return r.Type
}

type WelcomeResponse struct {
	BaseResponse
	Player                PlayerDTO   `json:"player"`
	Message               string      `json:"message"`
	Code                  MsgCode     `json:"code,omitempty"`
	Params                MsgParams   `json:"params,omitempty"`
	Lobbies               []LobbyDTO  `json:"lobbies"` // null, wenn der Spieler in einer Lobby ist
	PendingFriendRequests []PlayerDTO `json:"pendingFriendRequests"`
	FriendsList           []FriendDTO `json:"friendsList"`
	HasAPIKey             bool        `json:"hasApiKey"`
	KeySaver              bool        `json:"keySaver"`
	OwnPicture            string      `json:"ownPicture"` // zuletzt hochgeladenes Bild oder ""
	Theme                 ThemeDTO    `json:"theme"`

	UnreadMessages map[string]int `json:"unreadMessages"` // je Freund
	BotPresets     []BotPresetDTO `json:"botPresets"`

	// Nur gesetzt, wenn der Spieler nach einem Reload oder Abbruch noch in einer Lobby ist
	Lobby       *LobbyDTO          `json:"lobby,omitempty"`
	ChatHistory []LobbyChatMessage `json:"chatHistory,omitempty"`
}

type LobbyDTO struct {
	ID         string           `json:"id"`
	Name       string           `json:"name"`
	MaxPlayers int              `json:"maxPlayers"`
	IsPrivate  bool             `json:"isPrivate"`
	Players    []LobbyPlayerDTO `json:"players"`
	Bots       []BotDTO         `json:"bots"`
	GameStart  []PlayerStarted  `json:"gameStart"`

	Game          string        `json:"game"`
	SensesConfig  senses.Config   `json:"sensesConfig"`
	BarkConfig    barkboom.Config `json:"barkConfig"`
	AdminID       string        `json:"adminID"`
	ShareAdminKey bool   `json:"shareAdminKey"`
	BotKeyReady   bool   `json:"botKeyReady"`
	BotsLocked    bool   `json:"botsLocked"`
	Playing       bool   `json:"playing"`
	StartsIn      int64  `json:"startsIn,omitempty"` // Millisekunden, nur während des Countdowns

	// Nur während eines Spiels: wer mitspielt, in der Reihenfolge der Plätze, und
	// welche Mitglieder ihren Platz noch haben und zurück ins Spiel können
	MatchPlayers []MatchPlayerDTO `json:"matchPlayers,omitempty"`
	Seated       []string         `json:"seated,omitempty"`
}

type GameRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
}

type PlayCardRequest struct {
	GameRequest
	game.Move
}

type MatchPlayerDTO struct {
	PlayerDTO
	IsBot bool `json:"isBot"`
}

type GameUpdateResponse struct {
	BaseResponse
	State   any                `json:"state"`             // game.View oder senses.View
	Events  []game.Event       `json:"events"`            // nur Card Ludo
	Players []MatchPlayerDTO   `json:"players,omitempty"` // nur beim ersten Mal
	Chat    []LobbyChatMessage `json:"chat,omitempty"`    // Spiel-Chat, ebenfalls nur beim ersten Mal
}

type GameRejectedResponse struct {
	BaseResponse
	Message string    `json:"message"`
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type GameEndedResponse struct {
	BaseResponse
	Message string    `json:"message"`
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type GameNoticeResponse struct {
	BaseResponse
	Message string    `json:"message"`
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type GameSpectatorsResponse struct {
	BaseResponse
	Count int `json:"count"`
}

type WatchGameRequest struct {
	GameRequest
	Password string `json:"password"`
}

type LobbyUpdatedResponse struct {
	BaseResponse
	Lobby LobbyDTO `json:"lobby"`
}

type LobbiesUpdateResponse struct {
	BaseResponse
	Lobbies []LobbyDTO `json:"lobbies"`
}

// LobbyListedResponse meldet dem Hauptmenü eine neue oder geänderte Lobby.
type LobbyListedResponse struct {
	BaseResponse
	Lobby LobbyDTO `json:"lobby"`
}

type LobbyUnlistedResponse struct {
	BaseResponse
	LobbyID string `json:"lobbyID"`
}

type LobbyJoinFailedResponse struct {
	BaseResponse
	Message       string    `json:"message"`
	Code          MsgCode   `json:"code,omitempty"`
	Params        MsgParams `json:"params,omitempty"`
	WrongPassword bool      `json:"wrongPassword"`
}

type AddBotToLobbyRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
}

type RemoveBotFromLobbyRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	BotID   string      `json:"botID"`
}

type CreateCustomBotRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyId"`

	ArchetypeID string `json:"archetypeId"`
	EnergyLevel int    `json:"energy"`
	TiltLevel   int    `json:"tilt"`
	ChaosLevel  int    `json:"chaos"`
	HumorLevel  int    `json:"humor"`

	UsesEmojis      bool `json:"usesEmojis"`
	UsesGamingSlang bool `json:"usesGamingSlang"`
	UsesMemes       bool `json:"usesMemes"`
	AsksQuestions   bool `json:"asksQuestions"`

	Skill int `json:"skill"`
}

type SuccessfulJoinLobbyResponse struct {
	BaseResponse
	Lobby       LobbyDTO           `json:"lobby"`
	ChatHistory []LobbyChatMessage `json:"chatHistory"` //TODO and not in DTO cuz people outside the lobby shouldnt know the chat history
}

type CreateLobbyResponse struct {
	BaseResponse
	Lobby LobbyDTO `json:"lobby"`
}

type LobbyLeftResponse struct {
	BaseResponse
	Message string    `json:"message,omitempty"` // nur, wenn man nicht selbst gegangen ist
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type FriendRequestSentResponse struct {
	BaseResponse
	Success bool      `json:"success"`
	Message string    `json:"message"`
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type PendingFriendRequestsResponse struct {
	BaseResponse
	PendingFriendRequests []PlayerDTO `json:"pendingFriendRequests"`
}

type FriendRequestReceivedResponse struct {
	BaseResponse
	Player PlayerDTO `json:"player"`
}

type FriendRequestAcceptedResponse struct {
	BaseResponse
	Friend FriendDTO `json:"friend"`
}

type FriendsListResponse struct {
	BaseResponse
	FriendsList []FriendDTO `json:"friendsList"`
}

type FriendOnlineStatusResponse struct {
	BaseResponse
	Friend FriendDTO `json:"friend"`
}

type BotJoinedResponse struct {
	BaseResponse
	Bot BotDTO `json:"bot"`
}

type BotLeftResponse struct {
	BaseResponse
	BotID   string `json:"botID"`
	BotName string `json:"botName"`
}

type LobbyChatMessageResponse struct {
	BaseResponse
	LobbyID    string `json:"lobbyID"`
	SenderName string `json:"senderName"`
	SenderID   string `json:"senderID"`
	IsBot      bool   `json:"isBot"`
	Content    string `json:"content"`
	InGame     bool   `json:"inGame,omitempty"`
}

type PlayerTypingResponse struct {
	BaseResponse
	PlayerID   string `json:"playerID"`
	PlayerName string `json:"playerName"`
	IsTyping   bool   `json:"isTyping"`
	InGame     bool   `json:"inGame,omitempty"`
}

type InviteSentResponse struct {
	BaseResponse
	Success bool      `json:"success"`
	Message string    `json:"message"`
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type InviteReceivedResponse struct {
	BaseResponse
	LobbyID     string `json:"lobbyID"`
	LobbyName   string `json:"lobbyName"`
	InviterID   string `json:"inviterID"`
	InviterName string `json:"inviterName"`
}

type InviteDeclinedResponse struct {
	BaseResponse
	LobbyID string `json:"lobbyID"`
}

type ErrorResponse struct {
	BaseResponse
	Error  string    `json:"error"`
	Code   MsgCode   `json:"code,omitempty"`
	Params MsgParams `json:"params,omitempty"`
}

type BotCreatingResponse struct {
	BaseResponse
}

type BotCreationFailedResponse struct {
	BaseResponse
	Message string    `json:"message"`
	Code    MsgCode   `json:"code,omitempty"`
	Params  MsgParams `json:"params,omitempty"`
}

type SetAPIKeyRequest struct {
	Type   MessageType `json:"type"`
	APIKey string      `json:"apiKey"` // leer = löschen
}

type ShareAPIKeyRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Enabled bool        `json:"enabled"`
}

type APIKeyStatusResponse struct {
	BaseResponse
	HasAPIKey bool      `json:"hasApiKey"`
	Error     string    `json:"error,omitempty"` // der neue Key wurde abgelehnt, gespeichert bleibt der alte
	Code      MsgCode   `json:"code,omitempty"`
	Params    MsgParams `json:"params,omitempty"`
}

type SetKeySaverRequest struct {
	Type    MessageType `json:"type"`
	Enabled bool        `json:"enabled"`
}

type KeySaverResponse struct {
	BaseResponse
	Enabled bool `json:"enabled"`
}

// ThemeDTO sind die Farben, mit denen ein Spieler die Seite sieht.
type ThemeDTO struct {
	Name   string `json:"name"`
	Accent string `json:"accent"` // z. B. #f2a93b
}

type SetThemeRequest struct {
	Type  MessageType `json:"type"`
	Theme ThemeDTO    `json:"theme"`
}

type SetAvatarRequest struct {
	Type   MessageType `json:"type"`
	Avatar string      `json:"avatar"`
}

type AvatarChangedResponse struct {
	BaseResponse
	PlayerID string `json:"playerID"`
	Avatar   string `json:"avatar"`
}

type BotKeyMissingResponse struct {
	BaseResponse
}

type FriendRemovedResponse struct {
	BaseResponse
	FriendID string `json:"friendID"`
}
