package blanked

import (
	"math/rand"
	"strings"
	"testing"
	"time"
)

var t0 = time.Date(2026, 12, 21, 15, 0, 0, 0, time.UTC)

func TestDeckIntegrity(t *testing.T) {
	if len(defaultBlackDeck) < 80 {
		t.Fatalf("expected >= 80 black cards, got %d", len(defaultBlackDeck))
	}
	if len(defaultWhiteDeck) < 300 {
		t.Fatalf("expected >= 300 white cards, got %d", len(defaultWhiteDeck))
	}
	pick1, pick2 := 0, 0
	for _, b := range defaultBlackDeck {
		blanks := strings.Count(b.Text, "___")
		if blanks != b.Pick || (b.Pick != 1 && b.Pick != 2) {
			t.Fatalf("black card %d %q: pick=%d but blanks=%d", b.ID, b.Text, b.Pick, blanks)
		}
		if b.Pick == 1 {
			pick1++
		} else {
			pick2++
		}
	}
	if pick1 == 0 || pick2 == 0 {
		t.Fatalf("expected both pick-1 and pick-2 cards, got pick1=%d pick2=%d", pick1, pick2)
	}
}

func TestPickTwoAndAnonymousJudgeFlow(t *testing.T) {
	seats := []Seat{{ID: "a"}, {ID: "b"}, {ID: "c", Auto: true}}
	g := New(seats, rand.New(rand.NewSource(42)), t0)

	// Force a Pick-2 black card and human judge (seat 0)
	g.judge = 0
	g.needBotPicks = true
	g.black = BlackCard{ID: 999, Text: "Step 1: ___. Step 2: ___.", Pick: 2}
	g.seats[0].submitted, g.seats[1].submitted, g.seats[2].submitted = false, false, false

	// Judge cannot submit
	if err := g.Submit(0, []int{g.seats[0].hand[0].ID, g.seats[0].hand[1].ID}, t0); err != ErrIsJudge {
		t.Fatalf("expected ErrIsJudge, got %v", err)
	}
	// Wrong card count rejected
	if err := g.Submit(1, []int{g.seats[1].hand[0].ID}, t0); err != ErrInvalidCards {
		t.Fatalf("expected ErrInvalidCards, got %v", err)
	}
	// Duplicate card rejected
	if err := g.Submit(1, []int{g.seats[1].hand[0].ID, g.seats[1].hand[0].ID}, t0); err != ErrInvalidCards {
		t.Fatalf("expected ErrInvalidCards for duplicate, got %v", err)
	}

	// Valid Pick-2 in specific order [3, 1]
	c1, c2 := g.seats[1].hand[3], g.seats[1].hand[1]
	if err := g.Submit(1, []int{c1.ID, c2.ID}, t0.Add(time.Second)); err != nil {
		t.Fatalf("submit failed: %v", err)
	}
	if len(g.seats[1].hand) != HandSize-2 {
		t.Fatalf("hand size = %d, want %d", len(g.seats[1].hand), HandSize-2)
	}

	// Bot picks via Call 1
	task := g.TakeBotPickTask()
	if task == nil || len(task.Bots) == 0 {
		t.Fatal("expected bot pick task")
	}
	g.ApplyBotPicks(g.round, g.pickGen, map[int][]int{2: {4, 0}}, t0.Add(2*time.Second))
	g.Advance(t0.Add(5 * time.Second))

	if g.phase != PhaseJudge {
		t.Fatalf("phase = %s, want judge", g.phase)
	}
	// Entries MUST be anonymous in View during judge phase
	v := g.View(0)
	if len(v.Entries) != 2 {
		t.Fatalf("entries = %d, want 2", len(v.Entries))
	}
	for _, e := range v.Entries {
		if e.Seat != -1 {
			t.Fatalf("entry leaked owner seat %d during judge phase", e.Seat)
		}
		if len(e.Cards) != 2 {
			t.Fatalf("entry cards = %d, want 2", len(e.Cards))
		}
	}

	// Non-judge cannot pick winner
	if err := g.PickWinner(1, 0, t0.Add(6*time.Second)); err != ErrNotJudge {
		t.Fatalf("expected ErrNotJudge, got %v", err)
	}
	// Human judge picks entry 0
	if err := g.PickWinner(0, 0, t0.Add(6*time.Second)); err != nil {
		t.Fatalf("PickWinner failed: %v", err)
	}
	if g.phase != PhaseReveal {
		t.Fatalf("phase = %s, want reveal", g.phase)
	}
	rv := g.View(0)
	if !rv.Entries[0].Winner || rv.Entries[0].Seat < 0 {
		t.Fatalf("expected revealed winner in view: %+v", rv.Entries[0])
	}
	if info := g.TakeRevealInfo(); info == nil || info.WinnerSeat != rv.Entries[0].Seat {
		t.Fatalf("unexpected reveal info: %+v", info)
	}
	// Advance past Reveal -> next round refills hands back to 5
	g.Advance(t0.Add(6*time.Second + RevealTime))
	if g.phase != PhasePick || g.round != 1 {
		t.Fatalf("phase=%s round=%d, want pick round 1", g.phase, g.round)
	}
	for i, s := range g.seats {
		if len(s.hand) != HandSize {
			t.Fatalf("seat %d hand = %d, want %d", i, len(s.hand), HandSize)
		}
	}
}

