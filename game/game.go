package game

import (
	"errors"
	"math/rand"
	"slices"
	"time"
)

// Seat ist ein Mitspieler, so wie ihn die Lobby kennt.
type Seat struct {
	ID    string
	Auto  bool // der Computer spielt
	Style Style
}

// Positionen zählen vom eigenen Startfeld aus: 0 ist das Startfeld, ab lap kommen
// die vier Zielfelder. Home heißt, die Figur ist noch zu Hause.
type figure struct {
	pos         int
	walk        *walk
	shieldUntil time.Time
}

type walk struct {
	to    int
	start time.Time
}

type card struct {
	id          int
	kind        Kind
	owner       int // in diesen Stapel kommt sie zurück, auch wenn sie gestohlen wurde
	lockedUntil time.Time
}

type seat struct {
	Seat
	figures  [Figures]figure
	hand     []*card
	draw     []*card
	discard  []*card
	refillAt time.Time // leer, solange keine Pause läuft

	thinkAt time.Time // nur für den Computer
	idle    int       // so oft hintereinander ist ihm nichts eingefallen

	captures int
	played   int
	last     Kind // zuletzt gespielt, das wiederholt Echo
}

type trap struct {
	owner int
	field int // Feld der Rundstrecke
}

type Game struct {
	cfg     Config
	rng     *rand.Rand
	now     time.Time
	startAt time.Time
	seats   []*seat
	traps   []trap
	events  []Event
	winner  int // -1, solange gespielt wird
}

// Fehler, die der Spieler zu sehen bekommt
var (
	ErrNotRunning  = errors.New("The game is not running")
	ErrNoCard      = errors.New("You don't have that card anymore")
	ErrLocked      = errors.New("That card is locked")
	ErrNotPossible = errors.New("That move is not possible")
	ErrWalking     = errors.New("One of your figures is still moving")
	ErrTooLate     = errors.New("Too late, that figure already stopped")
	ErrNoTarget    = errors.New("That player has no card you could hit")
	ErrRefilling   = errors.New("Your new cards are already on the way")
	ErrNoEcho      = errors.New("Play another card first, Echo repeats your last one")
)

func New(cfg Config, seats []Seat, rng *rand.Rand, now time.Time) *Game {
	g := &Game{
		cfg: cfg, rng: rng, now: now, startAt: now.Add(cfg.Countdown),
		winner: -1,
	}
	id := 0
	for i, s := range seats {
		seat := &seat{Seat: s}
		add := func(kind Kind) {
			id++
			seat.draw = append(seat.draw, &card{id: id, kind: kind, owner: i})
		}
		for n := '1'; n <= '6'; n++ {
			for range copiesPerNumber {
				add(Kind(n))
			}
		}
		for _, kind := range abilities {
			add(kind)
		}
		for f := range seat.figures {
			seat.figures[f].pos = Home
		}
		seat.figures[0].pos = 0 // die erste steht schon draußen, sonst wartet man am Anfang nur auf eine 6
		g.seats = append(g.seats, seat)
		g.shuffle(seat.draw)
		g.deal(seat)
		if s.Auto {
			seat.thinkAt = g.startAt.Add(g.reaction(seat))
		}
	}
	return g
}

func (g *Game) shuffle(cards []*card) {
	g.rng.Shuffle(len(cards), func(i, j int) { cards[i], cards[j] = cards[j], cards[i] })
}

func (g *Game) deal(s *seat) {
	s.refillAt = time.Time{}
	for len(s.hand) < g.cfg.HandSize {
		if len(s.draw) == 0 {
			if len(s.discard) == 0 {
				return
			}
			s.draw, s.discard = s.discard, nil
			g.shuffle(s.draw)
		}
		s.hand = append(s.hand, s.draw[0])
		s.draw = s.draw[1:]
	}
}

// Over sagt, ob das Spiel entschieden ist.
func (g *Game) Over() bool { return g.winner >= 0 }

