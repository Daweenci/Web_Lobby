package game

import "slices"

// Der Zug

func (g *Game) startTrain() {
	c := &g.chaos
	first := g.rng.Intn(4)
	t := &trainState{}
	for i := range 4 {
		t.stations = append(t.stations, ((first+i)%4)*10+4)
	}
	c.train = t
	g.banner(Train, 4*trainWait+4*trainRide)
	// Fallen auf den Stationen gehen kaputt
	g.traps = slices.DeleteFunc(g.traps, func(tr trap) bool {
		if slices.Contains(t.stations, tr.field) {
			g.emit(Event{Type: EventPoof, Seat: -1, Victim: -1, Card: Train, To: tr.field})
			return true
		}
		return false
	})
	g.trainLeg(0)
}

func (g *Game) trainLeg(leg int) {
	c := &g.chaos
	t := c.train
	t.leg, t.state, t.since, t.ms = leg, "wait", g.now, trainWait
	g.boardWaiting()
	c.after(g.now, trainWait, func() {
		// Wer drinsitzt, fährt unsichtbar mit zur nächsten Station
		next := (leg + 1) % 4
		for _, r := range t.riders {
			g.fig(r.spot).pos = g.posOf(r.seat, t.stations[next])
		}
		t.state, t.since, t.ms = "ride", g.now, trainRide
		g.emit(Event{Type: EventTrainMoves})
		c.after(g.now, trainRide, func() {
			g.unload(next)
			if leg == 3 {
				t.state, t.since, t.ms = "gone", g.now, trainGone
				c.after(g.now, trainGone, g.endChaos)
				return
			}
			g.trainLeg(leg + 1)
		})
	})
}

// unload: Aussteigen schlägt nie. Wer zuerst eingestiegen ist, steht vorn, die anderen
// rutschen nach hinten.
func (g *Game) unload(station int) {
	t := g.chaos.train
	var out []rider
	t.riders = slices.DeleteFunc(t.riders, func(r rider) bool {
		if r.exit == station {
			out = append(out, r)
			return true
		}
		return false
	})
	for _, r := range out {
		f := g.fig(r.spot)
		f.held = false
		g.settle(r.seat, r.fig, g.posOf(r.seat, (t.stations[station]+1)%lap), true, false)
	}
}

// release: Wer aus dem Sturm kommt und sein Feld besetzt findet, rutscht zurück.
func (g *Game) release(s spot) {
	f := g.fig(s)
	if !f.held {
		return
	}
	f.held = false
	pos := f.pos
	f.pos = Home
	f.pos = g.freeSpot(s.seat, s.fig, pos, true)
	if f.pos == Home {
		g.emit(Event{Type: EventSentHome, Seat: s.seat, Victim: s.seat, Figure: s.fig, From: pos, To: Home})
		g.lost(s, nil)
	}
}

// boardWaiting: Wer schon auf der Station wartet, wenn der Zug einfährt, steigt gleich ein.
// Eine angehaltene Figur bleibt stehen.
func (g *Game) boardWaiting() {
	t := g.chaos.train
	for _, s := range g.onTrack() {
		f := g.fig(s)
		if f.walk == nil && !f.held && !g.stopped(f) && g.figField(s) == t.stations[t.leg] {
			g.board(s)
		}
	}
}
