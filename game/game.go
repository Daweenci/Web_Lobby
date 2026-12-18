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
	shieldFor   time.Duration // ganze Dauer des Schilds, damit der Ring richtig abläuft
	stopUntil   time.Time     // bis dahin darf sie nicht ziehen, ein Schild ändert daran nichts
	held        bool          // sitzt im Zug oder fliegt im Sturm: steht nirgends und zieht nicht
}

type walk struct {
	to      int
	start   time.Time
	passed  int // so viele Zwischenfelder sind schon geprüft, für die Kartoffel
	spotted int // im Nebel: bis zu diesem Schritt ist der Stand schon neu geschickt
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
	bonus    []*card // aus dem Chaos-Stapel, höchstens zwei
	draw     []*card
	discard  []*card
	refillAt time.Time // leer, solange keine Pause läuft

	thinkAt time.Time // nur für den Computer
	idleAt  time.Time // seitdem ist ihm nichts eingefallen, leer = eben noch gespielt

	captures int
	played   int
	last     Kind // zuletzt gespielt, das wiederholt Echo
}

type trap struct {
	owner int
	field int // Feld der Rundstrecke
}

// Die Spieluhr: now läuft mit der echten Zeit, steht aber still, solange das Spiel
// eingefroren ist. shift ist die Summe aller Pausen, echte Zeit = now + shift.
type Game struct {
	cfg     Config
	rng     *rand.Rand
	now     time.Time
	shift   time.Duration
	wall    time.Time // zuletzt gesehene echte Zeit
	freeze  *freeze   // nil, solange alles läuft
	startAt time.Time
	seats   []*seat
	traps   []trap
	events  []Event
	resend  bool // neuer Stand ohne Ereignis, wenn im Nebel jemand in Sicht läuft
	winner  int  // -1, solange gespielt wird
	chaos   chaos
}

// Fehler, die der Spieler zu sehen bekommt
var (
	ErrNotRunning  = errors.New("The game is not running")
	ErrFrozen      = errors.New("Wait a moment, the chaos card is being revealed")
	ErrStorm       = errors.New("Nobody moves until the tornado is over")
	ErrNoCard      = errors.New("You don't have that card anymore")
	ErrLocked      = errors.New("That card is locked")
	ErrNotPossible = errors.New("That move is not possible")
	ErrWalking     = errors.New("One of your figures is still moving")
	ErrStopped     = errors.New("That figure is stopped")
	ErrNoFigure    = errors.New("That figure is not on the track")
	ErrNoTarget    = errors.New("That player has no card you could hit")
	ErrRefilling   = errors.New("Your new cards are already on the way")
	ErrNoEcho      = errors.New("Play another card first, Echo repeats your last one")
	ErrFogged      = errors.New("In the fog you can only place it where you can see")
)

