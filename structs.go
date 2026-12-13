package main

import (
	"sync"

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
	ResponseBotKeyMissing         MessageType = "bot_key_missing"
)

type BotArchetype struct {
	ID          string
	DisplayName string
	Description string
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
}

type Bot struct {
	ID           string
	Name         string
	ArchetypeID  string
	Personality  BotPersonality
	MessageQueue chan BotMessage
	done         chan struct{} // geschlossen, sobald der Bot entfernt wurde
	stopOnce     sync.Once
	voting       bool // stimmt gleich ab, geschützt durch lobby.Lock
}

type BotDTO struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type BotMessage struct { //To the bot, not from the bot
	LobbyID  string
	SenderID string // Spieler, dessen Nachricht die Antwort ausgelöst hat
}

type LobbyChatMessage struct {
	SenderID   string `json:"senderID"`
	SenderName string `json:"senderName"`
	IsBot      bool   `json:"isBot"`
	Content    string `json:"content"`
}

type Player struct {
	ID        string
	Name      string
	SessionID string // Login, zu dem die Verbindung gehört
	Conn      *websocket.Conn
	Send      chan []byte // wird nie geschlossen, das Ende signalisiert done

	done      chan struct{}
	closeOnce sync.Once
}

type PlayerDTO struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// LobbyPlayerDTO ist ein Mitglied einer Lobby. Wer die Verbindung verliert,
// bleibt noch kurz Mitglied, Connected ist dann false.
type LobbyPlayerDTO struct {
	PlayerDTO
	Connected bool `json:"connected"`
}

type FriendDTO struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	IsOnline bool   `json:"isOnline"`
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
	PlayerID string      `json:"playerID"`
	Name     string      `json:"name"`
	Password string      `json:"password"`
}

type CreateLobbyRequest struct {
	Type       MessageType `json:"type"`
	LobbyName  string      `json:"lobbyName"`
	MaxPlayers int         `json:"maxPlayers"`
	IsPrivate  bool        `json:"isPrivate"`
	Password   string      `json:"password"`
	PlayerID   string      `json:"playerID"`
	PlayerName string      `json:"playerName"`
}

type LeaveLobbyRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
}

type AddFriendRequest struct {
	Type       MessageType `json:"type"`
	FriendName string      `json:"friendName"`
	PlayerID   string      `json:"playerID"`
}

type RemoveFriendRequest struct {
	Type     MessageType `json:"type"`
	FriendID string      `json:"friendID"`
	PlayerID string      `json:"playerID"`
}

type GetPendingFriendRequestsRequest struct {
	Type     MessageType `json:"type"`
	PlayerID string      `json:"playerID"`
}

type AcceptFriendRequestRequest struct {
	Type          MessageType `json:"type"`
	FriendID      string      `json:"friendID"` //person that requested in the first place
	AcceptRequest bool        `json:"acceptRequest"`
	PlayerID      string      `json:"playerID"`
}

type SendLobbyChatMessageRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
	Content  string      `json:"content"`
}

type InviteToLobbyRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
	FriendID string      `json:"friendID"`
}

type DeclineInviteRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
}

type TypingRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
	IsTyping bool        `json:"isTyping"`
}

type StartGame struct { //TODO: Why StartGame not response or request?
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
}

type CancelGame struct { //TODO: Why CancelGame not response or request?
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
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

	AdminID       string // Ersteller, nach dessen Weggang der nächste Spieler
	ShareAdminKey bool   // Bots antworten allen auf Kosten des Admins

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
	Lobbies               []LobbyDTO  `json:"lobbies"` // null, wenn der Spieler in einer Lobby ist
	PendingFriendRequests []PlayerDTO `json:"pendingFriendRequests"`
	FriendsList           []FriendDTO `json:"friendsList"`
	HasAPIKey             bool        `json:"hasApiKey"`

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

	AdminID       string `json:"adminID"`
	ShareAdminKey bool   `json:"shareAdminKey"`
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
	Message string `json:"message"`
}

type AddBotToLobbyRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	PlayerID string      `json:"playerID"`
}

type RemoveBotFromLobbyRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyID"`
	BotID    string      `json:"botID"`
	PlayerID string      `json:"playerID"`
}

type CreateCustomBotRequest struct {
	Type     MessageType `json:"type"`
	LobbyID  string      `json:"lobbyId"`
	PlayerID string      `json:"playerID"`

	ArchetypeID string `json:"archetypeId"`
	EnergyLevel int    `json:"energy"`
	TiltLevel   int    `json:"tilt"`
	ChaosLevel  int    `json:"chaos"`
	HumorLevel  int    `json:"humor"`

	UsesEmojis      bool `json:"usesEmojis"`
	UsesGamingSlang bool `json:"usesGamingSlang"`
	UsesMemes       bool `json:"usesMemes"`
	AsksQuestions   bool `json:"asksQuestions"`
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
}

type FriendRequestSentResponse struct {
	BaseResponse
	Success bool   `json:"success"`
	Message string `json:"message"`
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
}

type PlayerTypingResponse struct {
	BaseResponse
	PlayerID   string `json:"playerID"`
	PlayerName string `json:"playerName"`
	IsTyping   bool   `json:"isTyping"`
}

type InviteSentResponse struct {
	BaseResponse
	Success bool   `json:"success"`
	Message string `json:"message"`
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
	Error string `json:"error"`
}

type BotCreatingResponse struct {
	BaseResponse
}

type BotCreationFailedResponse struct {
	BaseResponse
	Message string `json:"message"`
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
	HasAPIKey bool `json:"hasApiKey"`
}

type BotKeyMissingResponse struct {
	BaseResponse
}

type FriendRemovedResponse struct {
	BaseResponse
	FriendID string `json:"friendID"`
}
