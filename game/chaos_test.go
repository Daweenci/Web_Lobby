package game

import (
	"slices"
	"testing"
	"time"
)

// startChaos lässt ein Event sofort beginnen, ohne Stapel und Pause.
func (g *Game) startChaos(kind Kind) {
	g.chaos.arrived = true
	g.chaos.arriveAt = g.now.Add(-time.Minute)
	g.beginChaos(kind)
}

func place(g *Game, seat, fig, pos int) { g.seats[seat].figures[fig].pos = pos }

func countEvents(g *Game, kind EventType) int {
	n := 0
	for _, e := range g.events {
		if e.Type == kind {
			n++
		}
	}
	return n
}

func TestChaosArrivesAndDrawsEveryEventOnce(t *testing.T) {
	g := newGame(2)
	for f := range 3 {
		place(g, 0, f, lap+f)
	}
	place(g, 0, 3, lap-1)
	if g.chaos.arrived {
		t.Fatal("arrived too early")
	}
	g.seats[0].figures[3].walk = &walk{to: lap + 3, start: g.now}
	g.after(4 * g.cfg.Step)
	// Ein Ziel mehr: jetzt hat Platz 0 vier, das Spiel ist aus. Also mit drei probieren.
	g = newGame(2)
	place(g, 0, 0, lap)
	place(g, 0, 1, lap+1)
	place(g, 0, 2, lap-1)
	g.seats[0].figures[2].walk = &walk{to: lap + 2, start: g.now}
	g.after(3 * g.cfg.Step)
	if !g.chaos.arrived || !hasEvent(g, EventChaosArrive) {
		t.Fatal("the stack did not arrive with 3 figures home")
	}
	var drawn []Kind
	for len(drawn) < len(chaosEvents) {
		g.events = nil
		g.after(time.Second)
		for _, e := range g.events {
			if e.Type == EventChaosDraw {
				if slices.Contains(drawn, e.Card) {
					t.Fatalf("%s drawn twice before the pile was empty", e.Card)
				}
				drawn = append(drawn, e.Card)
			}
		}
		if g.now.Sub(t0) > 30*time.Minute {
			t.Fatalf("only %v drawn", drawn)
		}
	}
}

func TestNukeSparesShields(t *testing.T) {
	g := newGame(4)
	g.startChaos(Nuke)
	half := g.chaos.nukeHalf
	var in []int
	for f := range lap {
		if inHalf(f, half) && !g.isStart(f) {
			in = append(in, f)
		}
	}
	place(g, 1, 0, g.posOf(1, in[0]))
	place(g, 2, 0, g.posOf(2, in[1]))
	g.seats[2].figures[0].shieldUntil = g.now.Add(time.Minute)
	g.after(nukeTime + time.Second)
	wantPos(t, g, 1, 0, Home)
	if g.seats[2].figures[0].pos == Home {
		t.Fatal("the shield did not hold")
	}
	if !hasEvent(g, EventBlown) {
		t.Fatal("no blown event")
	}
}

func TestTrainRide(t *testing.T) {
	g := newGame(2)
	g.startChaos(Train)
	station := g.chaos.train.stations[0]
	pos := g.posOf(0, station)
	if pos+rideFields+1 >= lap {
		pos -= lap / 2 // Platz 0 käme sonst am Ziel vorbei: dann Platz 1 testen
	}
	seat := 0
	if g.posOf(0, station)+rideFields+1 >= lap {
		seat = 1
	}
	pos = g.posOf(seat, station)
	place(g, seat, 0, pos-2)
	id := g.give(seat, "2")
	mustPlay(t, g, seat, Move{Card: id})
	g.after(2 * g.cfg.Step)
	if !g.seats[seat].figures[0].held || !hasEvent(g, EventBoarded) {
		t.Fatal("did not board")
	}
	g.after(trainWait + trainRide)
	if g.seats[seat].figures[0].held {
		t.Fatal("still in the train")
	}
	wantPos(t, g, seat, 0, pos+rideFields+1)
}