func New(cfg Config, seats []Seat, rng *rand.Rand, now time.Time) *Game {
	g := &Game{
		cfg: cfg, rng: rng, now: now, startAt: now.Add(cfg.Countdown),
		winner: -1, wall: now,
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

// freeze hält das Spiel kurz an, etwa während eine Chaoskarte gezeigt wird. Danach
// geht es genau dort weiter, wo es stand, mit then als erstem Schritt.
type freeze struct {
	until time.Time // echte Zeit
	d     time.Duration
	then  func()
}

func (g *Game) freezeFor(d time.Duration, then func()) {
	g.freeze = &freeze{until: g.toWall(g.now).Add(d), d: d, then: then}
}

func (g *Game) thaw() {
	f := g.freeze
	g.freeze = nil
	g.shift += f.d
	f.then()
}

// toWall rechnet eine Zeit der Spieluhr in echte Zeit um.
func (g *Game) toWall(t time.Time) time.Time { return t.Add(g.shift) }

// Frozen sagt, ob das Spiel gerade steht.
func (g *Game) Frozen() bool { return g.freeze != nil }

// NextEvent sagt, wann Advance das nächste Mal gebraucht wird, in echter Zeit.
func (g *Game) NextEvent() (time.Time, bool) {
	if g.freeze != nil {
		return g.freeze.until, true
	}
	at, run := g.nextDue()
	return g.toWall(at), run != nil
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
			// Ohne Ereignis würde der Server keinen neuen Stand schicken. Gelöscht wird der
			// Termin erst dabei, sonst ginge einer verloren, wenn zwei gleichzeitig ablaufen.
			fig := &s.figures[f]
			consider(fig.shieldUntil, func() {
				fig.shieldUntil = time.Time{}
				g.emit(Event{Type: EventUnshielded, Seat: i, Victim: i, Figure: f})
			})
			consider(fig.stopUntil, func() {
				fig.stopUntil = time.Time{}
				g.emit(Event{Type: EventUnstopped, Seat: i, Victim: i, Figure: f})
			})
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
	g.chaosDue(consider)
	g.fogDue(consider)
	return at, run
}

// Advance holt alles nach, was bis zur echten Zeit wall passiert ist, in der richtigen
// Reihenfolge. Friert dabei etwas das Spiel ein, bleibt die Spieluhr dort stehen.
func (g *Game) Advance(wall time.Time) {
	if wall.After(g.wall) {
		g.wall = wall
	}
	for {
		if g.freeze != nil {
			if wall.Before(g.freeze.until) {
				return
			}
			g.thaw()
			continue
		}
		now := wall.Add(-g.shift)
		at, run := g.nextDue()
		if run == nil || at.After(now) {
			if now.After(g.now) {
				g.now = now
			}
			return
		}
		if at.After(g.now) {
			g.now = at
		}
		run()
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
			if s.figures[f].walk == nil && !s.figures[f].held && g.field(i, s.figures[f].pos) == field {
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
		if f.walk == nil && !f.held && f.pos == pos && pos != Home {
			return true
		}
	}
	return false
}

func (g *Game) shielded(f *figure) bool { return f.shieldUntil.After(g.now) }

func (g *Game) stopped(f *figure) bool { return f.stopUntil.After(g.now) }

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
// mit einer 6 und nur bis aufs Startfeld. Steht dort ein Gegner mit Schild, ist es zu,
// bis das Schild abläuft. Das Ziel muss genau passen.
func (g *Game) target(seat, fig, n int) (to int, ok bool) {
	f := &g.seats[seat].figures[fig]
	to = f.pos + n
	if f.pos == Home {
		if n != LeaveOn {
			return Home, false
		}
		if other, victim, taken := g.standing(g.field(seat, 0)); taken && other != seat && g.shielded(&g.seats[other].figures[victim]) {
			return Home, false
		}
		to = 0
	}
	return to, !g.storm() && f.walk == nil && !f.held && !g.stopped(f) && to < lap+Figures && !g.ownAt(seat, to)
}

// storm: Solange der Tornado tobt, zieht keiner, auch nicht mit Schild oder aus dem
// Haus. Erst wenn er vorbei ist, geht es weiter.
func (g *Game) storm() bool { return g.chaos.active == Tornado }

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
func (g *Game) halt(seat, fig, pos int) { g.settle(seat, fig, pos, false, true) }

// settle stellt eine Figur auf pos. thrown: sie schlägt niemanden und braucht ein freies
// Feld, wie nach dem Sprungbrett. walked: sie kommt aus einem gewöhnlichen Lauf.
func (g *Game) settle(seat, fig, pos int, thrown, walked bool) {
	f := &g.seats[seat].figures[fig]
	from := f.pos
	walkedTo := pos
	if f.walk != nil {
		walkedTo = f.walk.to
	}
	f.walk = nil
	f.pos = Home // zählt beim Suchen nicht mit
	reached := pos
	for {
		pos = g.freeSpot(seat, fig, pos, thrown)
		i := g.trapAt(g.field(seat, pos))
		if i < 0 {
			break
		}
		if g.shielded(f) {
			// Die Falle schnappt zu, aber am Schild zerbricht sie
			g.emit(Event{Type: EventTrapBroken, Seat: g.traps[i].owner, Victim: seat, Figure: fig, From: pos, To: pos})
			g.traps = slices.Delete(g.traps, i, i+1)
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
		g.lost(spot{seat, fig}, nil)
		return
	}
	g.emit(Event{Type: EventLanded, Seat: seat, Victim: seat, Figure: fig, From: from, To: pos})
	if pos >= lap && from < lap {
		g.emit(Event{Type: EventGoal, Seat: seat, Victim: seat, Figure: fig, To: pos})
		if g.goals(seat) == Figures {
			g.winner = seat
			g.emit(Event{Type: EventWin, Seat: seat})
			return
		}
		g.checkArrival()
	}
	g.landedChaos(spot{seat, fig}, walked && pos == walkedTo && reached == walkedTo)
}

// freeSpot geht von pos so lange zurück, bis die Figur stehen bleiben kann. Ein
// ungeschützter Gegner wird geschlagen. Steht dort eine eigene Figur, rückt sie ein
// Feld zurück und darf dort noch schlagen. Wer geschleudert wird oder an einem Schild
// abprallt, schlägt niemanden mehr und braucht ein freies Feld.
func (g *Game) freeSpot(seat, fig, pos int, thrown bool) int {
	for ; pos >= 0; pos-- {
		if g.ownAt(seat, pos) {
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
		g.lost(spot{other, victim}, &spot{seat, fig})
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
