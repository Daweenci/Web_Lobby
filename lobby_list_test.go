package main

import (
	"fmt"
	"testing"
	"time"
)

// listed wartet auf die Meldung zu genau dieser Lobby.
func (c *client) listed(msgType, lobbyID string) message {
	c.t.Helper()
	for {
		msg := c.expect(msgType)
		if msg["lobbyID"] == lobbyID {
			return msg
		}
		if lobby, ok := msg["lobby"].(map[string]any); ok && lobby["id"] == lobbyID {
			return lobby
		}
	}
}

func TestMenuSeesOnlyChangedLobby(t *testing.T) {
	menu, a, b := newUser(t), newUser(t), newUser(t)
	id := a.createLobby(3, "")
	menu.listed("lobby_listed", id)
	b.join(id, "")
	if l := menu.listed("lobby_listed", id); count(l["players"]) != 2 {
		t.Errorf("%d players listed, want 2", count(l["players"]))
	}
	a.addBot(id)
	if l := menu.listed("lobby_listed", id); count(l["bots"]) != 1 {
		t.Errorf("%d bots listed, want 1", count(l["bots"]))
	}
	for _, c := range []*client{a, b} {
		c.send("leave_lobby", message{"lobbyID": id})
		c.expect("lobby_left")
	}
	menu.listed("lobby_unlisted", id)
}

func TestPlayersInLobbyGetNoListUpdates(t *testing.T) {
	inLobby, other := newUser(t), newUser(t)
	id := inLobby.createLobby(2, "")
	for inLobby.find("lobby_listed", 300*time.Millisecond) != nil { // Reste von vor dem Betreten
	}
	otherID := other.createLobby(2, "")
	if msg := inLobby.find("lobby_listed", 500*time.Millisecond); msg != nil {
		t.Errorf("player in a lobby got %v", msg)
	}

	// Beim Verlassen kommt die ganze Liste, danach wieder einzelne Änderungen
	inLobby.send("leave_lobby", message{"lobbyID": id})
	found := false
	for _, l := range inLobby.expect("lobby_list")["lobbies"].([]any) {
		found = found || l.(map[string]any)["id"] == otherID
	}
	if !found {
		t.Error("list after leaving does not contain the other lobby")
	}
	other.send("leave_lobby", message{"lobbyID": otherID})
	inLobby.listed("lobby_unlisted", otherID)
}

func TestChatHistoryIsLimited(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	for i := range maxChatHistory + 5 {
		a.send("send_lobby_chat_message", message{"lobbyID": id, "content": fmt.Sprint(i)})
		a.expect("lobby_chat_message")
	}
	_, welcome := a.reconnect()
	history := welcome["chatHistory"].([]any)
	if len(history) != maxShownChat || history[0].(map[string]any)["content"] != fmt.Sprint(maxChatHistory+5-maxShownChat) {
		t.Errorf("%d messages, first one %v", len(history), history[0])
	}
}

func TestSlowClientIsDisconnected(t *testing.T) {
	a := newUser(t)
	player, _ := getActivePlayer(a.id)
	msg := []byte(`{"type":"test"}`)
	for range 200_000 {
		player.enqueue(msg)
		if !player.connected() {
			return
		}
	}
	t.Error("client with a full buffer is still connected")
}