// SeatOf liefert -1 für Zuschauer.
func (g *Game) SeatOf(playerID string) int {
	return slices.IndexFunc(g.seats, func(s *seat) bool { return s.ID == playerID })
}

// SetAuto übergibt einen Platz an den Computer oder gibt ihn zurück. Vor dem ersten
// Zug wartet der Computer, der Spieler ist nach einem Neuladen gleich wieder da.
func (g *Game) SetAuto(i int, auto bool) {
	s := g.seats[i]
	if s.Auto == auto {
		return
	}
	s.Auto = auto
	s.thinkAt = time.Time{}
	if auto {
		s.thinkAt = g.now.Add(takeoverDelay)
	}
}

// NextEvent sagt, wann Advance das nächste Mal gebraucht wird.
func (g *Game) NextEvent() (time.Time, bool) {
	at, run := g.nextDue()
	return at, run != nil
}

// nextDue sucht das Früheste, was von selbst passiert. Ein Schild braucht einen Termin,
// damit alle sofort erfahren, dass die Figur wieder geschlagen werden kann.
func (g *Game) nextDue() (at time.Time, run func()) {
	if g.Over() {
		return time.Time{}, nil
	}
	consider := func(t time.Time, f func()) {
		if !t.IsZero() && (run == nil || t.Before(at)) {
			at, run = t, f
		}
	}
	for i, s := range g.seats {
		for f := range s.figures {
			if until := s.figures[f].shieldUntil; until.After(g.now) {
				consider(until, func() { // ohne Ereignis würde der Server keinen neuen Stand schicken
					g.emit(Event{Type: EventUnshielded, Seat: i, Victim: i, Figure: f})
				})
			}
			if w := s.figures[f].walk; w != nil {
				arrival := w.start.Add(time.Duration(w.to-s.figures[f].pos) * g.cfg.Step)
				consider(arrival, func() { g.halt(i, f, w.to) })
			}
		}
		consider(s.refillAt, func() {
			g.deal(s)
			g.emit(Event{Type: EventRefill, Seat: i})
		})
		consider(s.thinkAt, func() { g.think(i) })
	}
	return at, run
}

// Advance holt alles nach, was bis now passiert ist, in der richtigen Reihenfolge.
func (g *Game) Advance(now time.Time) {
	for {
		at, run := g.nextDue()
		if run == nil || at.After(now) {
			break
		}
		if at.After(g.now) {
			g.now = at
		}
		run()
	}
	if now.After(g.now) {
		g.now = now
	}
}

// field rechnet eine Position in ein Feld der Rundstrecke um, -1 für Haus und Ziel.
func (g *Game) field(seat, pos int) int {
	if pos < 0 || pos >= lap {
		return -1
	}
	return (startField(seat, len(g.seats)) + pos) % lap
}

// standing sucht die Figur, die auf dem Feld steht. Wer gerade läuft, zählt nicht.
func (g *Game) standing(field int) (seat, fig int, ok bool) {
	if field < 0 {
		return 0, 0, false
	}
	for i, s := range g.seats {
		for f := range s.figures {
			if s.figures[f].walk == nil && g.field(i, s.figures[f].pos) == field {
				return i, f, true
			}
		}
	}
	return 0, 0, false
}

// trapAt liefert den Index in traps oder -1.
func (g *Game) trapAt(field int) int {
	return slices.IndexFunc(g.traps, func(t trap) bool { return t.field == field })
}

func (g *Game) ownAt(seat, pos int) bool {
	for _, f := range g.seats[seat].figures {
		if f.walk == nil && f.pos == pos && pos != Home {
			return true
		}
	}
	return false
}

func (g *Game) shielded(f *figure) bool { return f.shieldUntil.After(g.now) }

// isStart sagt, ob auf dem Feld jemand ins Spiel kommt. Dort sind keine Fallen erlaubt.
func (g *Game) isStart(field int) bool {
	for i := range g.seats {
		if startField(i, len(g.seats)) == field {
			return true
		}
	}
	return false
}

