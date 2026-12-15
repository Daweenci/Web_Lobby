package game

import (
	"cmp"
	"slices"
	"time"
)

type EventType string

// Ereignisse sind für Anzeige und Effekte da, jeder bekommt dieselben. Der Stand
// steht vollständig in View.
const (
	EventPlayed     EventType = "played"   // Seat spielt Card auf Victim/Figure
	EventLanded     EventType = "landed"   // Figur kommt an
	EventCaptured   EventType = "captured" // Seat schlägt die Figur von Victim
	EventBlocked    EventType = "blocked"  // Seat prallt am Schild von Victim ab
	EventTrapped    EventType = "trapped"  // Victim tritt in die Falle von Seat
	EventSentHome   EventType = "sentHome" // kein Platz mehr, die Figur muss heim
	EventGoal       EventType = "goal"
	EventRefill     EventType = "refill"     // neue Karten sind da
	EventNewHand    EventType = "newHand"    // Hand freiwillig abgeworfen
	EventUnshielded EventType = "unshielded" // das Schild von Victim/Figure ist abgelaufen
	EventWin        EventType = "win"
)

type Event struct {
	Type   EventType `json:"type"`
	Seat   int       `json:"seat"`
	Victim int       `json:"victim"` // Besitzer der Figur, um die es geht
	Figure int       `json:"figure"`
	Card   Kind      `json:"card,omitempty"`
	Value  int       `json:"value,omitempty"`
	As     Kind      `json:"as,omitempty"` // bei Echo die wiederholte Karte
	From   int       `json:"from"`         // Positionen aus Sicht von Victim
	To     int       `json:"to"`
}

func (g *Game) emit(e Event) { g.events = append(g.events, e) }

// TakeEvents liefert die Ereignisse seit dem letzten Aufruf.
func (g *Game) TakeEvents() []Event {
	events := g.events
	g.events = nil
	return events
}

// View ist das Spiel, wie es ein bestimmter Spieler sehen darf. Zeiten sind
// Millisekunden seit 1970 nach der Uhr des Servers, 0 heißt "nicht gesetzt".
type View struct {
	Now     int64      `json:"now"`
	StartAt int64      `json:"startAt"`
	StepMs  int64      `json:"stepMs"`
	Refill  int64      `json:"refillMs"`
	Shield  int64      `json:"shieldMs"`
	Lap     int        `json:"lap"`
	Seats   []SeatView `json:"seats"`
	You     int        `json:"you"` // -1 für Zuschauer
	Hand    []CardView `json:"hand"`
	Draw    int        `json:"draw"` // Karten im eigenen Stapel
	Last    Kind       `json:"last"` // eigene zuletzt gespielte Karte, für Echo
	Traps   []TrapView `json:"traps"`
	Winner  int        `json:"winner"`
	Ranking []int      `json:"ranking"` // Plätze vom Ersten zum Letzten, erst am Ende
}

type SeatView struct {
	ID       string              `json:"id"`
	Start    int                 `json:"start"` // Startfeld auf der Rundstrecke
	Auto     bool                `json:"auto"`
	Figures  [Figures]FigureView `json:"figures"`
	Cards    int                 `json:"cards"`
	Locked   int64               `json:"lockedUntil"`
	RefillAt int64               `json:"refillAt"`
	Captures int                 `json:"captures"`
	Played   int                 `json:"played"`
}

type FigureView struct {
	Pos         int   `json:"pos"`
	To          int   `json:"to"`     // Ziel, solange sie läuft, sonst wie Pos
	WalkAt      int64 `json:"walkAt"` // Beginn des Laufs
	ShieldUntil int64 `json:"shieldUntil"`
}

type TrapView struct {
	Field int `json:"field"` // Feld der Rundstrecke
	Owner int `json:"owner"`
}

type CardView struct {
	ID          int   `json:"id"`
	Kind        Kind  `json:"kind"`
	From        int   `json:"from"` // Besitzer, bei gestohlenen Karten ein anderer Platz
	LockedUntil int64 `json:"lockedUntil"`
}

func (g *Game) View(you int) View {
	v := View{
		Now: g.now.UnixMilli(), StartAt: g.startAt.UnixMilli(),
		StepMs: g.cfg.Step.Milliseconds(), Refill: g.cfg.Refill.Milliseconds(),
		Shield: g.cfg.Shield.Milliseconds(),
		Lap:    lap, You: you, Winner: g.winner,
		Hand: []CardView{}, Traps: []TrapView{}, Ranking: []int{},
	}
	for i, s := range g.seats {
		sv := SeatView{
			ID: s.ID, Start: startField(i, len(g.seats)), Auto: s.Auto, Cards: len(s.hand),
			RefillAt: millis(s.refillAt), Captures: s.captures, Played: s.played,
		}
		for i, f := range s.figures {
			sv.Figures[i] = FigureView{Pos: f.pos, To: f.pos, ShieldUntil: g.upcoming(f.shieldUntil)}
			if f.walk != nil {
				sv.Figures[i].To, sv.Figures[i].WalkAt = f.walk.to, millis(f.walk.start)
			}
		}
		for _, c := range s.hand {
			sv.Locked = max(sv.Locked, g.upcoming(c.lockedUntil))
		}
		v.Seats = append(v.Seats, sv)
	}
	if you >= 0 {
		for _, c := range g.seats[you].hand {
			v.Hand = append(v.Hand, CardView{ID: c.id, Kind: c.kind, From: c.owner, LockedUntil: g.upcoming(c.lockedUntil)})
		}
		v.Draw = len(g.seats[you].draw)
		v.Last = g.seats[you].last
	}
	for _, t := range g.traps {
		v.Traps = append(v.Traps, TrapView{Field: t.field, Owner: t.owner})
	}
	if g.Over() {
		v.Ranking = g.ranking()
	}
	return v
}

// ranking: erst die Figuren im Ziel, dann wie weit die übrigen gekommen sind.
func (g *Game) ranking() []int {
	progress := func(seat int) int {
		sum := g.goals(seat) * 1000
		for _, f := range g.seats[seat].figures {
			sum += f.pos - Home
		}
		return sum
	}
	order := make([]int, len(g.seats))
	for i := range order {
		order[i] = i
	}
	slices.SortStableFunc(order, func(a, b int) int { return cmp.Compare(progress(b), progress(a)) })
	return order
}

func millis(t time.Time) int64 {
	if t.IsZero() {
		return 0
	}
	return t.UnixMilli()
}

// upcoming lässt Abgelaufenes weg.
func (g *Game) upcoming(t time.Time) int64 {
	if !t.After(g.now) {
		return 0
	}
	return t.UnixMilli()
}