// Wer schon auf der nächsten Station wartet, steigt ein, sobald der Zug dort hält.
// Wer dabei am eigenen Ziel vorbeiführe, bleibt stehen.
func TestTrainPicksUpWaiting(t *testing.T) {
	g := newGame(2)
	g.startChaos(Train)
	station := g.chaos.train.stations[1]
	rides, stays := 0, 1
	if g.posOf(0, station)+rideFields+1 >= lap {
		rides, stays = 1, 0
	}
	place(g, rides, 0, g.posOf(rides, station))
	g.after(trainWait + trainRide)
	if !g.seats[rides].figures[0].held || !hasEvent(g, EventBoarded) {
		t.Fatal("waiting figure did not board")
	}

	g = newGame(2)
	g.startChaos(Train)
	station = g.chaos.train.stations[1]
	if g.posOf(stays, station)+rideFields+1 < lap {
		return // für diese Station fährt keiner am Ziel vorbei
	}
	place(g, stays, 0, g.posOf(stays, station))
	g.after(trainWait + trainRide)
	if g.seats[stays].figures[0].held {
		t.Fatal("boarded past its goal")
	}
}

func TestTrapRainLeavesNeutralTraps(t *testing.T) {
	g := newGame(2)
	g.startChaos(TrapRain)
	g.after(rainEvery*rainCount + time.Second)
	if len(g.traps) != rainCount*rainBatch {
		t.Fatalf("%d traps", len(g.traps))
	}
	for _, tr := range g.traps {
		if tr.owner != neutral {
			t.Fatalf("trap owned by %d", tr.owner)
		}
	}
	if g.chaos.active != "" {
		t.Fatal("still raining")
	}
}

func TestTornadoShuffles(t *testing.T) {
	g := newGame(4)
	place(g, 0, 0, 3)
	place(g, 1, 0, 5)
	place(g, 2, 0, 7)
	place(g, 3, 0, 9)
	g.seats[3].figures[0].shieldUntil = g.now.Add(time.Minute)
	g.traps = []trap{{owner: 1, field: 22}}
	before := map[int]bool{}
	for _, s := range g.onTrack()[:3] {
		before[g.figField(s)] = true
	}
	before[22] = true
	shielded := g.figField(spot{3, 0})
	g.startChaos(Tornado)
	g.after(tornadoWarn + tornadoSpin + tornadoPlace + time.Second)
	after := map[int]bool{}
	for _, s := range g.onTrack() {
		if s.seat != 3 {
			after[g.figField(s)] = true
		}
	}
	after[g.traps[0].field] = true
	if len(after) != 4 {
		t.Fatalf("not 4 places: %v", after)
	}
	for f := range after {
		if !before[f] {
			t.Fatalf("field %d was not one of the old ones", f)
		}
	}
	if g.figField(spot{3, 0}) != shielded {
		t.Fatal("the shielded figure moved")
	}
	for _, s := range g.onTrack() {
		if g.fig(s).held {
			t.Fatal("still held")
		}
	}
}

func TestChestGivesBonus(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 2)
	place(g, 1, 0, 2)
	g.startChaos(Chest)
	field := g.chaos.chest.seat
	d := g.posOf(0, field) - 2
	if d < 1 || d > 6 {
		t.Skipf("chest %d steps away", d)
	}
	mustPlay(t, g, 0, Move{Card: g.give(0, Kind(rune('0'+d)))})
	g.after(time.Duration(d) * g.cfg.Step)
	if len(g.seats[0].bonus) != 1 || !hasEvent(g, EventChestOpened) {
		t.Fatal("no bonus")
	}
	if g.EventsFor(1, g.events)[len(g.EventsFor(1, g.events))-1].Card != "" {
		t.Fatal("the other player sees the bonus card")
	}
	g.after(chestOpen)
	if g.chaos.chest != nil {
		t.Fatal("the opened chest stays")
	}
}