// target liefert, wo eine Figur mit n Schritten ankommt. Aus dem Haus geht es nur
// mit einer 6 und nur bis aufs Startfeld. Das Ziel muss genau passen.
func (g *Game) target(seat, fig, n int) (to int, ok bool) {
	f := &g.seats[seat].figures[fig]
	to = f.pos + n
	if f.pos == Home {
		if n != LeaveOn {
			return Home, false
		}
		to = 0
	}
	return to, f.walk == nil && to < lap+Figures && !g.ownAt(seat, to)
}

func (g *Game) walking(seat int) int {
	count := 0
	for _, f := range g.seats[seat].figures {
		if f.walk != nil {
			count++
		}
	}
	return count
}

// reached ist die Position einer laufenden Figur in diesem Moment, gerundet auf das
// Feld, das der Spieler ihr ansieht.
func (g *Game) reached(f *figure) int {
	steps := int((g.now.Sub(f.walk.start) + g.cfg.Step/2) / g.cfg.Step)
	return min(max(f.pos+steps, 0), f.walk.to)
}

// halt beendet den Lauf einer Figur und klärt, was auf dem Feld passiert.
func (g *Game) halt(seat, fig, pos int) {
	f := &g.seats[seat].figures[fig]
	from := f.pos
	f.walk = nil
	f.pos = Home // zählt beim Suchen nicht mit
	reached := pos
	thrown := false // vom Sprungbrett geschleudert
	for {
		pos = g.freeSpot(seat, pos, thrown)
		i := g.trapAt(g.field(seat, pos))
		if i < 0 || g.shielded(f) {
			break
		}
		back := max(pos-g.cfg.TrapBack, 0)
		g.emit(Event{Type: EventTrapped, Seat: g.traps[i].owner, Victim: seat, Figure: fig, From: pos, To: back})
		g.traps = slices.Delete(g.traps, i, i+1)
		pos, reached, thrown = back, back, true
	}
	f.pos = pos
	if pos == Home {
		g.emit(Event{Type: EventSentHome, Seat: seat, Victim: seat, Figure: fig, From: reached, To: Home})
		return
	}
	g.emit(Event{Type: EventLanded, Seat: seat, Victim: seat, Figure: fig, From: from, To: pos})
	if pos >= lap && from < lap {
		g.emit(Event{Type: EventGoal, Seat: seat, Victim: seat, Figure: fig, To: pos})
		if g.goals(seat) == Figures {
			g.winner = seat
			g.emit(Event{Type: EventWin, Seat: seat})
		}
	}
}

// freeSpot geht von pos so lange zurück, bis die Figur stehen bleiben kann. Ein
// ungeschützter Gegner wird geschlagen. Wer geschleudert wird oder an einem Schild
// oder einer eigenen Figur abprallt, schlägt niemanden mehr und braucht ein freies Feld.
func (g *Game) freeSpot(seat, pos int, thrown bool) int {
	for ; pos >= 0; pos-- {
		if g.ownAt(seat, pos) {
			thrown = true
			continue
		}
		other, victim, ok := g.standing(g.field(seat, pos))
		if !ok {
			return pos
		}
		if thrown {
			continue
		}
		hit := &g.seats[other].figures[victim]
		if g.shielded(hit) {
			g.emit(Event{Type: EventBlocked, Seat: seat, Victim: other, Figure: victim, From: hit.pos, To: hit.pos})
			thrown = true
			continue
		}
		g.emit(Event{Type: EventCaptured, Seat: seat, Victim: other, Figure: victim, From: hit.pos, To: Home})
		*hit = figure{pos: Home}
		g.seats[seat].captures++
		return pos
	}
	return Home
}

func (g *Game) goals(seat int) int {
	count := 0
	for _, f := range g.seats[seat].figures {
		if f.walk == nil && f.pos >= lap {
			count++
		}
	}
	return count
}
