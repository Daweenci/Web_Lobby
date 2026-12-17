package main

import (
	"math/rand"
	"testing"
	"time"
)

func TestGrudgeGrowsWithTiltAndFades(t *testing.T) {
	now := time.Now()
	calm := newBotMood(BotPersonality{TiltLevel: 1})
	hot := newBotMood(BotPersonality{TiltLevel: 5})
	calm.hurt(2, grudgeCaptured, now)
	hot.hurt(2, grudgeCaptured, now)
	if c, h := calm.against(2, now).value, hot.against(2, now).value; c >= h {
		t.Fatalf("Hitzkopf grollt %.2f, der Ruhige %.2f", h, c)
	}
	for range 5 {
		hot.hurt(2, grudgeCaptured, now)
	}
	if v := hot.against(2, now).value; v != 1 {
		t.Fatalf("Groll %.2f statt höchstens 1", v)
	}
	if v := hot.against(1, now).value; v != 0 {
		t.Fatalf("gegen einen anderen Platz grollt er schon %.2f", v)
	}
	// In der Schonfrist bleibt er, danach klingt er ab
	if v := hot.against(2, now.Add(grudgeGrace)).value; v != 1 {
		t.Fatalf("nach der Schonfrist noch %.2f", v)
	}
	if v := hot.against(2, now.Add(grudgeGrace+10*time.Second)).value; v > 0.81 || v < 0.79 {
		t.Fatalf("10 Sekunden danach %.2f statt 0.8", v)
	}
}

func TestRevengeNeedsAGrudge(t *testing.T) {
	r := rand.New(rand.NewSource(1))
	now := time.Now()
	count := func(b *botMood, m moment) map[string]int {
		seen := map[string]int{}
		for range 2000 {
			seen[b.react(r, m, 1, false, now)]++
			b.grudge[1] = &grudge{value: b.grudge[1].value, since: now}
		}
		return seen
	}
	b := newBotMood(BotPersonality{TiltLevel: 5, EnergyLevel: 3, HumorLevel: 3})
	if seen := count(b, momentCapture); seen["revenge"] != 0 {
		t.Fatalf("ohne Groll %d mal Revenge!", seen["revenge"])
	}
	if seen := count(b, momentStart); seen["hi"] == 0 || len(seen) > 2 {
		t.Fatalf("zum Start kam %v", seen)
	}

	b.hurt(1, 1, now)
	got := ""
	for got != "revenge" {
		got = b.react(r, momentCapture, 1, false, now)
	}
	if v := b.grudge[1].value; v > grudgeKept+0.001 {
		t.Fatalf("nach Revenge! noch %.2f Groll", v)
	}
}

func TestQuietBotsSaySomethingLessOften(t *testing.T) {
	r := rand.New(rand.NewSource(2))
	now := time.Now()
	said := func(b *botMood, late bool) int {
		n := 0
		for range 4000 {
			if b.react(r, momentCapture, -1, late, now) != "" {
				n++
			}
		}
		return n
	}
	quiet := newBotMood(BotPersonality{EnergyLevel: 1, HumorLevel: 1})
	loud := newBotMood(BotPersonality{EnergyLevel: 5, HumorLevel: 5})
	q, l := said(quiet, false), said(loud, false)
	if q >= l {
		t.Fatalf("der Ruhige sagt %d mal etwas, der Laute %d mal", q, l)
	}
	if late := said(loud, true); late*2 > l {
		t.Fatalf("als Zweiter %d mal, als Erster %d mal", late, l)
	}
}