func TestRedrawVoteWaitsForAllHumansThenBotsVoteAndLimitsOncePerRound(t *testing.T) {
	seats := []Seat{{ID: "h1"}, {ID: "h2"}, {ID: "b1", Auto: true}, {ID: "b2", Auto: true}}
	g := New(seats, rand.New(rand.NewSource(7)), t0)
	oldGen := g.pickGen
	oldHand0 := append([]WhiteCard(nil), g.seats[0].hand...)

	// Only 1 human votes yes -> bots must NOT vote yes yet
	if err := g.VoteRedraw(0, true, t0.Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	g.Advance(t0.Add(10 * time.Second))
	if g.seats[2].redrawVote || g.seats[3].redrawVote || g.redrawUsed {
		t.Fatal("bots voted yes before all humans agreed")
	}

	// Second human votes yes -> bots schedule votes, then human 1 cancels before bots finish
	if err := g.VoteRedraw(1, true, t0.Add(11*time.Second)); err != nil {
		t.Fatal(err)
	}
	if err := g.VoteRedraw(0, false, t0.Add(11*time.Second+100*time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	g.Advance(t0.Add(20 * time.Second))
	if g.redrawUsed || g.seats[2].redrawVote || g.seats[3].redrawVote {
		t.Fatal("bots did not cancel redraw votes after human withdrew")
	}

	// Now both humans vote yes -> bots follow -> everyone gets 5 fresh cards
	_ = g.VoteRedraw(0, true, t0.Add(21*time.Second))
	g.Advance(t0.Add(25 * time.Second))
	if !g.redrawUsed || g.redrawCount != 1 {
		t.Fatalf("expected redraw executed, used=%v count=%d", g.redrawUsed, g.redrawCount)
	}
	if g.pickGen <= oldGen {
		t.Fatal("expected pickGen to increment after redraw")
	}
	same := 0
	for i, c := range g.seats[0].hand {
		if c.ID == oldHand0[i].ID {
			same++
		}
	}
	if len(g.seats[0].hand) != HandSize || same == HandSize {
		t.Fatalf("hand was not replaced: %+v", g.seats[0].hand)
	}

	// Second redraw in the same round is rejected
	if err := g.VoteRedraw(0, true, t0.Add(26*time.Second)); err != ErrRedrawUsed {
		t.Fatalf("expected ErrRedrawUsed, got %v", err)
	}
}

func TestBotJudgeWaitsReadingDelayAndAppliesChoice(t *testing.T) {
	seats := []Seat{{ID: "h1"}, {ID: "h2"}, {ID: "bot", Auto: true}}
	g := New(seats, rand.New(rand.NewSource(99)), t0)
	g.judge = 2
	g.black = BlackCard{ID: 1, Text: "Test ___.", Pick: 1}

	_ = g.Submit(0, []int{g.seats[0].hand[0].ID}, t0.Add(time.Second))
	_ = g.Submit(1, []int{g.seats[1].hand[0].ID}, t0.Add(2*time.Second))
	if g.phase != PhaseJudge {
		t.Fatalf("phase = %s, want judge", g.phase)
	}
	jt := g.TakeBotJudgeTask()
	if jt == nil || jt.JudgeSeat != 2 || len(jt.Entries) != 2 {
		t.Fatalf("unexpected judge task: %+v", jt)
	}

	// Gemini replies fast (0.5s later), game waits until BotJudgeDelay so players can read
	g.ApplyBotJudge(g.round, 1, t0.Add(2500*time.Millisecond))
	if g.phase != PhaseJudge {
		t.Fatal("revealed too early before reading delay")
	}
	g.Advance(t0.Add(2*time.Second + BotJudgeDelay))
	if g.phase != PhaseReveal || g.roundWinner != 1 {
		t.Fatalf("phase=%s winner=%d, want reveal winner 1", g.phase, g.roundWinner)
	}
}

func TestReturningPlayerClearsBotVoteAndTimers(t *testing.T) {
	seats := []Seat{{ID: "h1"}, {ID: "h2"}, {ID: "b1", Auto: true}}
	g := New(seats, rand.New(rand.NewSource(11)), t0)
	g.judge = 0

	// h2 goes away, h1 votes redraw -> bot votes for h2 -> h2 returns before b1 finishes
	g.SetAuto(1, true)
	_ = g.VoteRedraw(0, true, t0.Add(time.Second))
	g.seats[1].redrawVote = true // simulate computer already voted for away h2
	g.SetAuto(1, false)          // h2 returns!
	if g.seats[1].redrawVote || !g.seats[1].botVoteAt.IsZero() {
		t.Fatal("returning player inherited bot redraw vote")
	}
	if !g.seats[1].submitAt.IsZero() {
		t.Fatal("returning player kept stale bot submit timer")
	}
	// Advance time: must NOT redraw without h2's real consent
	g.Advance(t0.Add(10 * time.Second))
	if g.redrawUsed {
		t.Fatal("redraw executed without returning player's consent")
	}

	// Returning judge also clears stale bot judge decision/timer
	g.enterJudge()
	g.SetAuto(0, true)
	g.ApplyBotJudge(g.round, 0, t0.Add(11*time.Second))
	g.SetAuto(0, false)
	if g.botJudgeChoice != -1 || !g.botJudgeAt.IsZero() {
		t.Fatal("returning judge kept stale bot judge choice/timer")
	}
}
