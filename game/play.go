package game

import (
	"slices"
	"time"
)

// Move ist eine ausgespielte Karte. Welche Felder zählen, hängt von der Karte ab.
type Move struct {
	Card   int `json:"card"`
	Seat   int `json:"seat"`   // Ziel bei Stopp, Sperre und Taschendieb
	Figure int `json:"figure"` // eigene Figur, beim Stopp die von Seat
	Field  int `json:"field"`  // nur für die Falle
	Value  int `json:"value"`  // nur für den Joker
}

// Play spielt eine Karte aus. Bei einem Fehler bleibt alles, wie es war.
func (g *Game) Play(seat int, m Move, now time.Time) error {
	g.Advance(now)
	return g.play(seat, m)
}

func (g *Game) play(seat int, m Move) error {
	s := g.seats[seat]
	if g.Over() || g.now.Before(g.startAt) {
		return ErrNotRunning
	}
	if g.freeze != nil {
		return ErrFrozen
	}
	i := slices.IndexFunc(s.hand, func(c *card) bool { return c.id == m.Card })
	if i < 0 {
		return g.playBonusCard(seat, m)
	}
	c := s.hand[i]
	if c.lockedUntil.After(g.now) {
		return ErrLocked
	}
	if m.Figure < 0 || m.Figure >= Figures || m.Seat < 0 || m.Seat >= len(g.seats) {
		return ErrNotPossible
	}

	// Echo spielt sich in allem wie die Karte, die es wiederholt
	kind := c.kind
	if kind == Echo {
		if kind = s.last; kind == "" {
			return ErrNoEcho
		}
	}

	played := Event{Type: EventPlayed, Seat: seat, Card: c.kind, Victim: m.Seat, Figure: m.Figure}
	if c.kind == Echo {
		played.As = kind
	}
	var effect func() // erst nach dem Ausspielen, sonst stimmt die Reihenfolge der Ereignisse nicht
	switch kind {
	case Stop:
		// Jede Figur auf der Rundstrecke, ob sie läuft oder steht. Eine laufende bleibt
		// auf dem Feld stehen, das sie gerade erreicht hat, mit allem, was dort liegt.
		f := &g.seats[m.Seat].figures[m.Figure]
		if g.stopped(f) {
			return ErrStopped
		}
		if f.held {
			return ErrNoFigure
		}
		played.To = f.pos
		if f.walk != nil {
			played.To = g.reached(f)
		}
		if g.field(m.Seat, played.To) < 0 {
			return ErrNoFigure
		}
		effect = func() {
			if f.walk != nil {
				g.halt(m.Seat, m.Figure, played.To)
			}
			if f.pos != Home { // die Falle kann sie bis nach Hause schleudern
				f.stopUntil = g.now.Add(g.cfg.Stopped)
			}
		}
	case Shield:
		f := &s.figures[m.Figure]
		if g.field(seat, f.pos) < 0 && f.walk == nil || f.held {
			return ErrNotPossible
		}
		played.Victim = seat
		effect = func() { f.shieldUntil, f.shieldFor = g.now.Add(g.cfg.Shield), g.cfg.Shield }
	case Trap:
		if m.Field < 0 || m.Field >= lap {
			return ErrNotPossible
		}
		// Auf dem Weg oder Ziel einer laufenden Figur ist sie erlaubt, das ist der Witz daran
		if _, _, taken := g.standing(m.Field); taken || g.trapAt(m.Field) >= 0 || g.isStart(m.Field) || !g.trapAllowed(m.Field) {
			return ErrNotPossible
		}
		if g.fogged() && !g.seen(seat)[m.Field] {
			return ErrFogged
		}
		played.Victim, played.Figure = seat, 0
		effect = func() { g.traps = append(g.traps, trap{owner: seat, field: m.Field}) }
	case Lock, Thief:
		target := g.seats[m.Seat]
		// Was schon gesperrt ist, lohnt keine zweite Sperre. Stehlen darf man es.
		free := slices.DeleteFunc(slices.Clone(target.hand), func(c2 *card) bool {
			return kind == Lock && c2.lockedUntil.After(g.now)
		})
		if m.Seat == seat || len(free) == 0 {
			return ErrNoTarget
		}
		played.Figure = 0
		hit := free[g.rng.Intn(len(free))]
		effect = func() {
			if kind == Lock {
				hit.lockedUntil = g.now.Add(g.cfg.Lock)
				return
			}
			hit.lockedUntil = time.Time{}
			target.hand = slices.DeleteFunc(target.hand, func(c2 *card) bool { return c2 == hit })
			s.hand = append(s.hand, hit)
			g.refillIfEmpty(target)
		}
	default:
		n := kind.number()
		if kind == Joker {
			n = m.Value
		}
		if n < 1 || n > 6 {
			return ErrNotPossible
		}
		if g.storm() {
			return ErrStorm
		}
		if g.walking(seat) >= g.cfg.MaxWalking {
			return ErrWalking
		}
		to, ok := g.target(seat, m.Figure, n)
		if !ok {
			return ErrNotPossible
		}
		played.Victim, played.Value, played.To = seat, n, to
		effect = func() { s.figures[m.Figure].walk = &walk{to: to, start: g.now} }
	}

	s.hand = slices.Delete(s.hand, i, i+1)
	g.toDiscard(c)
	s.played++
	s.last = kind
	g.emit(played)
	effect()
	if g.chaos.quick {
		g.deal(s) // Schnellziehen: sofort eine neue Karte
	}
	g.refillIfEmpty(s)
	return nil
}

