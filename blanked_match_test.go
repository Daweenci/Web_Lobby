package main

import (
	"testing"
	"time"

	"github.com/Daweenci/Web_Lobby/blanked"
)

func TestBlackoutKeyRequiredForBotsAndKeySaver(t *testing.T) {
	fastMatches(t)

	a := newUser(t)
	id := a.createLobby(4, "")
	a.send("select_game", message{"lobbyID": id, "game": blankedGame})
	a.expect("lobby_updated")

	// Mit Bots aber ohne Gemini-Key darf Blackout nicht starten
	a.addBot(id)
	a.addBot(id)
	if ready := lobbyState(t, id)["botKeyReady"]; ready != false {
		t.Fatalf("botKeyReady = %v, want false without key", ready)
	}
	a.send("start_game", message{"lobbyID": id})
	a.expect("error")

	// Globaler Sparmodus lässt sich speichern und bleibt in der DB
	a.send("set_key_saver", message{"enabled": true})
	if enabled := a.expect("key_saver")["enabled"]; enabled != true {
		t.Fatalf("key_saver = %v, want true", enabled)
	}
	if !getKeySaver(a.id) {
		t.Fatal("save_api_key was not persisted")
	}

	// Mit gesetztem Key ist Solo + Bots sofort startklar
	a.setKey("key-blackout")
	if ready := lobbyState(t, id)["botKeyReady"]; ready != true {
		t.Fatalf("botKeyReady = %v, want true with key", ready)
	}
}

func TestBlackoutHumanOnlyWithoutKeyAndRedrawVote(t *testing.T) {
	fastMatches(t)
	oldPick, oldJudge, oldReveal := blanked.PickTime, blanked.JudgeTime, blanked.RevealTime
	blanked.PickTime, blanked.JudgeTime, blanked.RevealTime = 5*time.Second, 5*time.Second, 100*time.Millisecond
	t.Cleanup(func() {
		blanked.PickTime, blanked.JudgeTime, blanked.RevealTime = oldPick, oldJudge, oldReveal
	})

	a, b, c := newUser(t), newUser(t), newUser(t)
	id := a.createLobby(4, "")
	a.send("select_game", message{"lobbyID": id, "game": blankedGame})
	b.join(id, "")
	c.join(id, "")

	// Rein unter Menschen braucht Blackout keinen Key
	if ready := lobbyState(t, id)["botKeyReady"]; ready != true {
		t.Fatalf("human-only botKeyReady = %v, want true", ready)
	}

	a.ready(id, true)
	b.ready(id, true)
	c.ready(id, true)

	clients := []*client{a, b, c}
	pickPhase := func(s message) bool { return s["kind"] == "blanked" && s["phase"] == "pick" }
	stateA := a.state("blackout pick", pickPhase)
	stateB := b.state("blackout pick", pickPhase)
	stateC := c.state("blackout pick", pickPhase)
	states := []message{stateA, stateB, stateC}

	// Alle stimmen für Handtausch -> redrawCount wird 1, jeder hat 5 neue Karten
	a.send("blanked_redraw", message{"lobbyID": id, "yes": true})
	b.send("blanked_redraw", message{"lobbyID": id, "yes": true})
	c.send("blanked_redraw", message{"lobbyID": id, "yes": true})
	afterRedraw := a.state("redrawn", func(s message) bool {
		return s["kind"] == "blanked" && s["redrawCount"].(float64) == 1
	})
	if len(afterRedraw["hand"].([]any)) != blanked.HandSize {
		t.Fatalf("hand size after redraw = %d, want %d", len(afterRedraw["hand"].([]any)), blanked.HandSize)
	}
	// Ein zweiter Handtausch in derselben Runde wird abgelehnt
	a.send("blanked_redraw", message{"lobbyID": id, "yes": true})
	a.expect("game_rejected")

	// Aktualisierte Hände für alle 3 holen
	states = []message{
		afterRedraw,
		b.state("redrawn b", func(s message) bool { return s["kind"] == "blanked" && s["redrawCount"].(float64) == 1 }),
		c.state("redrawn c", func(s message) bool { return s["kind"] == "blanked" && s["redrawCount"].(float64) == 1 }),
	}

	judgeSeat := int(afterRedraw["judge"].(float64))
	pickCount := int(afterRedraw["black"].(map[string]any)["pick"].(float64))
	var judgeClient *client
	for i, cl := range clients {
		you := int(states[i]["you"].(float64))
		if you == judgeSeat {
			judgeClient = cl
			continue
		}
		hand := states[i]["hand"].([]any)
		var cardIDs []int
		for k := range pickCount {
			cardIDs = append(cardIDs, int(hand[k].(map[string]any)["id"].(float64)))
		}
		cl.send("blanked_submit", message{"lobbyID": id, "cards": cardIDs})
	}

	judging := judgeClient.state("judging", func(s message) bool {
		return s["kind"] == "blanked" && s["phase"] == "judge"
	})
	entries := judging["entries"].([]any)
	if len(entries) != 2 {
		t.Fatalf("entries = %d, want 2", len(entries))
	}
	for _, raw := range entries {
		if int(raw.(map[string]any)["seat"].(float64)) != -1 {
			t.Fatalf("judge saw non-anonymous entry: %+v", raw)
		}
	}

	judgeClient.send("blanked_judge", message{"lobbyID": id, "entry": 0})
	reveal := judgeClient.state("reveal", func(s message) bool {
		return s["kind"] == "blanked" && s["phase"] == "reveal"
	})
	winEntry := reveal["entries"].([]any)[0].(map[string]any)
	if winEntry["winner"] != true || int(winEntry["seat"].(float64)) < 0 {
		t.Fatalf("unexpected reveal entry: %+v", winEntry)
	}
}

