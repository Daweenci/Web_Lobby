package main

import (
	"math/rand"
	"strings"
	"testing"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// Anna (Platz 0) gegen die Bots Wizard (1) und Panda (2).
func recordedMatch() (*match, *ludoRecorder) {
	now := time.Now()
	m := &match{players: []MatchPlayerDTO{
		{PlayerDTO: PlayerDTO{ID: "anna", Name: "Anna"}},
		{PlayerDTO: PlayerDTO{ID: "wizard", Name: "Wizard"}, IsBot: true},
		{PlayerDTO: PlayerDTO{ID: "panda", Name: "Panda"}, IsBot: true},
	}}
	seats := []game.Seat{{ID: "anna"}, {ID: "wizard", Auto: true}, {ID: "panda", Auto: true}}
	m.game = game.New(game.DefaultConfig, seats, rand.New(rand.NewSource(1)), now)
	m.rules = m.game
	m.started = now
	m.moods = map[int]*botMood{1: newBotMood(BotPersonality{TiltLevel: 5}), 2: newBotMood(BotPersonality{TiltLevel: 1})}
	rec := newLudoRecorder(m).(*ludoRecorder)
	m.recorder = rec
	return m, rec
}

func TestARoundIsRememberedInShort(t *testing.T) {
	m, rec := recordedMatch()
	now := time.Now()
	hit := func(by, victim, from int) game.Event {
		return game.Event{Type: game.EventCaptured, Seat: by, Victim: victim, From: from}
	}
	rec.observe([]game.Event{hit(0, 1, 3)}, now)
	rec.observe([]game.Event{hit(1, 0, 4)}, now.Add(5*time.Second))
	rec.observe([]game.Event{hit(0, 1, 37)}, now.Add(time.Minute)) // kurz vor dem Ziel
	rec.observe([]game.Event{hit(0, 1, 10), hit(0, 2, 12)}, now.Add(2*time.Minute))
	m.moods[1].hurt(0, grudgeCaptured, now) // so sauer wird Wizard sonst in botEmotes
	m.moods[1].hurt(0, grudgeCaptured, now)
	rec.observe([]game.Event{{Type: game.EventTrapped, Seat: 0, Victim: 2}, {Type: game.EventTrapped, Seat: 0, Victim: 2}, {Type: game.EventTrapped, Seat: 1, Victim: 2}}, now)

	facts := strings.Join(rec.facts(false), "\n")
	for _, want := range []string{
		"Nobody won: the game was stopped",
		"Anna knocked out figures of Wizard 3 times.",
		"Anna knocked out the most figures overall: 4.",
		"Panda fell on traps 3 times.",
		"Panda had a rough streak: sent back 4 times within half a minute.",
		"Wizard got really furious at Anna.",
		"just 3 fields before its goal",
		"Anna knocked out 2 figures at once (of Wizard and Panda).",
	} {
		if !strings.Contains(facts, want) {
			t.Errorf("missing %q in:\n%s", want, facts)
		}
	}
}

func TestOnlyBotsThatPlayedRemember(t *testing.T) {
	m, _ := recordedMatch()
	wizard := &Bot{ID: "wizard", Name: "Wizard"}
	newcomer := &Bot{ID: "new", Name: "Newcomer"}
	lobby := &Lobby{Game: "card-ludo", Bots: []*Bot{wizard}}
	lobby.remember(m, m.started, time.Now())
	lobby.remember(m, m.started, time.Now())
	if len(lobby.Memories) != 2 || lobby.Memories[1].Number != 2 {
		t.Fatalf("memories %+v", lobby.Memories)
	}

	lobby.Bots = []*Bot{wizard, newcomer}
	got := lobby.describeMemories(time.Now())
	if !strings.Contains(got, "Game 2, Card Ludo") || !strings.Contains(got, "Remembered by Wizard.") || strings.Contains(got, "Newcomer") {
		t.Errorf("with Wizard:\n%s", got)
	}
	lobby.Bots = []*Bot{newcomer}
	if got := lobby.describeMemories(time.Now()); got != "" {
		t.Errorf("the newcomer remembers:\n%s", got)
	}

	for range maxMemories {
		lobby.remember(m, m.started, time.Now())
	}
	if len(lobby.Memories) != maxMemories || lobby.Memories[0].Number != 3 {
		t.Errorf("%d memories, the oldest is game %d", len(lobby.Memories), lobby.Memories[0].Number)
	}
}

// Ein ganzes Spiel unter Computern, damit es einen Sieger gibt.
func TestAFinishedRoundHasAResult(t *testing.T) {
	m, rec := recordedMatch()
	now := m.started
	for seat := range m.players {
		m.game.SetAuto(seat, true)
	}
	for i := 0; !m.game.Over() && i < 100_000; i++ {
		now = now.Add(200 * time.Millisecond)
		m.game.Advance(now)
		rec.observe(m.game.TakeEvents(), now)
	}
	if !m.game.Over() {
		t.Fatal("nobody won")
	}
	facts := rec.facts(true)
	if !strings.HasPrefix(facts[0], "Result: 1. ") || !strings.Contains(facts[0], "with 4 in the goal") || !strings.Contains(facts[0], "(bot)") {
		t.Errorf("result %q", facts[0])
	}
	t.Log(strings.Join(facts, "\n"))
}
