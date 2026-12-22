package main

import (
	"testing"
	"time"

	"github.com/Daweenci/Web_Lobby/senses"
)

// Sense Check läuft über dieselbe Lobby wie Card Ludo
func TestSenseCheckRound(t *testing.T) {
	fastMatches(t)
	old := []time.Duration{senses.ReadyTime, senses.ShowTime, senses.GuessTime, senses.RevealTime}
	senses.ReadyTime, senses.ShowTime, senses.GuessTime, senses.RevealTime = 50*time.Millisecond, 50*time.Millisecond, 3*time.Second, 50*time.Millisecond
	t.Cleanup(func() {
		senses.ReadyTime, senses.ShowTime, senses.GuessTime, senses.RevealTime = old[0], old[1], old[2], old[3]
	})

	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	a.send("select_game", message{"lobbyID": id, "game": senseCheck})
	b.join(id, "")
	a.ready(id, true)
	b.ready(id, true)

	phase := func(p string) func(message) bool {
		return func(s message) bool { return s["kind"] == "senses" && s["phase"] == p }
	}
	shown := a.state("the color", phase("show"))
	target := shown["target"].(map[string]any)
	a.state("guessing", phase("guess"))
	b.state("guessing", phase("guess"))

	a.send("senses_guess", message{"lobbyID": id, "answer": target, "lock": true})
	b.state("a locked in", func(s message) bool {
		for _, seat := range s["seats"].([]any) {
			if seat.(map[string]any)["locked"] == true {
				return true
			}
		}
		return false
	})
	b.send("senses_guess", message{"lobbyID": id, "answer": message{"h": 0, "s": 0, "v": 0}, "lock": true})
	reveal := a.state("the reveal", phase("reveal"))
	you := int(reveal["you"].(float64))
	if p := seatOf(reveal, float64(you))["points"].([]any)[0].(float64); p != 100 {
		t.Fatalf("exact color gave %v points", p)
	}
	b.send("senses_guess", message{"lobbyID": id, "answer": target, "lock": true})
	b.expect("game_rejected")
}

func TestSenseCheckConfig(t *testing.T) {
	fastMatches(t)
	old := []time.Duration{senses.ReadyTime, senses.ShowTime, senses.GuessTime, senses.RevealTime}
	senses.ReadyTime, senses.ShowTime, senses.GuessTime, senses.RevealTime = 50*time.Millisecond, 50*time.Millisecond, 3*time.Second, 50*time.Millisecond
	t.Cleanup(func() {
		senses.ReadyTime, senses.ShowTime, senses.GuessTime, senses.RevealTime = old[0], old[1], old[2], old[3]
	})

	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	a.send("select_game", message{"lobbyID": id, "game": senseCheck})
	b.join(id, "")

	// Nicht-Admin darf nicht ändern
	b.send("set_senses_config", message{"lobbyID": id, "config": message{"categories": []string{"time"}, "perCategory": 3}})
	b.expect("error")

	// Ungültige Eingaben werden abgelehnt
	a.send("set_senses_config", message{"lobbyID": id, "config": message{"categories": []string{}, "perCategory": 2}})
	a.expect("error")
	a.send("set_senses_config", message{"lobbyID": id, "config": message{"categories": []string{"time"}, "perCategory": 6}})
	a.expect("error")

	// Admin wählt Time + Shape (verdreht gesendet), 3x -> Server sortiert fest zu [shape, time], 6 Runden
	a.send("set_senses_config", message{"lobbyID": id, "config": message{"categories": []string{"time", "shape"}, "perCategory": 3}})
	updated := a.expect("lobby_updated")["lobby"].(map[string]any)["sensesConfig"].(map[string]any)
	cats := updated["categories"].([]any)
	if len(cats) != 2 || cats[0] != "shape" || cats[1] != "time" || int(updated["perCategory"].(float64)) != 3 {
		t.Fatalf("lobby sensesConfig wrong: %+v", updated)
	}

	a.ready(id, true)
	b.ready(id, true)
	ready := a.state("first round", func(s message) bool { return s["kind"] == "senses" && s["phase"] == "ready" })
	if ready["category"] != "shape" || int(ready["rounds"].(float64)) != 6 || int(ready["perCategory"].(float64)) != 3 {
		t.Fatalf("match did not use sensesConfig: %+v", ready)
	}
}
