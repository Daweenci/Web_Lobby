package main

import (
	"strings"
	"testing"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// fastMatches schaltet den Spielstart für einen Test ein, mit kurzen Wegen.
func fastMatches(t *testing.T) {
	t.Helper()
	config := game.DefaultConfig
	config.Countdown = 50 * time.Millisecond
	config.Step = 20 * time.Millisecond
	config.Refill = 300 * time.Millisecond
	minMatchPlayers, matchConfig = 2, config
	t.Cleanup(func() { minMatchPlayers = 99 })
}

// state wartet auf einen Spielstand, auf den ok zutrifft.
func (c *client) state(what string, ok func(state message) bool) message {
	c.t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		m := c.find("game_update", time.Until(deadline))
		if m == nil {
			break
		}
		state := message(m["state"].(map[string]any))
		if ok(state) {
			return state
		}
	}
	c.t.Fatalf("%s: no game state with %s", c.name, what)
	return nil
}

func any1(message) bool { return true }

func seatOf(state message, i float64) map[string]any {
	return state["seats"].([]any)[int(i)].(map[string]any)
}

// startedGame liefert zwei Spieler mitten im Spiel.
func startedGame(t *testing.T) (a, b *client, lobbyID string) {
	t.Helper()
	fastMatches(t)
	a, b = newUser(t), newUser(t)
	lobbyID = a.createLobby(4, "") // zwei Plätze bleiben frei
	b.join(lobbyID, "")
	a.ready(lobbyID, true)
	a.expectNone("game_update")
	b.ready(lobbyID, true)
	return a, b, lobbyID
}

func TestGameStartsWhenEveryoneIsReady(t *testing.T) {
	a, b, id := startedGame(t)
	first := a.expect("game_update")
	if count(first["players"]) != 2 {
		t.Fatalf("players %v", first["players"])
	}
	own := first["state"].(map[string]any)
	other := b.state("the start", any1)
	if count(own["hand"]) != 6 || own["you"] == other["you"] {
		t.Fatalf("you=%v and %v, hand %v", own["you"], other["you"], own["hand"])
	}
	if lobbyState(t, id)["playing"] != true {
		t.Error("the list does not show that they are playing")
	}
	a.ready(id, false) // ändert jetzt nichts mehr
	a.expectAlive()
}

func TestCountdownNeedsEveryoneToStayReady(t *testing.T) {
	startDelay = 600 * time.Millisecond
	t.Cleanup(func() { startDelay = 100 * time.Millisecond })
	a, b, id := startedGame(t)
	time.Sleep(100 * time.Millisecond)
	if left, _ := lobbyState(t, id)["startsIn"].(float64); left <= 0 || left > 600 {
		t.Fatalf("starts in %v ms", left)
	}
	b.ready(id, false)
	time.Sleep(800 * time.Millisecond)
	if s := lobbyState(t, id); s["playing"] != false || s["startsIn"] != nil {
		t.Fatalf("playing=%v, startsIn=%v", s["playing"], s["startsIn"])
	}
	b.ready(id, true) // zählt wieder von vorn
	time.Sleep(300 * time.Millisecond)
	if lobbyState(t, id)["playing"] != false {
		t.Fatal("started too early")
	}
	a.state("the start", any1)
}

func TestAloneIsNotEnough(t *testing.T) {
	fastMatches(t)
	a := newUser(t)
	id := a.createLobby(4, "")
	a.ready(id, true)
	a.expectNone("game_update")
	a.addBot(id)
	if s := a.state("a bot", any1); len(s["seats"].([]any)) != 2 {
		t.Error("the bot does not play")
	}
}

func TestPlayingACard(t *testing.T) {
	a, b, id := startedGame(t)
	state := a.state("the start", any1)
	time.Sleep(100 * time.Millisecond)

	a.send("play_card", message{"lobbyID": id, "card": 99999})
	a.expect("game_rejected")

	card := 0.0
	for _, c := range state["hand"].([]any) {
		if c := c.(map[string]any); len(c["kind"].(string)) == 1 {
			card = c["id"].(float64)
		}
	}
	if card == 0 {
		t.Skip("no number card, very unlikely")
	}
	you := state["you"].(float64)
	a.send("play_card", message{"lobbyID": id, "card": card, "figure": 0})
	b.state("a's figure on the board", func(s message) bool {
		f := seatOf(s, you)["figures"].([]any)[0].(map[string]any)
		return f["walkAt"].(float64) == 0 && f["pos"].(float64) > 0
	})
	b.send("new_hand", message{"lobbyID": id})
	a.state("b without cards", func(s message) bool { return seatOf(s, 1-you)["cards"].(float64) == 0 })
	a.state("b with new cards", func(s message) bool { return seatOf(s, 1-you)["cards"].(float64) == 6 })
}