func TestChestStaysUntilReplaced(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 2)
	place(g, 1, 0, 2)
	g.startChaos(Chest)
	first := g.chaos.chest.seat
	if isStation(first) {
		t.Fatal("chest on a train station")
	}
	g.after(chestPlace + time.Second)
	if g.chaos.active != "" || g.chaos.chest == nil || g.chaos.nextAt.IsZero() {
		t.Fatal("the gap should start while the chest stays")
	}
	g.after(time.Minute) // mehrere Events später liegt sie immer noch
	g.chaos.chest = &holder{spot: spot{seat: first}}
	before := countEvents(g, EventPoof)
	g.beginChaos(Chest)
	if countEvents(g, EventPoof) != before+1 || g.chaos.chest == nil {
		t.Fatal("a new chest replaces the old one")
	}
}

func TestCrownIsStolen(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 30)
	place(g, 0, 1, lap)
	place(g, 1, 0, 3) // Platz 1 ist Letzter
	g.startChaos(Crown)
	if c := g.chaos.crown; c == nil || c.spot != (spot{1, 0}) {
		t.Fatalf("crown on %+v", g.chaos.crown)
	}
	// Platz 0 schlägt die Krone: Feld 23 ist für Platz 1 die 3, für Platz 0 die 3+20-20
	place(g, 0, 0, g.posOf(0, g.field(1, 3))-2)
	mustPlay(t, g, 0, Move{Card: g.give(0, "2")})
	g.after(2 * g.cfg.Step)
	if c := g.chaos.crown; c == nil || c.spot != (spot{0, 0}) {
		t.Fatalf("crown on %+v", g.chaos.crown)
	}
	g.after(crownTime)
	if len(g.seats[0].bonus) != 1 {
		t.Fatal("the holder got no bonus")
	}
}

func TestQuickdrawRefills(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 3)
	id := g.give(0, Shield)
	g.deal(g.seats[0])
	g.startChaos(Quickdraw)
	mustPlay(t, g, 0, Move{Card: id})
	if len(g.seats[0].hand) != g.cfg.HandSize {
		t.Fatalf("%d cards", len(g.seats[0].hand))
	}
}

func TestPotatoPassesAndExplodes(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 5)
	g.startChaos(Potato)
	if g.chaos.potato.spot != (spot{0, 0}) {
		t.Fatal("the only figure should get it")
	}
	place(g, 1, 0, g.posOf(1, g.field(0, 7)))
	mustPlay(t, g, 0, Move{Card: g.give(0, "6")})
	g.after(6 * g.cfg.Step)
	if g.chaos.potato.spot != (spot{1, 0}) {
		t.Fatalf("potato still on %+v", g.chaos.potato.spot)
	}
	g.after(potatoTime)
	wantPos(t, g, 1, 0, Home)
	wantPos(t, g, 0, 0, 11) // vier Felder weiter, außer Reichweite
}

func TestBonusCards(t *testing.T) {
	g := newGame(2)
	bonus := func(kind Kind) int {
		c := &card{id: bonusIDs + g.chaos.id(), kind: kind}
		g.seats[0].bonus = append(g.seats[0].bonus[:0:0], c)
		return c.id
	}
	place(g, 0, 0, 2)
	mustPlay(t, g, 0, Move{Card: bonus(GoldenJoker), Value: 11})
	g.after(11 * g.cfg.Step)
	wantPos(t, g, 0, 0, 13)

	place(g, 1, 0, g.posOf(1, g.field(0, 20)))
	mustPlay(t, g, 0, Move{Card: bonus(Swap)})
	wantPos(t, g, 0, 0, 20)
	wantPos(t, g, 1, 0, g.posOf(1, g.field(0, 13)))

	mustPlay(t, g, 0, Move{Card: bonus(BigStop)})
	if !g.stopped(&g.seats[1].figures[0]) || g.stopped(&g.seats[0].figures[0]) {
		t.Fatal("big stop hit the wrong figures")
	}

	mustPlay(t, g, 0, Move{Card: bonus(SuperShield), Seat: 0})
	if left := g.seats[0].figures[0].shieldUntil.Sub(g.now); left != superShieldTime {
		t.Fatalf("shield for %v", left)
	}

	g.traps = []trap{{owner: 1, field: g.field(1, g.seats[1].figures[0].pos) + 1}}
	mustPlay(t, g, 0, Move{Card: bonus(MiniBomb), Field: g.field(1, g.seats[1].figures[0].pos)})
	g.after(miniBombFuse)
	wantPos(t, g, 1, 0, Home)
	if len(g.traps) != 0 {
		t.Fatal("the bomb left the trap")
	}
}

