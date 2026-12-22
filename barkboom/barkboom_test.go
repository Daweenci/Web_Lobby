package barkboom

import (
	"math/rand"
	"slices"
	"testing"
	"time"
)

func testSeats(n int, auto bool) []Seat {
	seats := make([]Seat, n)
	for i := range n {
		seats[i] = Seat{ID: string(rune('a' + i)), Auto: auto, Skill: 3}
	}
	return seats
}

func TestSetup(t *testing.T) {
	now := time.Unix(1000, 0)
	for _, n := range []int{2, 3, 4} {
		g := New(testSeats(n, false), rand.New(rand.NewSource(int64(n))), now)
		for i, p := range g.players {
			if len(p.hand) != InitialHandCards+1 {
				t.Fatalf("n=%d seat %d: got %d cards, want %d", n, i, len(p.hand), InitialHandCards+1)
			}
			if _, ok := g.hasKind(i, Defuse); !ok {
				t.Fatalf("n=%d seat %d: missing starting Defuse", n, i)
			}
			for _, c := range p.hand {
				if c.Kind == Boom {
					t.Fatalf("n=%d seat %d: Boom Pup dealt in starting hand", n, i)
				}
			}
		}
		if got := g.bombsInDeck(); got != DefaultBombs {
			t.Fatalf("n=%d: got %d bombs in deck, want %d", n, got, DefaultBombs)
		}
	}
}

func TestConfigBombsShuffleAndSecretRandom(t *testing.T) {
	now := time.Unix(1500, 0)
	// Shuffle-Modus: nach Defuse wird direkt ins Deck gemischt (kein PhaseInsert)
	g := NewWithConfig(Config{Bombs: 1, InsertMode: InsertShuffle}, testSeats(4, false), rand.New(rand.NewSource(7)), now)
	if got := g.bombsInDeck(); got != 1 {
		t.Fatalf("expected 1 bomb, got %d", got)
	}
	g.turn = 0
	g.deck = []Card{{ID: 1, Kind: Boom}, {ID: 2, Kind: Pug}, {ID: 3, Kind: Corgi}}
	g.players[0].hand = []Card{{ID: 10, Kind: Defuse}}
	if err := g.Draw(0, now); err != nil {
		t.Fatal(err)
	}
	if g.phase != PhaseTurn || g.turn != 1 || g.bombsInDeck() != 1 || len(g.deck) != 3 {
		t.Fatalf("shuffle defuse failed: phase=%s turn=%d bombs=%d deck=%d", g.phase, g.turn, g.bombsInDeck(), len(g.deck))
	}

	// Secret Random (-1) im Choose-Modus
	g2 := NewWithConfig(Config{Bombs: 4, InsertMode: InsertChoose}, testSeats(2, false), rand.New(rand.NewSource(8)), now)
	if got := g2.bombsInDeck(); got != 4 {
		t.Fatalf("expected 4 bombs, got %d", got)
	}
	g2.turn = 0
	g2.deck = []Card{{ID: 1, Kind: Boom}, {ID: 2, Kind: Pug}}
	g2.players[0].hand = []Card{{ID: 10, Kind: Defuse}}
	if err := g2.Draw(0, now); err != nil {
		t.Fatal(err)
	}
	if err := g2.InsertBoom(0, -1, now.Add(time.Second)); err != nil {
		t.Fatalf("secret random insert failed: %v", err)
	}
	if g2.phase != PhaseTurn || g2.bombsInDeck() != 1 || len(g2.deck) != 2 {
		t.Fatalf("after secret random: phase=%s bombs=%d deck=%d", g2.phase, g2.bombsInDeck(), len(g2.deck))
	}

	// 4 Bots mit nur 1 Bombe müssen trotzdem sauber bis zu 1 Sieger durchlaufen
	g3 := NewWithConfig(Config{Bombs: 1, InsertMode: InsertChoose}, testSeats(4, true), rand.New(rand.NewSource(9)), now)
	cur := now
	for steps := 0; !g3.Over() && steps < 2000; steps++ {
		next, ok := g3.NextEvent()
		if !ok {
			t.Fatalf("1-bomb 4p game stalled in phase %s", g3.phase)
		}
		cur = next
		g3.Advance(cur)
	}
	if !g3.Over() || g3.winner < 0 {
		t.Fatalf("1-bomb 4p game did not finish cleanly: phase=%s winner=%d", g3.phase, g3.winner)
	}
}

