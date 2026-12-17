package main

import (
	"encoding/json"
	"log"
	"time"

	"github.com/gorilla/websocket"
)

// Helper function to get lobbies list as DTO
func getLobbiesList() []LobbyDTO {
	lobbiesLock.RLock()
	lobbiesCopy := make([]*Lobby, 0, len(lobbies))
	for _, l := range lobbies {
		lobbiesCopy = append(lobbiesCopy, l)
	}
	lobbiesLock.RUnlock()

	responseLobbies := make([]LobbyDTO, 0, len(lobbiesCopy))
	for _, l := range lobbiesCopy {
		l.Lock.RLock()
		if !l.Closed {
			responseLobbies = append(responseLobbies, l.toDTO())
		}
		l.Lock.RUnlock()
	}
	return responseLobbies
}

func toLobbyPlayers(players []*Player) []LobbyPlayerDTO {
	res := make([]LobbyPlayerDTO, len(players))
	for i, p := range players {
		res[i] = LobbyPlayerDTO{
			PlayerDTO: p.toDTO(),
			Connected: p.connected(),
		}
	}
	return res
}

func (p *Player) toDTO() PlayerDTO {
	return PlayerDTO{ID: p.ID, Name: p.Name, Avatar: p.avatar.Load().(string)}
}

func newPlayer(dbPlayer *PlayerDB, sessionID string, conn *websocket.Conn) *Player {
	p := &Player{
		ID:        dbPlayer.ID,
		Name:      dbPlayer.Username,
		SessionID: sessionID,
		Conn:      conn,
		Send:      make(chan []byte, 256),
		done:      make(chan struct{}),
	}
	p.avatar.Store(dbPlayer.Avatar)
	return p
}

// close beendet die Verbindung und darf mehrfach aufgerufen werden.
func (p *Player) close() {
	p.closeOnce.Do(func() {
		close(p.done)
		p.Conn.Close()
	})
}

// newDisconnectedPlayer belegt den Platz eines Spielers, der nach einem Neustart
// des Servers noch nicht wieder verbunden ist.
func newDisconnectedPlayer(saved PlayerDTO) *Player {
	p := &Player{ID: saved.ID, Name: saved.Name, done: make(chan struct{})}
	p.avatar.Store(saved.Avatar)
	close(p.done)
	return p
}

func (p *Player) connected() bool {
	select {
	case <-p.done:
		return false
	default:
		return true
	}
}

// activatePlayer meldet den Spieler an und trennt eine ältere Verbindung desselben Kontos.
func activatePlayer(player *Player) {
	activePlayersLock.Lock()
	oldPlayer := activePlayers[player.ID]
	activePlayers[player.ID] = player
	activePlayersLock.Unlock()

	if oldPlayer == nil {
		return
	}
	log.Printf("Player %s already connected, disconnecting old connection", player.ID)
	oldPlayer.Conn.WriteControl(
		websocket.CloseMessage,
		websocket.FormatCloseMessage(websocket.ClosePolicyViolation, "Duplicate login"),
		time.Now().Add(time.Second),
	)
	oldPlayer.close()
}

// disconnectPlayer meldet den Spieler ab. Liefert false, wenn inzwischen eine
// neuere Verbindung desselben Kontos aktiv ist. Aus der Lobby fliegt er erst,
// wenn er sich nicht rechtzeitig zurückmeldet.
func disconnectPlayer(player *Player) bool {
	player.close()
	time.AfterFunc(reconnectGrace, func() { dropFromLobby(player) })

	activePlayersLock.Lock()
	if activePlayers[player.ID] != player {
		activePlayersLock.Unlock()
		return false
	}
	delete(activePlayers, player.ID)
	activePlayersLock.Unlock()

	pendingInvitesLock.Lock()
	delete(pendingInvites, player.ID)
	pendingInvitesLock.Unlock()

	stopWatching(player)
	markDisconnected(player)
	return true
}

func toBotResponses(bots []*Bot) []BotDTO {
	botDTOs := make([]BotDTO, len(bots))
	for i, b := range bots {
		botDTOs[i] = b.toDTO()
	}
	return botDTOs
}

func (p *Player) writePump() {
	defer p.Conn.Close()

	// Ohne Pings fiele eine tote Verbindung (WLAN weg, Laptop zu) lange nicht auf
	ping := time.NewTicker(pingInterval)
	defer ping.Stop()

	for {
		select {
		case <-ping.C:
			if err := p.Conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(time.Second)); err != nil {
				return
			}
		case <-p.done:
			return
		case msg := <-p.Send:
			if err := p.Conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				log.Println("write error:", err)
				return
			}
		}
	}
}

func sendResponse(p *Player, r Response) {
	sendToAll([]*Player{p}, r)
}

func sendToAll(players []*Player, r Response) {
	msg, err := json.Marshal(r)
	if err != nil {
		log.Printf("MessageType:%v. Marshal error: %v", r.GetType(), err)
		return
	}
	for _, p := range players {
		p.enqueue(msg)
	}
}

// enqueue wartet nie. Kommt ein Client nicht hinterher, wird er getrennt: Er
// verbindet sich neu und bekommt den ganzen Stand, statt mit Lücken weiterzulaufen.
func (p *Player) enqueue(msg []byte) {
	select {
	case <-p.done:
	case p.Send <- msg:
	default:
		log.Printf("Disconnecting %s (send buffer full)", p.ID)
		p.Conn.Close()
	}
}
