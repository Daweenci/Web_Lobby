package main

import (
	"encoding/json"
)

// Jede Nachricht des Clients hat einen Typ. Welche Funktion sie bearbeitet, trägt
// jeder Bereich selbst ein, in seiner eigenen Datei (lobbyRoutes in lobby_handlers.go
// und so weiter). Hier wird nur nachgeschlagen.

type route func(player *Player, raw []byte) error

type router map[MessageType]route

// on meldet einen Handler an. Das Auslesen der Nachricht übernimmt on für alle.
func on[T any](r router, t MessageType, handle func(*Player, T)) {
	if _, taken := r[t]; taken {
		panic("two handlers for " + string(t))
	}
	r[t] = func(player *Player, raw []byte) error {
		var msg T
		if err := json.Unmarshal(raw, &msg); err != nil {
			return err
		}
		handle(player, msg)
		return nil
	}
}

// Ohne Inhalt außer dem Typ
func onEmpty(r router, t MessageType, handle func(*Player)) {
	on(r, t, func(player *Player, _ struct{}) { handle(player) })
}

var routes = func() router {
	r := router{}
	lobbyRoutes(r)
	lobbyAdminRoutes(r)
	botRoutes(r)
	friendRoutes(r)
	privateChatRoutes(r)
	profileRoutes(r)
	gameRoutes(r)
	return r
}()

// dispatch reicht eine Nachricht an ihren Handler weiter.
func dispatch(player *Player, t MessageType, raw []byte) {
	handle, ok := routes[t]
	if !ok {
		sendCodeError(player, CodeUnknownMessageType, "Unknown message type", nil)
		return
	}
	if err := handle(player, raw); err != nil {
		sendCodeError(player, CodeInvalidFormat, "Invalid message format", nil)
	}
}
