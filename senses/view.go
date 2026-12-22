package senses

import "time"

// View ist, was ein Platz sieht. Die gesuchte Farbe gibt es nur, solange sie gezeigt
// wird und bei der Auflösung, fremde Farben erst bei der Auflösung.
type View struct {
	Kind        string     `json:"kind"` // "senses", damit der Client es von Card Ludo unterscheidet
	Now         int64      `json:"now"`
	StartAt     int64      `json:"startAt"`
	Category    Category   `json:"category"`   // der laufenden Runde
	Categories  []Category `json:"categories"` // alle der Reihe nach
	PerCategory int        `json:"perCategory"`
	Round       int        `json:"round"`
	Rounds      int        `json:"rounds"`
	Phase       Phase      `json:"phase"`
	Until       int64      `json:"until"`
	GuessMs     int64      `json:"guessMs"`
	ShowMs      int64      `json:"showMs"`
	Sound       string     `json:"sound,omitempty"` // Rhythmus: welcher Klang
	Beats       int        `json:"beats,omitempty"` // Rhythmus: wie viele Klänge
	Shape       string     `json:"shape,omitempty"` // Formen: welche Form
	Target      *Answer    `json:"target,omitempty"`
	Targets     []Answer   `json:"targets"` // gesuchte Farben der fertigen Runden
	You         int        `json:"you"`
	Start       *Answer    `json:"start,omitempty"` // eigene Ausgangsfarbe der Runde
	Guess       *Answer    `json:"guess,omitempty"` // eigene Farbe, etwa nach dem Neuladen
	Seats       []SeatView `json:"seats"`
	Winner      int        `json:"winner"`
}

type SeatView struct {
	ID      string   `json:"id"`
	Auto    bool     `json:"auto"`
	Locked  bool     `json:"locked"`
	Points  []int    `json:"points"`            // je fertige Runde
	Guesses []Answer `json:"guesses,omitempty"` // je fertige Runde
}

func (g *Game) View(you int) View {
	cat := g.categoryOf(g.round)
	v := View{
		Kind: "senses", Now: g.now.UnixMilli(), StartAt: g.start.UnixMilli(),
		Category: cat, Categories: append([]Category(nil), g.categories...), PerCategory: g.perCategory,
		Round: g.round, Rounds: g.rounds(), Phase: g.phase, Until: g.until.UnixMilli(),
		GuessMs: GuessTime.Milliseconds(), ShowMs: g.show.Milliseconds(), You: you, Winner: g.Winner(),
	}
	if cat == Rhythm && g.phase != Done {
		v.Sound, v.Beats = g.target.Sound, len(g.target.Taps)
	}
	if cat == Shape && g.phase != Done {
		v.Shape = g.target.Shape
	}
	if g.phase == Show || g.phase == Reveal {
		t := g.target
		v.Target = &t
	}
	if you >= 0 && you < len(g.seats) && (g.phase == Guess || g.phase == Show || g.phase == Ready) {
		s := g.seats[you]
		v.Start, v.Guess = &s.start, &s.guess
	}
	for _, s := range g.seats {
		v.Seats = append(v.Seats, SeatView{ID: s.ID, Auto: s.Auto, Locked: s.locked, Points: append([]int{}, s.points...)})
	}
	g.fillHistory(&v)
	return v
}

// fillHistory: Farben vergangener Runden. Die laufende Runde zählt erst, wenn sie
// aufgelöst ist.
func (g *Game) fillHistory(v *View) {
	v.Targets = append([]Answer{}, g.history...)
	for i, s := range g.seats {
		v.Seats[i].Guesses = append([]Answer{}, s.guesses...)
	}
}

// Since: für Zeitangaben an die Bots
func (g *Game) Since() time.Duration { return g.now.Sub(g.start) }
