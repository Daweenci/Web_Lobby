package main

import (
	"strings"
	"testing"
	"time"
)

func savedState(t *testing.T, lobbyID string) (savedLobby, bool) {
	t.Helper()
	flushLobbies()
	saved, err := readLobbies()
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range saved {
		if s.ID == lobbyID {
			return s, true
		}
	}
	return savedLobby{}, false
}

// restart ersetzt die Lobby im Speicher durch den Stand aus der Datenbank.
func restart(t *testing.T, lobbyID string, players ...*client) {
	t.Helper()
	saved, ok := savedState(t, lobbyID)
	if !ok {
		t.Fatal("lobby is not in the database")
	}
	old, _ := getLobby(lobbyID)
	for _, p := range players {
		p.conn.Close()
		clearLobbyOfPlayer(p.id, old)
	}
	time.Sleep(100 * time.Millisecond)
	chat, err := readLobbyChat(lobbyID)
	if err != nil {
		t.Fatal(err)
	}
	restoreLobby(saved, chat)
}

func TestLobbySurvivesRestart(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(3, "geheim")
	b.join(id, "geheim")
	a.addBot(id)
	a.setKey("key-a")
	a.share(id, true)
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "erste"})
	b.expect("lobby_chat_message")
	for a.expect("lobby_chat_message")["isBot"] != true { // Antwort des Bots abwarten
	}
	<-geminiCalls

	restart(t, id, a, b)
	a2, welcome := a.reconnect()
	lobby, _ := welcome["lobby"].(map[string]any)
	if lobby == nil || count(lobby["players"]) != 2 || count(lobby["bots"]) != 1 {
		t.Fatalf("lobby not restored: %v", lobby)
	}
	if lobby["adminID"] != a.id || lobby["shareAdminKey"] != true {
		t.Errorf("admin=%v share=%v", lobby["adminID"], lobby["shareAdminKey"])
	}
	if count(welcome["chatHistory"]) != 2 {
		t.Errorf("%d messages, want 2", count(welcome["chatHistory"]))
	}
	a2.expectPayer(id, "key-a") // der Bot lebt wieder

	// b kommt nicht zurück, und das Passwort gilt weiter
	time.Sleep(reconnectGrace + 300*time.Millisecond)
	if s := lobbyState(t, id); count(s["players"]) != 1 {
		t.Errorf("%d players, want 1", count(s["players"]))
	}
	c := newUser(t)
	c.send("join_lobby", message{"lobbyID": id, "password": "falsch"})
	c.expect("join_lobby_failed")
	c.join(id, "geheim")
}

func TestLobbyPasswordIsHashed(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "geheim")
	if s, ok := savedState(t, id); !ok || s.PasswordHash == "" || strings.Contains(s.PasswordHash, "geheim") {
		t.Errorf("saved password: %q", s.PasswordHash)
	}
}

func TestClosedLobbyIsDeleted(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "hi"})
	a.expect("lobby_chat_message")
	if _, ok := savedState(t, id); !ok {
		t.Fatal("lobby was not saved")
	}
	a.send("leave_lobby", message{"lobbyID": id})
	a.expect("lobby_left")
	if _, ok := savedState(t, id); ok {
		t.Error("closed lobby is still in the database")
	}
	if chat, _ := readLobbyChat(id); len(chat) != 0 {
		t.Error("chat of the closed lobby is still in the database")
	}
}

func TestSavedChatIsLimited(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	for range maxChatHistory + 5 {
		a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "x"})
		a.expect("lobby_chat_message")
	}
	savedState(t, id)
	if chat, _ := readLobbyChat(id); len(chat) != maxChatHistory {
		t.Errorf("%d messages saved, want %d", len(chat), maxChatHistory)
	}
}

// Schlägt das Speichern fehl, gehen die Nachrichten nicht verloren.
func TestFailedSaveKeepsMessages(t *testing.T) {
	lobby := &Lobby{ID: "retry-test", Name: "L", MaxPlayers: 2}
	lobby.unsavedChat = []LobbyChatMessage{{Content: "\x00"}} // lehnt Postgres ab
	if err := writeLobby(lobby); err == nil || len(lobby.unsavedChat) != 1 {
		t.Fatalf("err=%v, %d messages kept", err, len(lobby.unsavedChat))
	}
	lobby.unsavedChat[0].Content = "hi"
	if err := writeLobby(lobby); err != nil {
		t.Fatal(err)
	}
	if chat, _ := readLobbyChat(lobby.ID); len(chat) != 1 {
		t.Errorf("%d messages saved, want 1", len(chat))
	}
	db.Exec(`DELETE FROM lobbies WHERE id = $1`, lobby.ID)
}
