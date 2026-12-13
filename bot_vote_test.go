package main

import (
	"testing"
	"time"
)

func (c *client) ready(lobbyID string, ready bool) {
	msgType := "cancel_game"
	if ready {
		msgType = "start_game"
	}
	c.send(msgType, message{"lobbyID": lobbyID})
}

// expectVotes wartet, bis alle Bots Zeit zum Abstimmen hatten.
func expectVotes(t *testing.T, lobbyID string, want int) {
	t.Helper()
	time.Sleep(400 * time.Millisecond)
	if got := count(lobbyState(t, lobbyID)["gameStart"]); got != want {
		t.Fatalf("%d votes, want %d", got, want)
	}
}

func TestBotsVoteAfterAllPlayers(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	b.join(id, "")
	a.addBot(id)
	a.addBot(id)

	a.ready(id, true)
	expectVotes(t, id, 1) // b fehlt noch
	b.ready(id, true)
	expectVotes(t, id, 4)
	b.ready(id, false)
	expectVotes(t, id, 1) // nur a bleibt bereit
	b.send("leave_lobby", message{"lobbyID": id})
	expectVotes(t, id, 3) // jetzt sind wieder alle Spieler bereit
}

func TestBotsFollowLobbyChanges(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	a.ready(id, true)
	a.send("add_bot_to_lobby", message{"lobbyID": id})
	bot := a.expect("bot_joined")["bot"].(map[string]any)["id"]
	expectVotes(t, id, 2) // neuer Bot zieht nach
	b.join(id, "")
	expectVotes(t, id, 1) // neuer Spieler ist noch nicht bereit
	b.ready(id, true)
	expectVotes(t, id, 3)
	a.send("remove_bot_from_lobby", message{"lobbyID": id, "botID": bot})
	expectVotes(t, id, 2) // die Stimme geht mit dem Bot
}

func TestBotIgnoresQuickCancel(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	a.addBot(id)
	a.ready(id, true)
	a.ready(id, false)
	expectVotes(t, id, 0)
}
