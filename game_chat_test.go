package main

import (
	"strings"
	"testing"
	"time"
)

// Ein Bot, der gerade von Anna geschlagen wurde, in einem Spiel mit Anna.
func angryBot(tilt int) (*Lobby, *match, *Bot) {
	bot := &Bot{ID: "bot", Name: "Wizard", Personality: BotPersonality{TiltLevel: tilt, EnergyLevel: 3}}
	m := &match{
		players: []MatchPlayerDTO{{PlayerDTO: PlayerDTO{ID: "anna", Name: "Anna"}}, {PlayerDTO: PlayerDTO{ID: "bot", Name: "Wizard"}, IsBot: true}},
		moods:   map[int]*botMood{1: newBotMood(bot.Personality)},
		log:     []logEntry{{time.Now(), "Anna landed on a figure of Wizard"}},
	}
	lobby := &Lobby{AdminID: "anna", Bots: []*Bot{bot}, match: m}
	lobby.directing = true // kein Regisseur, der Gemini fragt
	return lobby, m, bot
}

func TestOnlyBotsThatTiltLoseIt(t *testing.T) {
	now := time.Now()
	for _, c := range []struct {
		tilt int
		min  int
		max  int
	}{{1, 0, 0}, {5, 30, 100}} {
		bursts := 0
		for range 100 {
			lobby, m, _ := angryBot(c.tilt)
			m.moods[1].hurt(0, grudgeCaptured, now)
			lobby.maybeOutburst(m, 1, 0, now)
			if lobby.outburst != nil {
				bursts++
				if lobby.outburst.payerID != "anna" || !strings.Contains(lobby.outburst.what, "landed on") {
					t.Fatalf("outburst %+v", lobby.outburst)
				}
				// Gleich danach noch einmal geht nicht
				lobby.outburst = nil
				lobby.maybeOutburst(m, 1, 0, now.Add(time.Second))
				if lobby.outburst != nil {
					t.Fatal("two outbursts in a second")
				}
			}
		}
		if bursts < c.min || bursts > c.max {
			t.Errorf("tilt %d: %d outbursts in 100, want %d to %d", c.tilt, bursts, c.min, c.max)
		}
	}
}

func TestTheBotsKnowHowTheyFeel(t *testing.T) {
	now := time.Now()
	_, m, _ := angryBot(5)
	b := m.moods[1]
	if got := m.feeling(b, now); !strings.HasPrefix(got, "calm") {
		t.Errorf("before: %q", got)
	}
	b.hurt(0, grudgeCaptured, now)
	b.hurt(0, grudgeCaptured, now)
	if got := m.feeling(b, now); got != "really angry at Anna and wants revenge, tilts easily" {
		t.Errorf("after two hits: %q", got)
	}

	round := botRound{turns: []botTurn{{bot: &Bot{Name: "Other"}, talkative: true}, {bot: &Bot{Name: "Wizard"}}}, extras: 2}
	wizard := round.turns[1].bot
	round.burstOut(outburst{bot: wizard, what: "Anna hit him"}, true)
	if round.turns[0].talkative || !round.turns[1].talkative || round.extras != 1 || !strings.Contains(round.describe(), "Wizard is annoyed about what just happened (Anna hit him)") {
		t.Errorf("round %+v:\n%s", round, round.describe())
	}
	for _, rule := range []string{"personality stays exactly the same", "kill themselves"} {
		if !strings.Contains(gameChatInstructions, rule) {
			t.Errorf("instructions miss %q", rule)
		}
	}
}
