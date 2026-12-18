package game

import (
	"fmt"
	"math/rand"
	"os"
	"strconv"
	"testing"
	"time"
)

// duel lässt Bots ganze Partien gegeneinander spielen, ohne Fenster und in
// Sekundenbruchteilen. Die Plätze wechseln, damit kein Startplatz das Ergebnis färbt.
// Liefert, wie oft jede Stufe gewonnen hat.
func duel(skills []int, games int, seed int64) map[int]int {
	wins := map[int]int{}
	for n := range games {
		order := append([]int(nil), skills...)
		for range n % len(order) {
			order = append(order[1:], order[0])
		}
		var seats []Seat
		for i, s := range order {
			seats = append(seats, Seat{ID: fmt.Sprint("b", i), Auto: true, Style: Style{Speed: 0.5, Temper: 0.5, Mistake: 0.3, Skill: s}})
		}
		g := New(DefaultConfig, seats, rand.New(rand.NewSource(seed+int64(n))), t0)
		for limit := t0.Add(40 * time.Minute); !g.Over() && g.now.Before(limit); {
			at, ok := g.NextEvent()
			if !ok {
				break
			}
			g.Advance(at)
		}
		if g.Over() {
			wins[order[g.winner]]++
		}
	}
	return wins
}

// Jede Stufe soll die darunter klar schlagen. DUEL_GAMES=400 go test -run SkillLadder -v
// zeigt genauere Zahlen.
func TestSkillLadder(t *testing.T) {
	games := 60
	if n, err := strconv.Atoi(os.Getenv("DUEL_GAMES")); err == nil {
		games = n
	}
	for _, pair := range [][2]int{{2, 1}, {3, 2}, {4, 3}, {5, 4}, {5, 1}} {
		wins := duel(pair[:], games, 7)
		share := float64(wins[pair[0]]) / float64(max(wins[pair[0]]+wins[pair[1]], 1))
		t.Logf("skill %d vs %d: %d:%d (%.0f%%)", pair[0], pair[1], wins[pair[0]], wins[pair[1]], 100*share)
		if share < 0.55 {
			t.Errorf("skill %d should beat skill %d, won only %.0f%%", pair[0], pair[1], 100*share)
		}
	}
	wins := duel([]int{1, 2, 3, 4}, games, 11)
	t.Logf("four players, 1/2/3/4: %d / %d / %d / %d", wins[1], wins[2], wins[3], wins[4])
}

func (g *Game) cardOf(seat, id int) *card {
	for _, c := range g.seats[seat].hand {
		if c.id == id {
			return c
		}
	}
	return nil
}

// trapOn: Bietet die Falle das Feld schon an?
func (g *Game) trapOn(seat int, c *card, field int) bool {
	for _, o := range g.options(seat, c) {
		if o.move.Field == field && o.score >= worthIt {
			return true
		}
	}
	return false
}

// Die Schwachen legen die Falle sofort hin, die Starken erst kurz vor der Ankunft.
func TestTrapTiming(t *testing.T) {
	for _, skill := range []int{1, 5} {
		g := newGame(2)
		g.seats[1].Style.Skill = skill
		place(g, 0, 0, 5)
		trap := g.cardOf(1, g.give(1, Trap))
		mustPlay(t, g, 0, Move{Card: g.give(0, "6"), Figure: 0})
		early := g.trapOn(1, trap, g.field(0, 11))
		g.after(2400 * time.Millisecond)
		late := g.trapOn(1, trap, g.field(0, 11))
		if want := skill == 1; early != want || !late {
			t.Errorf("skill %d: trap offered early %v, late %v", skill, early, late)
		}
	}
}

// Der Starke schützt erst kurz bevor der Angreifer ankommt, damit der Schild lange hält.
func TestShieldTiming(t *testing.T) {
	for _, skill := range []int{3, 5} {
		g := newGame(2)
		g.seats[1].Style.Skill = skill
		place(g, 0, 0, 5)
		place(g, 1, 0, g.posOf(1, g.field(0, 11)))
		mustPlay(t, g, 0, Move{Card: g.give(0, "6"), Figure: 0})
		early := g.shieldScore(1, 0, false)
		g.after(2300 * time.Millisecond)
		late := g.shieldScore(1, 0, false)
		if late < worthIt || (skill == 5) != (early == 0) {
			t.Errorf("skill %d: shield early %.0f, late %.0f", skill, early, late)
		}
	}
}

// Auf ein fremdes Startfeld, aus dem noch jemand rauskommt, stellt sich keiner gern.
func TestEnemyStartIsAvoided(t *testing.T) {
	for skill := 1; skill <= 5; skill++ {
		g := newGame(2)
		g.seats[0].Style.Skill = skill
		start := startField(1, 2)
		place(g, 0, 0, g.posOf(0, start)-6)
		onStart, before := g.walkScore(0, 0, 6), g.walkScore(0, 0, 5)
		if onStart >= before {
			t.Errorf("skill %d prefers the enemy start field: %.1f vs %.1f", skill, onStart, before)
		}
	}
}

// Alle laufen vor dem Nuke aus der Zone und nicht hinein.
func TestEveryoneFleesTheNuke(t *testing.T) {
	g := newGame(2)
	g.chaos.nukeAt = g.now.Add(6 * time.Second)
	for skill := 1; skill <= 5; skill++ {
		g.seats[0].Style.Skill = skill
		for half := range 4 {
			g.chaos.nukeHalf = half
			for from := 1; from < 30; from++ {
				in, out := inHalf(from, half), inHalf(from+6, half)
				if in == out {
					continue
				}
				place(g, 0, 0, from)
				if s := g.eventScore(0, 0, from+6); in != (s > 0) {
					t.Fatalf("skill %d, zone %d, %d to %d (inside %v): %.1f", skill, half, from, from+6, in, s)
				}
			}
		}
	}
}

// Stufe 4 und 5 stoppen eine Figur genau dort, wo sie sie gleich schlagen können.
func TestStopAndHit(t *testing.T) {
	g := newGame(2)
	g.seats[0].Style.Skill = 5
	place(g, 1, 0, g.posOf(1, 15))
	mustPlay(t, g, 1, Move{Card: g.give(1, "6"), Figure: 0})
	place(g, 0, 0, 12)
	if s := g.comboScore(0, 1, 0); s != 0 {
		t.Fatalf("combo without a 3 in hand: %.0f", s)
	}
	g.give(0, "3")
	if s := g.comboScore(0, 1, 0); s < 28 {
		t.Fatalf("combo with a 3 in hand: %.0f", s)
	}
}
