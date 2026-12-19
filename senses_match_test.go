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
