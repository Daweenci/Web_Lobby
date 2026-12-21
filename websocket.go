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
		KeySaver:              getKeySaver(player.ID),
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
		dispatch(player, base.Type, msgBytes) // siehe router.go
	}

}
