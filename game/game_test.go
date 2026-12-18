package game

import (
	"errors"
	"fmt"
	"math/rand"
	"slices"
	"testing"
	"time"
)

var t0 = time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)

// newGame startet ein Spiel ohne Countdown und ohne Computer. Hände und Brett sind
// leer, der Test stellt sich auf, was er braucht.
// give holt eine Karte auf die Hand, auch eine, die gerade nicht im Stapel ist.
func newGame(seats int) *Game {
	cfg := DefaultConfig
	cfg.Countdown = 0
	var s []Seat
	for i := range seats {
		s = append(s, Seat{ID: fmt.Sprint("p", i)})
	}
	g := New(cfg, s, rand.New(rand.NewSource(1)), t0)
	for _, seat := range g.seats {
		seat.draw = append(seat.draw, seat.hand...)
		seat.hand = nil
		seat.figures[0].pos = Home
	}
	return g
}

func (g *Game) give(seat int, kind Kind) int {
	s := g.seats[seat]
	i := slices.IndexFunc(s.draw, func(c *card) bool { return c.kind == kind })
	c := &card{id: 1000 + len(s.hand), kind: kind, owner: seat}
	if i >= 0 {
		c = s.draw[i]
		s.draw = slices.Delete(s.draw, i, i+1)
	}
	s.hand = append(s.hand, c)
	return c.id
}

// after lässt echte Zeit vergehen, auch wenn das Spiel gerade steht
func (g *Game) after(d time.Duration) { g.Advance(g.wall.Add(d)) }

func mustPlay(t *testing.T, g *Game, seat int, m Move) {
	t.Helper()
	if err := g.Play(seat, m, g.now); err != nil {
		t.Fatalf("seat %d, move %+v: %v", seat, m, err)
	}
}

func wantErr(t *testing.T, err, want error) {
	t.Helper()
	if !errors.Is(err, want) {
		t.Fatalf("got %v, want %v", err, want)
	}
}

func wantPos(t *testing.T, g *Game, seat, fig, pos int) {
	t.Helper()
	if got := g.seats[seat].figures[fig].pos; got != pos {
		t.Fatalf("seat %d figure %d is on %d, want %d", seat, fig, got, pos)
	}
}

func hasEvent(g *Game, kind EventType) bool {
	return slices.ContainsFunc(g.events, func(e Event) bool { return e.Type == kind })
}

func TestDeck(t *testing.T) {
	g := New(DefaultConfig, []Seat{{ID: "a"}, {ID: "b"}}, rand.New(rand.NewSource(1)), t0)
	for _, s := range g.seats {
		if len(s.hand) != 6 || len(s.draw) != 17 {
			t.Fatalf("hand %d, draw %d", len(s.hand), len(s.draw))
		}
	}
	wantErr(t, g.Play(0, Move{Card: g.seats[0].hand[0].id}, t0), ErrNotRunning)
}

func TestOneFigureStartsOutside(t *testing.T) {
	g := New(DefaultConfig, []Seat{{ID: "a"}, {ID: "b"}, {ID: "c"}}, rand.New(rand.NewSource(1)), t0)
	for i := range g.seats {
		wantPos(t, g, i, 0, 0)
		for f := 1; f < Figures; f++ {
			wantPos(t, g, i, f, Home)
		}
	}
}

func TestOnlyASixLeavesHome(t *testing.T) {
	g := newGame(4)
	wantErr(t, g.Play(0, Move{Card: g.give(0, "5")}, g.now), ErrNotPossible)
	g.seats[2].figures[0].pos = 20 // steht auf dem Startfeld und fliegt raus
	mustPlay(t, g, 0, Move{Card: g.give(0, "6")})
	g.after(g.cfg.Step - time.Millisecond)
	if g.seats[0].figures[0].walk == nil {
		t.Fatal("arrived too early")
	}
	g.after(time.Millisecond)
	wantPos(t, g, 0, 0, 0) // nur bis aufs Startfeld
	wantPos(t, g, 2, 0, Home)

	six := g.give(0, "6")
	wantErr(t, g.Play(0, Move{Card: six, Figure: 1}, g.now), ErrNotPossible) // Startfeld besetzt
	mustPlay(t, g, 0, Move{Card: six})                                       // laufen geht auch mit der 6
	g.after(6 * g.cfg.Step)
	wantPos(t, g, 0, 0, 6)
}