func TestBlackoutBotCallsKeySaverAndMidMatchSpectator(t *testing.T) {
	fastMatches(t)
	oldPick, oldJudge, oldReveal, oldDelay := blanked.PickTime, blanked.JudgeTime, blanked.RevealTime, blanked.BotJudgeDelay
	blanked.PickTime = 8 * time.Second
	blanked.JudgeTime = 8 * time.Second
	blanked.RevealTime = 2 * time.Second
	blanked.BotJudgeDelay = 100 * time.Millisecond
	t.Cleanup(func() {
		blanked.PickTime, blanked.JudgeTime, blanked.RevealTime, blanked.BotJudgeDelay = oldPick, oldJudge, oldReveal, oldDelay
	})

	// Drain any leftover Gemini call notifications
	for len(geminiCalls) > 0 {
		<-geminiCalls
	}

	a, lateJoiner := newUser(t), newUser(t)
	a.setKey("key-blackout-ai")
	a.send("set_key_saver", message{"enabled": true})
	a.expect("key_saver")

	id := a.createLobby(4, "")
	a.send("select_game", message{"lobbyID": id, "game": blankedGame})
	a.addBot(id)
	a.addBot(id)
	a.ready(id, true)

	pickState := a.state("blackout pick with bots", func(s message) bool {
		return s["kind"] == "blanked" && s["phase"] == "pick"
	})

	// Call 1 must fire immediately for bots using a's key
	select {
	case key := <-geminiCalls:
		if key != "key-blackout-ai" {
			t.Fatalf("Call 1 used key %q, want key-blackout-ai", key)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("expected Gemini Call 1 for bot picks")
	}

	// Late joiner WITHOUT a key joins a free lobby seat mid-match -> must NOT break bot key!
	lateJoiner.join(id, "")

	// If human is not judge, submit card(s)
	you := int(pickState["you"].(float64))
	judge := int(pickState["judge"].(float64))
	if you != judge {
		hand := pickState["hand"].([]any)
		pickCount := int(pickState["black"].(map[string]any)["pick"].(float64))
		var ids []int
		for k := range pickCount {
			ids = append(ids, int(hand[k].(map[string]any)["id"].(float64)))
		}
		a.send("blanked_submit", message{"lobbyID": id, "cards": ids})
	}

	judging := a.state("judging with bots", func(s message) bool {
		return s["kind"] == "blanked" && s["phase"] == "judge"
	})
	if you == judge {
		a.send("blanked_judge", message{"lobbyID": id, "entry": 0})
	} else {
		// Bot is judge -> Call 2 must still fire with a's key despite lateJoiner having no key!
		select {
		case key := <-geminiCalls:
			if key != "key-blackout-ai" {
				t.Fatalf("Call 2 used key %q, want key-blackout-ai", key)
			}
		case <-time.After(3 * time.Second):
			t.Fatal("expected Gemini Call 2 for bot judge")
		}
	}
	_ = judging

	a.state("reveal with key saver", func(s message) bool {
		return s["kind"] == "blanked" && s["phase"] == "reveal"
	})

	// KeySaver is ON -> Call 3 (unprompted post-reveal chat) must NOT fire!
	select {
	case extra := <-geminiCalls:
		t.Fatalf("unexpected Gemini call %q while KeySaver is enabled", extra)
	case <-time.After(800 * time.Millisecond):
	}
}

func TestBlackoutEndsWhenPayingAdminLeavesLobby(t *testing.T) {
	fastMatches(t)

	admin, guest := newUser(t), newUser(t)
	admin.setKey("key-admin-leave")
	id := admin.createLobby(4, "")
	admin.send("select_game", message{"lobbyID": id, "game": blankedGame})
	admin.share(id, true)
	guest.join(id, "")
	admin.addBot(id)

	admin.ready(id, true)
	guest.ready(id, true)
	guest.state("blackout running", func(s message) bool {
		return s["kind"] == "blanked" && s["phase"] == "pick"
	})

	// Paying admin leaves the lobby completely; guest has no key -> game ends cleanly
	admin.send("leave_lobby", message{"lobbyID": id})
	admin.expect("lobby_left")
	ended := guest.expect("game_ended")
	if msg, _ := ended["message"].(string); msg == "" {
		t.Fatalf("expected clear game_ended message, got %+v", ended)
	}
}

func TestKeySaverChatRulesPerSender(t *testing.T) {
	for len(geminiCalls) > 0 {
		<-geminiCalls
	}
	admin, guest := newUser(t), newUser(t)
	admin.setKey("key-admin-chat")
	id := admin.createLobby(4, "")
	admin.addBot(id)
	admin.share(id, true)
	guest.join(id, "")

	// Admin schaltet Save API quota AN -> eigene Chat-Nachricht bekommt KEINE Bot-Antwort
	admin.send("set_key_saver", message{"enabled": true})
	admin.expect("key_saver")
	admin.send("send_lobby_chat_message", message{"lobbyID": id, "content": "nur fuer menschen"})
	select {
	case k := <-geminiCalls:
		t.Fatalf("bots replied to admin despite admin keySaver ON (key=%q)", k)
	case <-time.After(1500 * time.Millisecond):
	}

	// Gast hat Save API quota AUS -> bekommt trotz Admin-KeySaver eine Bot-Antwort (ueber Admin-Share)
	guest.expectPayer(id, "key-admin-chat")

	// Gast schaltet Save API quota AN -> bekommt jetzt ebenfalls KEINE Bot-Antwort mehr
	guest.send("set_key_saver", message{"enabled": true})
	guest.expect("key_saver")
	guest.send("send_lobby_chat_message", message{"lobbyID": id, "content": "jetzt auch nur fuer menschen"})
	select {
	case k := <-geminiCalls:
		t.Fatalf("bots replied to guest despite guest keySaver ON (key=%q)", k)
	case <-time.After(1500 * time.Millisecond):
	}
}