// playBonusCard spielt eine der Bonuskarten neben der Hand.
func (g *Game) playBonusCard(seat int, m Move) error {
	s := g.seats[seat]
	i := slices.IndexFunc(s.bonus, func(c *card) bool { return c.id == m.Card })
	if i < 0 {
		return ErrNoCard
	}
	if m.Figure < 0 || m.Figure >= Figures || m.Seat < 0 || m.Seat >= len(g.seats) {
		return ErrNotPossible
	}
	c := s.bonus[i]
	played := Event{Type: EventPlayed, Seat: seat, Card: c.kind, Victim: m.Seat, Figure: m.Figure}
	effect, err := g.playBonus(seat, c, m, &played)
	if err != nil {
		return err
	}
	s.bonus = slices.Delete(s.bonus, i, i+1)
	s.played++
	g.emit(played)
	effect()
	return nil
}

// trapAllowed: nicht auf Stationen des Zugs und nicht auf die Truhe
func (g *Game) trapAllowed(field int) bool {
	c := &g.chaos
	if c.train != nil && slices.Contains(c.train.stations, field) {
		return false
	}
	return c.chest == nil || c.chest.seat != field
}

// NewHand wirft die ganze Hand ab. Die neue kostet dieselbe Pause wie eine leere Hand.
func (g *Game) NewHand(seat int, now time.Time) error {
	g.Advance(now)
	return g.newHand(seat)
}

func (g *Game) newHand(seat int) error {
	s := g.seats[seat]
	if g.Over() || g.now.Before(g.startAt) {
		return ErrNotRunning
	}
	if g.freeze != nil {
		return ErrFrozen
	}
	if !s.refillAt.IsZero() {
		return ErrRefilling
	}
	for _, c := range s.hand {
		g.toDiscard(c)
	}
	s.hand = nil
	g.emit(Event{Type: EventNewHand, Seat: seat})
	g.refillIfEmpty(s)
	return nil
}

func (g *Game) toDiscard(c *card) {
	c.lockedUntil = time.Time{}
	owner := g.seats[c.owner]
	owner.discard = append(owner.discard, c)
}

func (g *Game) refillIfEmpty(s *seat) {
	if len(s.hand) == 0 && s.refillAt.IsZero() && !g.Over() {
		s.refillAt = g.now.Add(g.cfg.Refill)
	}
}