func TestOneFigureAtATime(t *testing.T) {
	g := newGame(2)
	g.seats[0].figures[0].pos, g.seats[0].figures[1].pos = 0, 5
	g.seats[1].figures[0].pos = 0
	mustPlay(t, g, 0, Move{Card: g.give(0, "4")})
	wantErr(t, g.Play(0, Move{Card: g.give(0, "3"), Figure: 1}, g.now), ErrWalking)
	mustPlay(t, g, 1, Move{Card: g.give(1, "3")}) // die anderen dürfen
}

func TestCaptureOnlyWhereItLands(t *testing.T) {
	g := newGame(4) // Platz 1 startet auf Feld 10
	g.seats[0].figures[0].pos = 8
	g.seats[1].figures[0].pos = 0 // Feld 10, wird überlaufen
	g.seats[1].figures[1].pos = 2 // Feld 12
	mustPlay(t, g, 0, Move{Card: g.give(0, "4")})
	g.after(4 * g.cfg.Step)
	wantPos(t, g, 0, 0, 12)
	wantPos(t, g, 1, 0, 0)
	wantPos(t, g, 1, 1, Home)
	if g.seats[0].captures != 1 {
		t.Error("capture was not counted")
	}
}

func TestOwnFigureBlocksTheMove(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 3
	g.seats[0].figures[1].pos = 5
	wantErr(t, g.Play(0, Move{Card: g.give(0, "2")}, g.now), ErrNotPossible)
	if len(g.seats[0].hand) != 1 {
		t.Error("card is gone")
	}
}

func TestGoalNeedsTheExactNumber(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = lap - 1
	wantErr(t, g.Play(0, Move{Card: g.give(0, "5")}, g.now), ErrNotPossible)
	mustPlay(t, g, 0, Move{Card: g.give(0, "4")})
	g.after(2 * time.Second)
	wantPos(t, g, 0, 0, lap+3)
	if g.Over() {
		t.Error("one figure is not enough")
	}
}

func TestFourInTheGoalWin(t *testing.T) {
	g := newGame(3)
	for f := range 3 {
		g.seats[2].figures[f].pos = lap + 1 + f
	}
	g.seats[2].figures[3].pos = lap - 1
	mustPlay(t, g, 2, Move{Card: g.give(2, "1"), Figure: 3})
	g.after(time.Second)
	if !g.Over() || g.View(0).Ranking[0] != 2 {
		t.Fatalf("winner %d, ranking %v", g.winner, g.View(0).Ranking)
	}
	if _, more := g.NextEvent(); more {
		t.Error("a finished game still has something to do")
	}
	wantErr(t, g.Play(0, Move{Card: g.give(0, "1")}, g.now), ErrNotRunning)
}

func TestStopCatchesWhoeverStandsThere(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 8
	g.seats[1].figures[0].pos = 0 // Feld 10
	mustPlay(t, g, 0, Move{Card: g.give(0, "6")})
	stop := g.give(2, Stop)
	g.after(2 * g.cfg.Step)
	mustPlay(t, g, 2, Move{Card: stop, Seat: 0})
	wantPos(t, g, 0, 0, 10)
	wantPos(t, g, 1, 0, Home)
	wantErr(t, g.Play(1, Move{Card: g.give(1, Stop), Seat: 0}, g.now), ErrStopped)
}

func TestStopHoldsAStandingFigure(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 8
	mustPlay(t, g, 1, Move{Card: g.give(1, Stop), Seat: 0})
	wantErr(t, g.Play(0, Move{Card: g.give(0, "3")}, g.now), ErrNotPossible)
	// Ein Schild geht, aber der Stopp bleibt
	mustPlay(t, g, 0, Move{Card: g.give(0, Shield)})
	wantErr(t, g.Play(0, Move{Card: g.give(0, "3")}, g.now), ErrNotPossible)
	g.after(g.cfg.Stopped)
	if !hasEvent(g, EventUnstopped) {
		t.Error("nobody heard that the stop ended")
	}
	mustPlay(t, g, 0, Move{Card: g.give(0, "3")})
}

func TestNoStopForFiguresOffTheTrack(t *testing.T) {
	g := newGame(4)
	wantErr(t, g.Play(1, Move{Card: g.give(1, Stop), Seat: 0, Figure: 1}, g.now), ErrNoFigure)
	g.seats[0].figures[0].pos = lap + 1
	wantErr(t, g.Play(1, Move{Card: g.give(1, Stop), Seat: 0}, g.now), ErrNoFigure)
}

