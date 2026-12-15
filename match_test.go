package main

import (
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

func TestLeavingAndComingBack(t *testing.T) {
	a, b, id := startedGame(t)
	you := b.state("the start", any1)["you"].(float64)
	b.send("leave_lobby", message{"lobbyID": id})
	a.state("the computer on b's seat", func(s message) bool { return seatOf(s, you)["auto"] == true })
	b.expect("lobby_left")
	for b.find("game_update", 100*time.Millisecond) != nil {
	}
	b.join(id, "")
	if s := b.state("the own seat", any1); s["you"] != you || seatOf(s, you)["auto"] != false {
		t.Errorf("you=%v, want %v", s["you"], you)
	}

	c := newUser(t)
	c.join(id, "")
	if s := c.state("the view of a spectator", any1); s["you"].(float64) != -1 || count(s["hand"]) != 0 {
		t.Errorf("spectator got %v", s["hand"])
	}
	c.send("play_card", message{"lobbyID": id, "card": 1})
	c.expectAlive()
}

func TestOnlyTheAdminEndsTheGame(t *testing.T) {
	a, b, id := startedGame(t)
	a.state("the start", any1)
	b.send("end_game", message{"lobbyID": id})
	b.expect("error")
	a.send("end_game", message{"lobbyID": id})
	b.expect("game_ended")
	s := lobbyState(t, id)
	if s["playing"] != false || count(s["gameStart"]) != 0 {
		t.Errorf("playing=%v, ready=%v", s["playing"], s["gameStart"])
	}
	a.ready(id, true)
	b.ready(id, true)
	b.state("a new game", any1)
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