func TestAttackStackingAndSkip(t *testing.T) {
	now := time.Unix(2000, 0)
	g := New(testSeats(3, false), rand.New(rand.NewSource(1)), now)
	g.turn = 0
	g.turnsLeft = 1
	g.players[0].hand = []Card{{ID: 100, Kind: Attack}}
	g.players[1].hand = []Card{{ID: 101, Kind: Attack}}
	g.players[2].hand = []Card{{ID: 102, Kind: Skip}, {ID: 103, Kind: Pug}}

	// Seat 0 spielt Attack -> Seat 1 bekommt 2 Züge
	if err := g.Play(0, []int{100}, -1, "", now); err != nil {
		t.Fatalf("play attack: %v", err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	if g.turn != 1 || g.turnsLeft != 2 {
		t.Fatalf("after attack: turn=%d turnsLeft=%d, want 1 / 2", g.turn, g.turnsLeft)
	}

	// Seat 1 stapelt Attack -> Seat 2 bekommt 4 Züge!
	now = now.Add(NopeWindow + 2*time.Second)
	if err := g.Play(1, []int{101}, -1, "", now); err != nil {
		t.Fatalf("stack attack: %v", err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	if g.turn != 2 || g.turnsLeft != 4 {
		t.Fatalf("after stacked attack: turn=%d turnsLeft=%d, want 2 / 4", g.turn, g.turnsLeft)
	}

	// Seat 2 spielt Skip -> noch 3 Züge übrig
	now = now.Add(NopeWindow + 2*time.Second)
	if err := g.Play(2, []int{102}, -1, "", now); err != nil {
		t.Fatalf("skip: %v", err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	if g.turn != 2 || g.turnsLeft != 3 {
		t.Fatalf("after skip: turn=%d turnsLeft=%d, want 2 / 3", g.turn, g.turnsLeft)
	}
}

func TestNopeAndCounterNope(t *testing.T) {
	now := time.Unix(3000, 0)
	g := New(testSeats(2, false), rand.New(rand.NewSource(2)), now)
	g.turn = 0
	g.players[0].hand = []Card{{ID: 200, Kind: Attack}, {ID: 201, Kind: Nope}}
	g.players[1].hand = []Card{{ID: 202, Kind: Nope}}

	// Seat 0 spielt Attack
	if err := g.Play(0, []int{200}, -1, "", now); err != nil {
		t.Fatal(err)
	}
	// Seat 0 darf sich nicht selbst Nopen
	if err := g.PlayNope(0, now.Add(100*time.Millisecond)); err != ErrCannotNopeOwn {
		t.Fatalf("expected ErrCannotNopeOwn, got %v", err)
	}
	// Seat 1 noped!
	if err := g.PlayNope(1, now.Add(200*time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	// Seat 0 counter-noped ("Yup!")
	if err := g.PlayNope(0, now.Add(400*time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	// Auflösen -> 2 Nopes = gerade => Attack geht durch!
	g.Advance(now.Add(NopeWindow + 2*time.Second))
	if g.turn != 1 || g.turnsLeft != 2 {
		t.Fatalf("after Yup: turn=%d turnsLeft=%d, want 1 / 2", g.turn, g.turnsLeft)
	}
}

func TestNopeCancelsAction(t *testing.T) {
	now := time.Unix(3500, 0)
	g := New(testSeats(2, false), rand.New(rand.NewSource(3)), now)
	g.turn = 0
	g.players[0].hand = []Card{{ID: 210, Kind: Skip}}
	g.players[1].hand = []Card{{ID: 211, Kind: Nope}}

	if err := g.Play(0, []int{210}, -1, "", now); err != nil {
		t.Fatal(err)
	}
	if err := g.PlayNope(1, now.Add(200*time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	g.Advance(now.Add(NopeWindow + 2*time.Second))
	// Skip wurde gecancelt -> immer noch Seat 0 dran!
	if g.phase != PhaseTurn || g.turn != 0 {
		t.Fatalf("after Nope: phase=%s turn=%d, want turn / 0", g.phase, g.turn)
	}
}

func TestFutureFavorAndCombos(t *testing.T) {
	now := time.Unix(4000, 0)
	g := New(testSeats(2, false), rand.New(rand.NewSource(4)), now)
	g.turn = 0
	g.deck = []Card{{ID: 1, Kind: Boom}, {ID: 2, Kind: Skip}, {ID: 3, Kind: Pug}, {ID: 4, Kind: Corgi}}
	g.players[0].hand = []Card{
		{ID: 300, Kind: Future},
		{ID: 301, Kind: Favor},
		{ID: 302, Kind: Pug}, {ID: 303, Kind: Pug}, {ID: 304, Kind: Pug},
	}
	g.players[1].hand = []Card{{ID: 400, Kind: Defuse}, {ID: 401, Kind: Shiba}}

	// Sniff Ahead -> nur Seat 0 sieht die obersten 3 Karten
	if err := g.Play(0, []int{300}, -1, "", now); err != nil {
		t.Fatal(err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	v0 := g.View(0)
	v1 := g.View(1)
	if len(v0.Peek) != 3 || v0.Peek[0].Kind != Boom {
		t.Fatalf("seat 0 peek wrong: %+v", v0.Peek)
	}
	if len(v1.Peek) != 0 {
		t.Fatalf("seat 1 must not see peek: %+v", v1.Peek)
	}

	// Favor -> Seat 1 gibt Shiba (401)
	now = now.Add(5 * time.Second)
	if err := g.Play(0, []int{301}, 1, "", now); err != nil {
		t.Fatal(err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	if g.phase != PhaseFavor || g.favorFrom != 1 {
		t.Fatalf("expected favor phase from seat 1, got %s / %d", g.phase, g.favorFrom)
	}
	if err := g.GiveFavor(1, 401, now.Add(5*time.Second)); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.hasKind(0, Shiba); !ok {
		t.Fatal("seat 0 should have received Shiba from favor")
	}

	// Drilling -> fordert Defuse von Seat 1!
	now = now.Add(10 * time.Second)
	if err := g.Play(0, []int{302, 303, 304}, 1, Defuse, now); err != nil {
		t.Fatal(err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	if _, ok := g.hasKind(0, Defuse); !ok {
		t.Fatal("seat 0 should have demanded Defuse via triple")
	}
	if len(g.players[1].hand) != 0 {
		t.Fatalf("seat 1 should have 0 cards left, got %d", len(g.players[1].hand))
	}
}

func TestDefuseReinsertAndExplosionWin(t *testing.T) {
	now := time.Unix(5000, 0)
	g := New(testSeats(2, false), rand.New(rand.NewSource(5)), now)
	g.turn = 0
	g.deck = []Card{{ID: 10, Kind: Boom}, {ID: 11, Kind: Pug}}
	g.players[0].hand = []Card{{ID: 500, Kind: Defuse}}
	g.players[1].hand = []Card{{ID: 501, Kind: Corgi}} // kein Defuse!

	// Seat 0 zieht Boom -> Defuse -> Insert-Phase
	if err := g.Draw(0, now); err != nil {
		t.Fatal(err)
	}
	if g.phase != PhaseInsert || g.insertSeat != 0 {
		t.Fatalf("expected insert phase, got %s", g.phase)
	}
	// Seat 0 legt den Boom Pup direkt oben drauf (Index 0)!
	if err := g.InsertBoom(0, 0, now.Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	if g.turn != 1 || g.deck[0].Kind != Boom {
		t.Fatalf("expected seat 1 turn with Boom on top, got turn=%d top=%v", g.turn, g.deck[0])
	}

	// Seat 1 zieht Boom ohne Defuse -> explodiert -> Seat 0 gewinnt!
	if err := g.Draw(1, now.Add(2*time.Second)); err != nil {
		t.Fatal(err)
	}
	if g.phase != PhaseBoom || g.players[1].alive {
		t.Fatalf("expected boom phase and seat 1 dead")
	}
	g.Advance(now.Add(2*time.Second + BoomPause + time.Millisecond))
	if !g.Over() || g.winner != 0 {
		t.Fatalf("expected game over with winner 0, got phase=%s winner=%d", g.phase, g.winner)
	}
}

func TestBoomStaysInDeckAfterKill(t *testing.T) {
	now := time.Unix(5500, 0)
	g := NewWithConfig(Config{Bombs: 3, InsertMode: InsertChoose}, testSeats(3, false), rand.New(rand.NewSource(17)), now)
	g.turn = 0
	g.deck = []Card{
		{ID: 1, Kind: Boom},
		{ID: 2, Kind: Boom},
		{ID: 3, Kind: Boom},
		{ID: 4, Kind: Pug},
	}
	g.players[0].hand = []Card{{ID: 10, Kind: Corgi}} // kein Defuse

	if err := g.Draw(0, now); err != nil {
		t.Fatal(err)
	}
	if g.phase != PhaseBoom || g.players[0].alive {
		t.Fatalf("expected seat 0 boom, got phase=%s alive=%v", g.phase, g.players[0].alive)
	}
	// Nach der Boom-Pause sind noch 2 Spieler am Leben -> alle 3 Bomben bleiben im Deck!
	g.Advance(now.Add(BoomPause + time.Millisecond))
	if g.phase != PhaseTurn {
		t.Fatalf("expected turn phase after boom pause, got %s", g.phase)
	}
	if got := g.bombsInDeck(); got != 3 {
		t.Fatalf("expected all 3 bombs to remain in deck after kill, got %d", got)
	}
	for _, c := range g.discard {
		if c.Kind == Boom {
			t.Fatalf("boom card should not be discarded permanently")
		}
	}
}

func TestFiveDistinctSalvageFromDiscard(t *testing.T) {
	now := time.Unix(5800, 0)
	g := New(testSeats(2, false), rand.New(rand.NewSource(21)), now)
	g.turn = 0
	g.discard = []Card{{ID: 90, Kind: Defuse}, {ID: 91, Kind: Skip}}
	g.players[0].hand = []Card{
		{ID: 1, Kind: Pug},
		{ID: 2, Kind: Corgi},
		{ID: 3, Kind: Shiba},
		{ID: 4, Kind: Dachshund},
		{ID: 5, Kind: Poodle},
		{ID: 6, Kind: Pug},
	}
	g.players[1].hand = []Card{{ID: 20, Kind: Nope}}

	// Doppelte Art wird abgelehnt
	if err := g.Play(0, []int{1, 2, 3, 4, 6}, -1, Defuse, now); err != ErrNeedFiveDistinct {
		t.Fatalf("expected ErrNeedFiveDistinct, got %v", err)
	}
	// Nicht in der Ablage liegende Karte wird abgelehnt
	if err := g.Play(0, []int{1, 2, 3, 4, 5}, -1, Attack, now); err != ErrDiscardMissing {
		t.Fatalf("expected ErrDiscardMissing, got %v", err)
	}
	// 5 verschiedene Bildkarten -> Defuse aus der Ablage holen!
	if err := g.Play(0, []int{1, 2, 3, 4, 5}, -1, Defuse, now); err != nil {
		t.Fatalf("five-distinct play failed: %v", err)
	}
	g.Advance(now.Add(NopeWindow + time.Second))
	if _, ok := g.hasKind(0, Defuse); !ok {
		t.Fatal("seat 0 should have salvaged Defuse from discard pile")
	}
	if slices.ContainsFunc(g.discard, func(c Card) bool { return c.ID == 90 }) {
		t.Fatal("salvaged Defuse should have been removed from discard pile")
	}
}

func TestBotSimulationAndSkillGap(t *testing.T) {
	runMatchup := func(low, high, games int) (int, int) {
		wins := map[int]int{}
		for i := range games {
			seats := []Seat{
				{ID: "low", Auto: true, Skill: low},
				{ID: "high", Auto: true, Skill: high},
			}
			now := time.Unix(10000+int64(i)*1000, 0)
			g := New(seats, rand.New(rand.NewSource(int64(100+low*1000+high*100+i))), now)
			steps := 0
			for !g.Over() && steps < 2500 {
				next, ok := g.NextEvent()
				if !ok {
					t.Fatalf("matchup %d vs %d game %d stalled in phase %s", low, high, i, g.phase)
				}
				now = next
				g.Advance(now)
				steps++
			}
			if !g.Over() {
				t.Fatalf("matchup %d vs %d game %d did not finish within 2500 steps", low, high, i)
			}
			wins[g.winner]++
		}
		return wins[0], wins[1]
	}

	s1, s5 := runMatchup(1, 5, 120)
	t.Logf("Skill 1 vs Skill 5: %d - %d (of 120)", s1, s5)
	if s5 <= s1+25 {
		t.Fatalf("expected Skill 5 to clearly dominate Skill 1: s5=%d s1=%d", s5, s1)
	}

	s3, s5b := runMatchup(3, 5, 120)
	t.Logf("Skill 3 vs Skill 5: %d - %d (of 120)", s3, s5b)
	if s5b <= s3 {
		t.Fatalf("expected Skill 5 to outperform Skill 3: s5=%d s3=%d", s5b, s3)
	}

	s1b, s3b := runMatchup(1, 3, 120)
	t.Logf("Skill 1 vs Skill 3: %d - %d (of 120)", s1b, s3b)
	if s3b <= s1b {
		t.Fatalf("expected Skill 3 to outperform Skill 1: s3=%d s1=%d", s3b, s1b)
	}
}

func TestNopeModesAndTurnBonus(t *testing.T) {
	now := time.Unix(6000, 0)
	g := New(testSeats(3, false), rand.New(rand.NewSource(11)), now)
	// Initial feed darf niemals nil sein (sonst JSON null im Client)
	if v := g.View(0); v.Feed == nil {
		t.Fatal("initial View.Feed must not be nil")
	}

	g.turn = 0
	g.until = now.Add(8 * time.Second)
	g.players[0].hand = []Card{{ID: 1, Kind: Shuffle}, {ID: 2, Kind: Attack}, {ID: 3, Kind: Nope}}
	g.players[1].hand = []Card{{ID: 4, Kind: Nope}, {ID: 5, Kind: Pug}}
	g.players[2].hand = []Card{{ID: 6, Kind: Nope}}

	// Default ist NopeAuto: Seat 1 & 2 sind von Shuffle NICHT betroffen -> CanNope=false
	if err := g.Play(0, []int{1}, -1, "", now); err != nil {
		t.Fatal(err)
	}
	if g.View(1).CanNope || g.View(2).CanNope {
		t.Fatal("AUTO mode must not prompt on irrelevant Shuffle")
	}

	// Nach Auflösung des Shuffle muss Seat 0 einen Zeitbonus (+10s auf die verbliebenen 8s = 18s) bekommen!
	now = now.Add(ActionShowTime + 100*time.Millisecond)
	g.Advance(now)
	rem := g.until.Sub(now)
	if rem < 17*time.Second || rem > 19*time.Second {
		t.Fatalf("expected ~18s remaining after card bonus, got %v", rem)
	}

	// Seat 2 auf ON, Seat 1 auf OFF
	g.SetNopeMode(1, NopeOff, now)
	g.SetNopeMode(2, NopeOn, now)

	// Seat 0 spielt Attack (trifft Seat 1) -> Seat 1 ist OFF (kein Prompt!), Seat 2 ist ON (Prompt!)
	if err := g.Play(0, []int{2}, -1, "", now); err != nil {
		t.Fatal(err)
	}
	if g.View(1).CanNope {
		t.Fatal("OFF mode must never prompt")
	}
	if !g.View(2).CanNope {
		t.Fatal("ON mode must prompt on any nopeable action")
	}
	// Seat 2 noped -> Seat 0 (AUTO) wurde gerade genoped -> Seat 0 MUSS Counter-Nope-Prompt bekommen!
	if err := g.PlayNope(2, now.Add(200*time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	if !g.View(0).CanNope {
		t.Fatal("AUTO mode must prompt original actor when their card is Noped")
	}
}