func TestOwnFigurePushesBackAndStillCaptures(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 8
	g.seats[0].figures[1].pos = 10
	g.seats[1].figures[0].pos = lap - 1 // Feld 9
	mustPlay(t, g, 0, Move{Card: g.give(0, "4")})
	g.after(2 * g.cfg.Step)
	mustPlay(t, g, 2, Move{Card: g.give(2, Stop), Seat: 0})
	wantPos(t, g, 0, 0, 9)
	wantPos(t, g, 1, 0, Home)
}

func TestStopRightAfterLeavingHome(t *testing.T) {
	g := newGame(2)
	mustPlay(t, g, 0, Move{Card: g.give(0, "6")})
	mustPlay(t, g, 1, Move{Card: g.give(1, Stop), Seat: 0})
	wantPos(t, g, 0, 0, 0)
}

// Ein Gegner mit Schild auf dem Startfeld hält es zu, bis das Schild abläuft.
func TestShieldBlocksTheStart(t *testing.T) {
	g := newGame(4)
	g.seats[2].figures[0].pos = 20 // Startfeld von Platz 0
	g.seats[2].figures[0].shieldUntil = g.now.Add(time.Second)
	six := g.give(0, "6")
	wantErr(t, g.Play(0, Move{Card: six}, g.now), ErrNotPossible)
	g.after(time.Second)
	mustPlay(t, g, 0, Move{Card: six})
	g.after(g.cfg.Step)
	wantPos(t, g, 0, 0, 0)
	wantPos(t, g, 2, 0, Home)
}

func TestShieldThrowsTheAttackerBack(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 8
	g.seats[0].figures[1].pos = 11 // steht genau davor, also noch eins weiter zurück
	g.seats[1].figures[0].pos = 2  // Feld 12
	g.seats[2].figures[0].pos = 30 // Feld 10, ohne Schild, wird trotzdem nicht geschlagen
	mustPlay(t, g, 1, Move{Card: g.give(1, Shield)})
	mustPlay(t, g, 0, Move{Card: g.give(0, "4")})
	g.after(2 * time.Second)
	wantPos(t, g, 1, 0, 2)
	wantPos(t, g, 2, 0, 30)
	wantPos(t, g, 0, 0, 9)
	if !hasEvent(g, EventBlocked) {
		t.Error("nobody hears the shield")
	}
	g.after(g.cfg.Shield)
	if g.shielded(&g.seats[1].figures[0]) {
		t.Error("shield never ends")
	}
}

func TestShieldBreaksTheTrap(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 10
	g.give(0, "1")
	mustPlay(t, g, 1, Move{Card: g.give(1, Trap), Field: 12})
	mustPlay(t, g, 0, Move{Card: g.give(0, "2")})
	mustPlay(t, g, 0, Move{Card: g.give(0, Shield)})
	g.after(time.Second)
	wantPos(t, g, 0, 0, 12)
	if len(g.traps) != 0 || !hasEvent(g, EventTrapBroken) {
		t.Error("the trap should break on the shield")
	}
}

func TestTrap(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 10
	g.seats[2].figures[0].pos = 27 // Feld 7
	mustPlay(t, g, 1, Move{Card: g.give(1, Trap), Field: 12})
	for you := -1; you < 4; you++ {
		if v := g.View(you); !slices.Equal(v.Traps, []TrapView{{Field: 12, Owner: 1}}) {
			t.Errorf("seat %d sees %v", you, v.Traps)
		}
	}
	wantErr(t, g.Play(2, Move{Card: g.give(2, Trap), Field: 12}, g.now), ErrNotPossible) // liegt schon eine
	mustPlay(t, g, 0, Move{Card: g.give(0, "2")})
	g.after(time.Second)
	wantPos(t, g, 2, 0, 27) // wer geschleudert wird, schlägt niemanden
	wantPos(t, g, 0, 0, 6)
	if len(g.traps) != 0 {
		t.Error("trap works only once")
	}
}

func TestNoTrapOnAStartField(t *testing.T) {
	g := newGame(4)
	for i := range 4 {
		wantErr(t, g.Play(1, Move{Card: g.give(1, Trap), Field: startField(i, 4)}, g.now), ErrNotPossible)
	}
}

