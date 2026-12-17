package main

import (
	"bytes"
	"encoding/json"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

var (
	lobbies     = make(map[string]*Lobby)
	lobbiesLock sync.RWMutex

	activePlayers     = make(map[string]*Player)
	activePlayersLock sync.RWMutex

	pendingInvites     = make(map[string][]string)
	pendingInvitesLock sync.RWMutex

	upgrader = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		CheckOrigin:     sameOrigin,
	}
)

const (
	// Eigener Close-Code: Sitzung wurde beendet (Logout), der Client muss sich neu anmelden
	closeSessionEnded = 4001
	maxMessageSize    = 16 * 1024

	pingInterval = 25 * time.Second
	pongTimeout  = 60 * time.Second
)

func sendErrorToPlayer(player *Player, errorMsg string) {
	sendResponse(player, ErrorResponse{
		BaseResponse: newBaseResponse(ResponseError),
		Error:        errorMsg,
	})
}

func handleWebSocket(w http.ResponseWriter, r *http.Request) {
	log.Printf("NEW WEBSOCKET CONNECTION from %s", r.RemoteAddr)
	// Schon der Handshake braucht ein gültiges Access-Token. Ist es abgelaufen,
	// ruft der Client /auth/refresh auf und verbindet sich erneut.
	dbPlayer, sessionID, err := authenticateRequest(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("Error upgrading connection:", err)
		return
	}
	conn.SetReadLimit(maxMessageSize)
	extendDeadline := func(string) error { return conn.SetReadDeadline(time.Now().Add(pongTimeout)) }
	extendDeadline("")
	conn.SetPongHandler(extendDeadline)

	player := newPlayer(dbPlayer, sessionID, conn)
	go player.writePump()
	activatePlayer(player)

	defer func() {
		conn.Close()

		if disconnectPlayer(player) {
			pingAllFriendsOnlineStatusHandler(player.ID, false) //isOnline = false
		}
	}()

	welcomePlayer(player, WelcomeResponse{
		BaseResponse:          newBaseResponse(ResponseWelcome),
		Player:                player.toDTO(),
		Message:               "Welcome back, " + player.Name + "!",
		PendingFriendRequests: getPendingFriendRequests(player.ID),
		FriendsList:           getFriendsWithOnlineStatus(player.ID),
		HasAPIKey:             getAPIKey(player.ID) != "",
		OwnPicture:            getOwnPicture(player.ID),
		Theme:                 getTheme(player.ID),
		UnreadMessages:        getUnreadCounts(player.ID),
		BotPresets:            botPresets(),
	})
	log.Printf("Player %s connected and authenticated", player.ID)
	pingAllFriendsOnlineStatusHandler(player.ID, true) //isOnline = true

	for {
		_, msgBytes, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WebSocket error: %v", err)
			}
			break
		}

		// Postgres kann das Zeichen 0 nicht speichern
		if bytes.Contains(msgBytes, []byte(`\u0000`)) {
			sendErrorToPlayer(player, "Invalid message format")
			continue
		}

		var base struct {
			Type MessageType `json:"type"`
		}
		if err := json.Unmarshal(msgBytes, &base); err != nil {
			sendErrorToPlayer(player, "Invalid message format")
			continue
		}

		switch base.Type {
		case RequestJoinLobby:
			var msg JoinLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid join_lobby message")
				continue
			}
			msg.PlayerID = player.ID
			msg.Name = player.Name
			joinLobbyHandler(msg)

		case RequestLeaveLobby:
			var msg LeaveLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid leave_lobby message")
				continue
			}
			msg.PlayerID = player.ID
			leaveLobbyHandler(msg)

		case RequestCreateLobby:
			var msg CreateLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid create_lobby message")
				continue
			}
			msg.PlayerID = player.ID
			msg.PlayerName = player.Name
			createLobbyHandler(msg)

		case RequestStartGame:
			var msg StartGame
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid start_game message")
				continue
			}
			msg.PlayerID = player.ID
			startGameHandler(msg)

		case RequestCancelGame:
			var msg CancelGame
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid cancel_game message")
				continue
			}
			msg.PlayerID = player.ID
			cancelGameHandler(msg)

		case RequestAddFriend:
			var msg AddFriendRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid add_friend message")
				continue
			}
			msg.PlayerID = player.ID
			sendFriendRequestHandler(msg)

		case RequestAcceptFriendRequest:
			var msg AcceptFriendRequestRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid accept_friend_request message")
				continue
			}
			msg.PlayerID = player.ID
			acceptFriendRequestHandler(msg)

		case RequestSendLobbyChatMessage:
			var msg SendLobbyChatMessageRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid send_lobby_chat_message message")
				continue
			}
			msg.PlayerID = player.ID
			sendLobbyChatMessageHandler(msg)

		case RequestStartedTyping:
			var msg TypingRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid started_typing message")
				continue
			}
			msg.PlayerID = player.ID
			typingHandler(msg)

		case RequestAddBotToLobby:
			var msg AddBotToLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid add_bot_to_lobby message")
				continue
			}
			msg.PlayerID = player.ID
			addBotToLobbyHandler(msg)

		case RequestRemoveBotFromLobby:
			var msg RemoveBotFromLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid remove_bot_from_lobby message")
				continue
			}
			msg.PlayerID = player.ID
			removeBotFromLobbyHandler(msg)

		case RequestInviteToLobby:
			var msg InviteToLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid invite_to_lobby message")
				continue
			}
			msg.PlayerID = player.ID
			inviteToLobbyHandler(msg)

		case RequestDeclineInvite:
			var msg DeclineInviteRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid decline_invite message")
				continue
			}
			msg.PlayerID = player.ID
			declineInviteHandler(msg)

		case RequestCreateCustomBot:
			var msg CreateCustomBotRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid create_custom_bot message")
				continue
			}
			msg.PlayerID = player.ID
			createCustomBotHandler(msg)

		case RequestRemoveFriend:
			var msg RemoveFriendRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid remove_friend message")
				continue
			}
			msg.PlayerID = player.ID
			removeFriendHandler(msg)

		case RequestSetAPIKey:
			var msg SetAPIKeyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid set_api_key message")
				continue
			}
			setAPIKeyHandler(player, msg)

		case RequestSetAvatar:
			var msg SetAvatarRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid set_avatar message")
				continue
			}
			setAvatarHandler(player, msg)

		case RequestSetTheme:
			var msg SetThemeRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid set_theme message")
				continue
			}
			setThemeHandler(player, msg)

		case RequestShareAPIKey:
			var msg ShareAPIKeyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid share_api_key message")
				continue
			}
			shareAPIKeyHandler(player, msg)

		case RequestSelectGame:
			var msg SelectGameRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid select_game message")
				continue
			}
			selectGameHandler(player, msg)

		case RequestUpdateLobby:
			var msg UpdateLobbyRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			updateLobbyHandler(player, msg)

		case RequestKickPlayer:
			var msg LobbyMemberRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			kickPlayerHandler(player, msg)

		case RequestTransferAdmin:
			var msg LobbyMemberRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			transferAdminHandler(player, msg)

		case RequestSendPrivateMessage:
			var msg SendPrivateMessageRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			sendPrivateMessageHandler(player, msg)

		case RequestOpenPrivateChat:
			var msg PrivateChatRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			openPrivateChatHandler(player, msg)

		case RequestReadPrivateChat:
			var msg PrivateChatRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			readPrivateChatHandler(player, msg)

		case RequestPrivateTyping:
			var msg PrivateTypingRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			privateTypingHandler(player, msg)

		case RequestPlayCard:
			var msg PlayCardRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			playCardHandler(player, msg)

		case RequestNewHand:
			var msg GameRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			newHandHandler(player, msg)

		case RequestLeaveGame, RequestReturnToGame:
			var msg GameRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			if base.Type == RequestLeaveGame {
				leaveGameHandler(player, msg)
			} else {
				returnToGameHandler(player, msg)
			}

		case RequestWatchGame:
			var msg WatchGameRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			watchGameHandler(player, msg)

		case RequestStopWatching:
			stopWatchingHandler(player)

		case RequestEmote:
			var msg EmoteRequest
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				sendErrorToPlayer(player, "Invalid message format")
				continue
			}
			emoteHandler(player, msg)

		default:
			sendErrorToPlayer(player, "Unknown message type")
		}
	}

}