// notice wartet auf einen Hinweis, der text enthält.
func (c *client) notice(text string) {
	c.t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		m := c.find("game_notice", time.Until(deadline))
		if m == nil {
			break
		}
		if strings.Contains(m["message"].(string), text) {
			return
		}
	}
	c.t.Fatalf("%s: no notice with %q", c.name, text)
}

// spectators wartet, bis die Zahl der Zuschauer n ist.
func (c *client) spectators(n float64) {
	c.t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		m := c.find("game_spectators", time.Until(deadline))
		if m == nil {
			break
		}
		if m["count"] == n {
			return
		}
	}
	c.t.Fatalf("%s: never %v spectators", c.name, n)
}

func TestLeavingTheGameAndComingBack(t *testing.T) {
	a, b, id := startedGame(t)
	you := b.state("the start", any1)["you"].(float64)
	a.state("the start", any1)

	b.send("leave_game", message{"lobbyID": id})
	b.expect("game_left")
	a.state("the computer on b's seat", func(s message) bool { return seatOf(s, you)["auto"] == true })
	a.notice(b.name + " left the game, a bot takes over")
	if seated := lobbyState(t, id)["seated"]; count(seated) != 2 {
		t.Errorf("seated %v", seated)
	}
	b.send("play_card", message{"lobbyID": id, "card": 1}) // aus der Lobby heraus geht nichts
	b.expectNone("game_rejected")

	b.send("return_to_game", message{"lobbyID": id})
	if s := b.state("the own seat", any1); s["you"] != you || seatOf(s, you)["auto"] != false {
		t.Errorf("you=%v, want %v", s["you"], you)
	}
	a.notice(b.name + " is back and takes over again")
}

func TestLeavingTheLobbyLosesTheSeat(t *testing.T) {
	a, b, id := startedGame(t)
	you := b.state("the start", any1)["you"].(float64)
	b.send("leave_lobby", message{"lobbyID": id})
	b.expect("lobby_left")
	a.notice(b.name + " left the game, a bot takes over")
	a.state("the computer on b's seat", func(s message) bool { return seatOf(s, you)["auto"] == true })

	b.join(id, "")
	if s := b.state("the view of a spectator", any1); s["you"].(float64) != -1 || count(s["hand"]) != 0 {
		t.Errorf("b got seat %v and %v", s["you"], s["hand"])
	}
	a.notice(b.name + " is watching")
	a.spectators(1)
	b.send("play_card", message{"lobbyID": id, "card": 1})
	b.expectAlive()
}

func TestGameEndsWhenAllPlayersLeft(t *testing.T) {
	a, b, id := startedGame(t)
	a.state("the start", any1)
	c := newUser(t)
	c.join(id, "")
	c.state("the view of a spectator", any1)

	a.send("leave_game", message{"lobbyID": id})
	b.notice(a.name + " left the game")
	b.send("leave_game", message{"lobbyID": id})
	// Kein "ein Bot übernimmt" vorher, das Spiel ist ja vorbei
	for m := range c.in {
		if m["type"] == "game_notice" && strings.HasPrefix(m["message"].(string), b.name+" ") {
			t.Errorf("notice %q", m["message"])
		}
		if m["type"] == "game_ended" {
			if !strings.Contains(m["message"].(string), "no real players") {
				t.Errorf("game ended with %q", m["message"])
			}
			break
		}
	}
	s := lobbyState(t, id)
	if s["playing"] != false || count(s["gameStart"]) != 0 || count(s["members"]) != 0 {
		t.Errorf("playing=%v, ready=%v", s["playing"], s["gameStart"])
	}
	a.addBot(id) // die Lobby lässt sich wieder ändern
}