func TestStopOnATrapLaunchesTheFigure(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 10
	mustPlay(t, g, 1, Move{Card: g.give(1, Trap), Field: 13})
	mustPlay(t, g, 0, Move{Card: g.give(0, "6")})
	g.after(2*g.cfg.Step + g.cfg.Step/2) // gerade unterwegs nach Feld 13
	mustPlay(t, g, 2, Move{Card: g.give(2, Stop), Seat: 0, Figure: 0})
	g.after(time.Second)
	wantPos(t, g, 0, 0, 13-g.cfg.TrapBack)
	if len(g.traps) != 0 {
		t.Error("the trap should be used up")
	}
}

func TestShieldEndWakesTheGame(t *testing.T) {
	g := newGame(2)
	g.seats[0].figures[0].pos = 10
	mustPlay(t, g, 0, Move{Card: g.give(0, Shield), Figure: 0})
	until := g.seats[0].figures[0].shieldUntil
	g.after(g.cfg.Shield - time.Millisecond)
	if at, ok := g.NextEvent(); !ok || at.After(until) {
		t.Errorf("next event %v %v, shield ends %v", at, ok, until)
	}
	g.after(time.Millisecond)
	if g.View(0).Seats[0].Figures[0].ShieldUntil != 0 {
		t.Error("the shield should be gone")
	}
	if e := g.events[len(g.events)-1]; e.Type != EventUnshielded || e.Victim != 0 || e.Figure != 0 {
		t.Errorf("last event %+v", e)
	}
}

func TestTrapInFrontOfAWalkingFigure(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 10
	mustPlay(t, g, 0, Move{Card: g.give(0, "6")})
	g.after(5 * g.cfg.Step)
	mustPlay(t, g, 1, Move{Card: g.give(1, Trap), Field: 16})
	g.after(g.cfg.Step)
	wantPos(t, g, 0, 0, 11)
}

func TestOwnTrapCatchesTheOwner(t *testing.T) {
	g := newGame(4)
	g.seats[0].figures[0].pos = 1
	mustPlay(t, g, 0, Move{Card: g.give(0, Trap), Field: 3})
	g.Advance(g.now.Add(g.cfg.Refill))
	mustPlay(t, g, 0, Move{Card: g.give(0, "2")})
	g.after(time.Second)
	wantPos(t, g, 0, 0, 0) // nicht hinter das Startfeld
}

func TestLock(t *testing.T) {
	g := newGame(2)
	g.seats[1].figures[0].pos = 0
	hit := g.give(1, "3")
	mustPlay(t, g, 0, Move{Card: g.give(0, Lock), Seat: 1})
	wantErr(t, g.Play(1, Move{Card: hit}, g.now), ErrLocked)
	if g.View(1).Hand[0].LockedUntil == 0 || g.View(0).Seats[1].Locked == 0 {
		t.Error("lock is not visible")
	}
	g.after(g.cfg.Lock)
	mustPlay(t, g, 1, Move{Card: hit})
}

func TestThief(t *testing.T) {
	g := newGame(2)
	g.seats[0].figures[0].pos = 0
	stolen := g.give(1, "3")
	mustPlay(t, g, 0, Move{Card: g.give(0, Thief), Seat: 1})
	if len(g.seats[1].hand) != 0 || g.seats[1].refillAt.IsZero() {
		t.Error("losing the last card should bring a new hand")
	}
	if h := g.View(0).Hand; len(h) != 1 || h[0].From != 1 {
		t.Fatalf("hand %+v", h)
	}
	mustPlay(t, g, 0, Move{Card: stolen})
	if d := g.seats[1].discard; len(d) != 1 || d[0].id != stolen {
		t.Error("the card belongs back into its owner's deck")
	}
	wantErr(t, g.Play(0, Move{Card: g.give(0, Lock), Seat: 1}, g.now), ErrNoTarget)
}

func TestJoker(t *testing.T) {
	g := newGame(2)
	joker := g.give(0, Joker)
	wantErr(t, g.Play(0, Move{Card: joker, Value: 7}, g.now), ErrNotPossible)
	mustPlay(t, g, 0, Move{Card: joker, Value: 6})
	g.after(time.Second)
	wantPos(t, g, 0, 0, 0) // zählt wie eine 6, also aus dem Haus
}

