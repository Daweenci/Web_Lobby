package main

import (
	"strings"
	"testing"
)

func (c *client) updateLobby(id, name string, maxPlayers int, isPrivate bool, password string) {
	c.t.Helper()
	c.send("update_lobby", message{
		"lobbyID": id, "lobbyName": name, "maxPlayers": maxPlayers, "isPrivate": isPrivate, "password": password,
	})
}

func (c *client) expectWrongPassword(lobbyID, password string) {
	c.t.Helper()
	c.send("join_lobby", message{"lobbyID": lobbyID, "password": password})
	if m := c.expect("join_lobby_failed"); m["wrongPassword"] != true {
		c.t.Errorf("join with %q: %v", password, m)
	}
}

func TestAdminChangesLobby(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "")

	a.updateLobby(id, "new name", 3, true, "first")
	lobby := b.expect("lobby_listed")["lobby"].(map[string]any)
	for lobby["id"] != id || lobby["name"] != "new name" { // auch andere Tests melden Lobbys
		lobby = b.expect("lobby_listed")["lobby"].(map[string]any)
	}
	if lobby["maxPlayers"] != 3.0 || lobby["isPrivate"] != true {
		t.Errorf("wrong settings: %v", lobby)
	}
	b.expectWrongPassword(id, "")

	a.updateLobby(id, "new name", 3, true, "") // ohne Passwort bleibt das alte
	a.expectAlive()
	b.expectWrongPassword(id, "nope")

	a.updateLobby(id, "new name", 3, true, "second")
	a.expectAlive()
	b.expectWrongPassword(id, "first")
	b.join(id, "second")

	a.updateLobby(id, "new name", 3, false, "")
	a.expectAlive()
	newUser(t).join(id, "")
}

func TestLobbySettingsAreValidated(t *testing.T) {
	a, b, c := newUser(t), newUser(t), newUser(t)
	id := a.createLobby(3, "")
	b.join(id, "")
	c.join(id, "")

	b.updateLobby(id, "mine now", 4, false, "")
	b.expect("error")
	for name, send := range map[string]func(){
		"too few seats":    func() { a.updateLobby(id, "x", 2, false, "") },
		"too many seats":   func() { a.updateLobby(id, "x", 5, false, "") },
		"empty name":       func() { a.updateLobby(id, " ", 3, false, "") },
		"long name":        func() { a.updateLobby(id, strings.Repeat("ä", maxLobbyNameLength+1), 3, false, "") },
		"missing password": func() { a.updateLobby(id, "x", 3, true, "") },
		"short password":   func() { a.updateLobby(id, "x", 3, true, "abc") },
	} {
		send()
		if a.find("error", 3e9) == nil {
			t.Errorf("%s accepted", name)
		}
	}
	if s := lobbyState(t, id); s["name"] != "lobby of "+a.name || s["maxPlayers"] != 3.0 || s["isPrivate"] != false {
		t.Errorf("lobby changed anyway: %v", s)
	}
}

func TestOnlyAdminKicks(t *testing.T) {
	a, b, c := newUser(t), newUser(t), newUser(t)
	id := a.createLobby(3, "")
	b.join(id, "")
	c.join(id, "")

	b.send("kick_player", message{"lobbyID": id, "targetID": c.id})
	b.expect("error")
	a.send("kick_player", message{"lobbyID": id, "targetID": c.id})
	if m := c.expect("lobby_left"); m["message"] == nil {
		t.Error("kicked player is not told why")
	}
	if s := lobbyState(t, id); count(s["players"]) != 2 {
		t.Errorf("%d players, want 2", count(s["players"]))
	}
	c.createLobby(2, "") // er kann normal weitermachen
}

func TestAdminSelectsTheGame(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(3, "")
	b.join(id, "")
	if s := lobbyState(t, id); s["game"] != "card-ludo" {
		t.Errorf("new lobby plays %v", s["game"])
	}
	b.send("select_game", message{"lobbyID": id, "game": "card-ludo"})
	b.expect("error")
	a.send("select_game", message{"lobbyID": id, "game": "chess"})
	a.expect("error")

	// Wechselt das Spiel, muss man für das neue wieder bereit sein
	games = append(games, GameInfo{ID: "test-game", MinPlayers: 2, MaxPlayers: 4})
	defer func() { games = games[:len(games)-1] }()
	a.send("start_game", message{"lobbyID": id})
	a.send("select_game", message{"lobbyID": id, "game": "test-game"})
	a.expectAlive()
	if s := lobbyState(t, id); s["game"] != "test-game" || len(s["gameStart"].([]any)) != 0 {
		t.Errorf("game=%v ready=%v", s["game"], s["gameStart"])
	}
}

func TestTransferAdmin(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(3, "")
	b.join(id, "")
	a.send("add_bot_to_lobby", message{"lobbyID": id})
	botID := a.expect("bot_joined")["bot"].(map[string]any)["id"]

	a.send("transfer_admin", message{"lobbyID": id, "targetID": botID})
	a.expect("error")
	b.send("transfer_admin", message{"lobbyID": id, "targetID": b.id})
	b.expect("error")

	lobby, _ := getLobby(id)
	lobby.Lock.Lock()
	lobby.ShareAdminKey = true
	lobby.Lock.Unlock()
	a.send("transfer_admin", message{"lobbyID": id, "targetID": b.id})
	a.expectAlive()
	if s := lobbyState(t, id); s["adminID"] != b.id || s["shareAdminKey"] != false {
		t.Errorf("admin=%v shared=%v", s["adminID"], s["shareAdminKey"])
	}
	a.send("kick_player", message{"lobbyID": id, "targetID": b.id})
	a.expect("error")
}