func TestTheLobbyIsFrozenDuringTheGame(t *testing.T) {
	a, b, id := startedGame(t)
	a.state("the start", any1)
	for _, try := range []func(){
		func() { a.send("add_bot_to_lobby", message{"lobbyID": id}) },
		func() { a.updateLobby(id, "New name", 4, false, "") },
		func() { a.send("kick_player", message{"lobbyID": id, "targetID": b.id}) },
		func() { a.send("transfer_admin", message{"lobbyID": id, "targetID": b.id}) },
		func() { a.send("end_game", message{"lobbyID": id}) }, // gibt es nicht mehr
	} {
		try()
		if m := a.expect("error"); !strings.Contains(m["error"].(string), "game is running") && m["error"] != "Unknown message type" {
			t.Errorf("error %v", m["error"])
		}
	}
	if s := lobbyState(t, id); s["name"] == "New name" || count(s["players"]) != 2 || s["adminID"] != a.id {
		t.Errorf("lobby changed: %v", s)
	}
}

func TestOnlyTheAdminManagesBotsWhenLocked(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	b.join(id, "")
	if lobbyState(t, id)["botsLocked"] != true {
		t.Fatal("new lobbies should lock the bots")
	}
	b.send("add_bot_to_lobby", message{"lobbyID": id})
	b.expect("error")
	a.addBot(id)

	a.send("update_lobby", message{"lobbyID": id, "lobbyName": "L", "maxPlayers": 4, "botsLocked": false})
	b.expect("lobby_updated")
	b.addBot(id)
}

func TestWatchingFromOutside(t *testing.T) {
	emoteCooldown = 0
	t.Cleanup(func() { emoteCooldown = 3 * time.Second })
	fastMatches(t)
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "secret")
	b.join(id, "secret")
	a.ready(id, true)
	b.ready(id, true)
	a.state("the start", any1)

	c := newUser(t)
	c.send("watch_game", message{"lobbyID": id, "password": "wrong"})
	if m := c.expect("join_lobby_failed"); m["wrongPassword"] != true {
		t.Fatalf("watch with a wrong password: %v", m)
	}
	c.send("watch_game", message{"lobbyID": id, "password": "secret"})
	if s := c.state("the view of a spectator", any1); s["you"].(float64) != -1 {
		t.Fatalf("watcher got seat %v", s["you"])
	}
	a.spectators(1)
	a.expectNone("game_notice") // Zuschauer von außen kommen still

	c.send("emote", message{"lobbyID": id, "emote": "wow"})
	if m := a.expect("game_emote"); m["seat"] != -1.0 || m["name"] != c.name {
		t.Errorf("emote %v", m)
	}
	c.send("send_lobby_chat_message", message{"lobbyID": id, "content": "hello"})
	a.expectNone("lobby_chat_message")

	a.send("leave_game", message{"lobbyID": id})
	b.send("leave_game", message{"lobbyID": id})
	c.expect("game_ended")
	c.send("emote", message{"lobbyID": id, "emote": "wow"})
	c.expectAlive()
}

// Ein Spieler gegen drei Bots.
func TestGameWithBots(t *testing.T) {
	fastMatches(t)
	matchConfig.Step = time.Millisecond
	a := newUser(t)
	id := a.createLobby(4, "")
	for range 3 {
		a.addBot(id)
	}
	a.ready(id, true)
	if s := a.state("four seats", any1); len(s["seats"].([]any)) != 4 {
		t.Fatal("somebody is missing")
	}
	a.state("bots that move", func(s message) bool {
		for _, seat := range s["seats"].([]any) {
			if seat.(map[string]any)["played"].(float64) == 0 && seat.(map[string]any)["auto"] == true {
				return false
			}
		}
		return true
	})
	a.send("leave_lobby", message{"lobbyID": id})
	a.expect("lobby_left") // die leere Lobby nimmt das Spiel mit
	a.expectAlive()
}

