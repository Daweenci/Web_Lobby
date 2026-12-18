package game

import "time"

// Bonuskarten

// swapTarget: die nächste Gegnerfigur vor der eigenen, ohne Schild und vor dem eigenen Ziel
func (g *Game) swapTarget(s spot) (spot, bool) {
	f := g.fig(s)
	if f.walk != nil || f.held || g.field(s.seat, f.pos) < 0 {
		return spot{}, false
	}
	for p := f.pos + 1; p < lap; p++ {
		other, of, ok := g.standing(g.field(s.seat, p))
		if !ok || other == s.seat {
			continue
		}
		if g.shielded(&g.seats[other].figures[of]) {
			return spot{}, false
		}
		return spot{other, of}, true
	}
	return spot{}, false
}

// playBonus prüft eine Bonuskarte und liefert, was sie tut.
func (g *Game) playBonus(seat int, c *card, m Move, played *Event) (func(), error) {
	s := g.seats[seat]
	ch := &g.chaos
	switch c.kind {
	case GoldenJoker:
		if m.Value < 1 || m.Value > 12 {
			return nil, ErrNotPossible
		}
		if g.storm() {
			return nil, ErrStorm
		}
		if g.walking(seat) >= g.cfg.MaxWalking {
			return nil, ErrWalking
		}
		to, ok := g.target(seat, m.Figure, m.Value)
		if !ok {
			return nil, ErrNotPossible
		}
		played.Victim, played.Value, played.To = seat, m.Value, to
		return func() {
			f := &s.figures[m.Figure]
			f.walk = &walk{to: to, start: g.now}
			d := time.Duration(to-max(f.pos, 0))*g.cfg.Step + 600*time.Millisecond
			ch.golds = append(ch.golds, gold{id: ch.id(), spot: spot{seat, m.Figure}, until: g.now.Add(d), total: d})
		}, nil
	case SuperShield:
		target := spot{m.Seat, m.Figure}
		f := g.fig(target)
		if f.held || g.figField(target) < 0 {
			return nil, ErrNoFigure
		}
		return func() {
			f.shieldUntil, f.shieldFor = g.now.Add(superShieldTime), superShieldTime
			ch.golds = append(ch.golds, gold{id: ch.id(), spot: target, until: f.shieldUntil, total: superShieldTime})
		}, nil
	case MiniBomb:
		if m.Field < 0 || m.Field >= lap {
			return nil, ErrNotPossible
		}
		played.Victim, played.Figure, played.To = seat, 0, m.Field
		return func() {
			ch.bombs = append(ch.bombs, bomb{id: ch.id(), field: m.Field, at: g.now.Add(miniBombFuse)})
		}, nil
	case Swap:
		if g.storm() {
			return nil, ErrStorm
		}
		own := spot{seat, m.Figure}
		other, ok := g.swapTarget(own)
		if !ok {
			return nil, ErrNotPossible
		}
		played.Victim, played.Figure = other.seat, other.fig
		return func() {
			a, b := g.field(seat, g.fig(own).pos), g.field(other.seat, g.fig(other).pos)
			g.fig(own).pos, g.fig(other).pos = g.posOf(seat, b), g.posOf(other.seat, a)
			g.emit(Event{Type: EventSwapped, Seat: seat, Victim: other.seat, Figure: other.fig, From: a, To: b})
		}, nil
	case BigStop:
		played.Victim, played.Figure = seat, 0
		return func() {
			for _, t := range g.onTrack() {
				f := g.fig(t)
				if t.seat == seat || g.shielded(f) {
					continue
				}
				if f.walk != nil {
					g.halt(t.seat, t.fig, g.reached(f))
				}
				if f.pos != Home && !f.held {
					f.stopUntil = g.now.Add(bigStopTime)
				}
			}
		}, nil
	}
	return nil, ErrNotPossible
}
