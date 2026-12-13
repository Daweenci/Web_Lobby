package main

import (
	"testing"
	"time"
)

// reconnect öffnet eine neue Verbindung mit denselben Cookies, wie ein Reload.
func (c *client) reconnect() (*client, message) {
	c.t.Helper()
	next := dial(c.t, c.jar)
	next.id, next.name = c.id, c.name
	return next, next.expect("welcome")
}

func expectRejoined(t *testing.T, welcome message, lobbyID string) {
	t.Helper()
	lobby, _ := welcome["lobby"].(map[string]any)
	if lobby == nil || lobby["id"] != lobbyID {
		t.Fatalf("not back in the lobby: %v", welcome["lobby"])
	}
	if count(welcome["chatHistory"]) != 1 {
		t.Errorf("%d chat messages, want 1", count(welcome["chatHistory"]))
	}
}

func TestReloadReturnsToLobby(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "geheim")
	b.join(id, "geheim")
	b.send("send_lobby_chat_message", message{"lobbyID": id, "content": "hi"})
	a.expect("lobby_chat_message")

	a.conn.Close()
	time.Sleep(100 * time.Millisecond)
	a2, welcome := a.reconnect()
	expectRejoined(t, welcome, id)

	s := lobbyState(t, id)
	if count(s["players"]) != 2 || s["adminID"] != a.id {
		t.Errorf("players=%d admin=%v", count(s["players"]), s["adminID"])
	}
	// Die neue Verbindung ist vollwertiges Mitglied
	b.send("send_lobby_chat_message", message{"lobbyID": id, "content": "wieder da?"})
	a2.expect("lobby_chat_message")
}

func TestNewTabTakesOverLobby(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "hi"})
	a.expect("lobby_chat_message")

	second, welcome := a.reconnect() // der alte Tab ist noch offen
	expectRejoined(t, welcome, id)
	a.find("-", time.Second)
	if code := a.code.Load(); code != 1008 {
		t.Errorf("old tab close code %d, want 1008", code)
	}
	time.Sleep(reconnectGrace + 300*time.Millisecond) // die Frist der alten Verbindung darf nichts auslösen
	if lobbyState(t, id) == nil {
		t.Error("lobby was removed although the second tab is connected")
	}
	second.expectAlive()
}

func TestPlayerIsRemovedAfterGrace(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "")
	b.join(id, "")
	a.conn.Close()
	time.Sleep(reconnectGrace + 300*time.Millisecond)
	if s := lobbyState(t, id); count(s["players"]) != 1 || s["adminID"] != b.id {
		t.Errorf("players=%d admin=%v", count(s["players"]), s["adminID"])
	}
	if _, welcome := a.reconnect(); welcome["lobby"] != nil {
		t.Error("player is back although the grace period is over")
	}
	b.conn.Close()
	time.Sleep(reconnectGrace + 300*time.Millisecond)
	if lobbyState(t, id) != nil {
		t.Error("abandoned lobby was not deleted")
	}
}

func TestLogoutLeavesLobbyAtOnce(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	authPost(t, "/auth/logout", a.jar[refreshCookie])
	if lobbyState(t, id) != nil {
		t.Error("lobby still exists after logout")
	}
}