func TestEmotesReachEveryoneWithACooldown(t *testing.T) {
	emoteCooldown = 300 * time.Millisecond
	t.Cleanup(func() { emoteCooldown = 3 * time.Second })
	a, b, id := startedGame(t)
	you := a.state("the start", any1)["you"].(float64)

	a.send("emote", message{"lobbyID": id, "emote": "wow"})
	got := b.expect("game_emote")
	if got["seat"].(float64) != you || got["emote"] != "wow" {
		t.Fatalf("emote %v", got)
	}
	a.expect("game_emote") // man sieht sich selbst

	a.send("emote", message{"lobbyID": id, "emote": "hi"})  // zu schnell
	a.send("emote", message{"lobbyID": id, "emote": "boo"}) // gibt es nicht
	b.expectNone("game_emote")

	time.Sleep(350 * time.Millisecond)
	a.send("emote", message{"lobbyID": id, "emote": "revenge"})
	if got := b.expect("game_emote"); got["emote"] != "revenge" {
		t.Fatalf("emote %v", got)
	}
}

// Der Spiel-Chat ist ein eigener Chat: nur für die, die das Spiel sehen, und die
// Bots reden darin über das Spiel.
func TestTheGameHasItsOwnChat(t *testing.T) {
	fastMatches(t)
	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	b.join(id, "")
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "before the game"})
	b.expect("lobby_chat_message")
	a.addBot(id)
	a.ready(id, true)
	b.ready(id, true)
	a.state("the start", any1)
	c := newUser(t)
	c.send("watch_game", message{"lobbyID": id})
	c.state("the view of a spectator", any1)

	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "gg", "inGame": true})
	if m := b.expect("lobby_chat_message"); m["inGame"] != true || m["content"] != "gg" {
		t.Fatalf("game chat %v", m)
	}
	c.expectNone("lobby_chat_message")
	a.expect("lobby_chat_message") // die eigene

	b.send("leave_game", message{"lobbyID": id})
	b.expect("game_left")
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "only in the game", "inGame": true})
	b.expectNone("lobby_chat_message")
	a.expect("lobby_chat_message")
	b.send("send_lobby_chat_message", message{"lobbyID": id, "content": "ignored", "inGame": true})
	b.send("send_lobby_chat_message", message{"lobbyID": id, "content": "in the lobby"})
	if m := a.expect("lobby_chat_message"); m["inGame"] == true || m["content"] != "in the lobby" {
		t.Fatalf("lobby chat %v", m)
	}

	lobby, _ := getLobby(id)
	lobby.Lock.Lock()
	req := newScriptRequest(lobby, rollRound(lobby), 1, nil)
	lobby.Lock.Unlock()
	for _, want := range []string{"Card Ludo", "in the goal", "How the bots feel right now", "[player] " + a.name + ": only in the game"} {
		if !strings.Contains(req.chat, want) {
			t.Errorf("the bots don't see %q:\n%s", want, req.chat)
		}
	}
	for _, unwanted := range []string{"before the game", "in the lobby", "ignored"} {
		if strings.Contains(req.chat, unwanted) {
			t.Errorf("the bots see %q in the game", unwanted)
		}
	}
	if !strings.Contains(req.system, "in-game chat") {
		t.Error("the bots don't know they are in the game chat")
	}

	b.send("return_to_game", message{"lobbyID": id})
	s := b.expect("game_update")
	for s["players"] == nil {
		s = b.expect("game_update")
	}
	if chat, _ := s["chat"].([]any); len(chat) != 2 {
		t.Errorf("back in the game with %d chat messages, want 2", len(chat))
	}
}

// Verlässt der letzte Mensch die Lobby, erfahren die Zuschauer, dass das Spiel
// deshalb vorbei ist, und nicht, dass ein Bot übernimmt.
func TestLastPlayerLeavingTheLobbyEndsTheGame(t *testing.T) {
	fastMatches(t)
	a := newUser(t)
	id := a.createLobby(4, "")
	a.addBot(id)
	a.ready(id, true)
	a.state("the start", any1)
	c := newUser(t)
	c.send("watch_game", message{"lobbyID": id})
	c.state("the view of a spectator", any1)

	a.send("leave_lobby", message{"lobbyID": id})
	for m := range c.in {
		if m["type"] == "game_notice" {
			t.Errorf("notice %q", m["message"])
		}
		if m["type"] == "game_ended" {
			if !strings.Contains(m["message"].(string), "no real players") {
				t.Errorf("game ended with %q", m["message"])
			}
			break
		}
	}
}