func TestEchoRepeatsTheOwnLastCard(t *testing.T) {
	g := newGame(2)
	g.seats[0].figures[0].pos = 0
	echo := g.give(0, Echo)
	wantErr(t, g.Play(0, Move{Card: echo}, g.now), ErrNoEcho)
	mustPlay(t, g, 1, Move{Card: g.give(1, Trap), Field: 30}) // fremde Karten zählen nicht
	wantErr(t, g.Play(0, Move{Card: echo}, g.now), ErrNoEcho)
	mustPlay(t, g, 0, Move{Card: g.give(0, "3")})
	g.after(2 * time.Second)
	mustPlay(t, g, 0, Move{Card: echo})
	if e := g.events[len(g.events)-1]; e.Card != Echo || e.As != "3" || e.Value != 3 {
		t.Errorf("event %+v", e)
	}
	g.after(2 * time.Second)
	wantPos(t, g, 0, 0, 6)
	mustPlay(t, g, 0, Move{Card: g.give(0, Echo)}) // Echo auf Echo ist wieder die 3
	g.after(2 * time.Second)
	wantPos(t, g, 0, 0, 9)
}

func TestRefill(t *testing.T) {
	g := newGame(2)
	g.seats[0].figures[0].pos = 0
	mustPlay(t, g, 0, Move{Card: g.give(0, "1")})
	g.after(g.cfg.Refill - time.Millisecond)
	if len(g.seats[0].hand) != 0 {
		t.Fatal("too early")
	}
	wantErr(t, g.NewHand(0, g.now), ErrRefilling)
	g.after(time.Millisecond)
	if len(g.seats[0].hand) != 6 {
		t.Fatal("no new cards")
	}
	if err := g.NewHand(0, g.now); err != nil {
		t.Fatal(err)
	}
	if len(g.seats[0].hand) != 0 {
		t.Fatal("old hand is still there")
	}
	g.after(g.cfg.Refill)
	if len(g.seats[0].hand) != 6 {
		t.Fatal("no new cards")
	}
}

func TestStrangeMovesAreRefused(t *testing.T) {
	g := newGame(2)
	trap, number := g.give(0, Trap), g.give(0, "2")
	for _, m := range []Move{
		{Card: number, Figure: 4}, {Card: number, Figure: -1}, {Card: number, Seat: 9},
		{Card: trap, Field: -1}, {Card: trap, Field: lap}, {Card: 99999}, {},
	} {
		if g.Play(0, m, g.now) == nil {
			t.Errorf("%+v was accepted", m)
		}
	}
}

// Ganze Spiele nur mit dem Computer. Nebenbei zeigt -v, wie lange sie dauern.
func TestBotsFinishTheGame(t *testing.T) {
	for seats := MinSeats; seats <= MaxSeats; seats++ {
		var lengths []time.Duration
		captures, played := 0, 0
		for seed := range int64(20) {
			var s []Seat
			for i := range seats {
				s = append(s, Seat{ID: fmt.Sprint(i), Auto: true, Style: Style{Speed: 0.5, Temper: 0.5, Mistake: 0.3}})
			}
			g := New(DefaultConfig, s, rand.New(rand.NewSource(seed)), t0)
			for !g.Over() {
				at, ok := g.NextEvent()
				if !ok || at.Sub(t0) > 2*time.Hour {
					t.Fatalf("%d seats, seed %d: stuck after %v", seats, seed, at.Sub(t0))
				}
				g.Advance(at)
				checkGame(t, g)
				g.TakeEvents()
			}
			for _, s := range g.seats {
				captures += s.captures
				played += s.played
			}
			lengths = append(lengths, g.now.Sub(t0))
		}
		slices.Sort(lengths)
		t.Logf("%d seats: median %v, %v to %v, %d captures and %d cards per game", seats,
			lengths[10].Round(time.Second), lengths[0].Round(time.Second), lengths[19].Round(time.Second), captures/20, played/20)
	}
}

// checkGame prüft, was immer gelten muss: keine Karte geht verloren, kein Feld ist doppelt besetzt.
func checkGame(t *testing.T, g *Game) {
	t.Helper()
	cards := map[int]bool{}
	fields := map[[2]int]bool{}
	for i, s := range g.seats {
		for _, pile := range [][]*card{s.hand, s.draw, s.discard} {
			for _, c := range pile {
				cards[c.id] = true
			}
		}
		for _, f := range s.figures {
			if f.walk != nil || f.pos == Home || f.held {
				continue
			}
			key := [2]int{-1, g.field(i, f.pos)}
			if f.pos >= lap {
				key = [2]int{i, f.pos}
			}
			if fields[key] {
				t.Fatalf("two figures on %v", key)
			}
			fields[key] = true
		}
	}
	if len(cards) != 23*len(g.seats) {
		t.Fatalf("%d cards", len(cards))
	}
}