func TestFogHides(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 5)
	place(g, 1, 0, g.posOf(1, g.field(0, 6)))
	place(g, 1, 1, g.posOf(1, g.field(0, 15)))
	g.traps = []trap{{owner: 1, field: g.field(0, 25)}}
	g.startChaos(Fog)
	v := g.View(0)
	if v.Seats[1].Figures[0].Hidden || !v.Seats[1].Figures[1].Hidden || len(v.Traps) != 0 {
		t.Fatalf("fog view wrong: %+v, traps %v", v.Seats[1].Figures, v.Traps)
	}
	if g.View(-1).Seats[1].Figures[1].Hidden {
		t.Fatal("spectators see everything")
	}
	wantErr(t, g.Play(0, Move{Card: g.give(0, Trap), Field: g.field(0, 22)}, g.now), ErrFogged)
}

// Im Nebel verrät der Weg einer fremden Figur nicht, wo sie ankommt
func TestFogHidesWalkTarget(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 5)
	g.startChaos(Fog)
	from := g.posOf(1, g.field(0, 5)) // läuft von 5 bis 12, zu sehen sind 3 bis 7
	place(g, 1, 0, from)
	g.seats[1].figures[0].walk = &walk{to: from + 7, start: g.now}
	if to := g.View(0).Seats[1].Figures[0].To; to != from+3 {
		t.Fatalf("fogged target %d, want %d (one step into the fog)", to, from+3)
	}
	if to := g.View(-1).Seats[1].Figures[0].To; to != from+7 {
		t.Fatalf("spectator target %d, want the real one %d", to, from+7)
	}
	g.seats[1].figures[0].walk.to = from + 2 // Ziel in Sicht: dann stimmt es
	if to := g.View(0).Seats[1].Figures[0].To; to != from+2 {
		t.Fatalf("visible target %d, want %d", to, from+2)
	}
}

// Wer im Nebel von hinten heranläuft, taucht erst auf, wenn er in Sicht ist,
// und genau dann schickt der Server von sich aus einen neuen Stand
func TestFogWalkerAppearsInSight(t *testing.T) {
	g := newGame(2)
	place(g, 0, 0, 10)
	g.startChaos(Fog)
	from := g.posOf(1, g.field(0, 4)) // läuft von 4 auf 10, zu sehen sind 8 bis 12
	place(g, 1, 0, from)
	g.seats[1].figures[0].walk = &walk{to: from + 6, start: g.now}
	g.TakeEvents()
	if !g.View(0).Seats[1].Figures[0].Hidden {
		t.Fatal("walker in the fog is visible")
	}
	at, _ := g.nextDue()
	if want := g.now.Add(4*g.cfg.Step - g.cfg.Step/2); !at.Equal(want) {
		t.Fatalf("next due %v, want the step onto field 8 at %v", at.Sub(g.now), want.Sub(g.now))
	}
	g.Advance(at)
	if g.TakeEvents() == nil {
		t.Fatal("no new state when the walker steps into sight")
	}
	if g.View(0).Seats[1].Figures[0].Hidden {
		t.Fatal("walker in sight is still hidden")
	}
	if next, _ := g.nextDue(); next.Before(g.seats[1].figures[0].walk.start.Add(6 * g.cfg.Step)) {
		t.Fatalf("another resend while it stays in sight, at %v", next.Sub(g.now))
	}
}
