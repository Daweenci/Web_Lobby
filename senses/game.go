// Package senses enthält die Regeln von Sense Check: Zehn Aufgaben, je zwei aus einer
// Kategorie, prüfen die Sinne. Farben, Töne, Rhythmus, Formen (Position und Größe im
// 2D-Raum) und Zeitgefühl (einen weichen Ton ebenso lang gedrückt halten).
//
// Wie das Paket game kennt es weder Lobby noch Verbindungen. Die Zeit kommt von außen
// (Advance), so lässt es sich ohne Warten testen.
package senses

import (
	"errors"
	"math"
	"math/rand"
	"time"
)

const (
	MinSeats = 2
	MaxSeats = 8
)

// Wie lange jeder Abschnitt einer Runde dauert. Variablen für die Tests.
var (
	ReadyTime  = 3 * time.Second  // "Runde 2 von 6", gleich kommt die Aufgabe
	ShowTime   = 5 * time.Second  // die Farbe ist zu sehen, der Ton zu hören (Rhythmus: so lang wie die Folge)
	GuessTime  = 20 * time.Second // nachstellen, endet früher, wenn alle fertig sind
	RevealTime = 6 * time.Second  // alle Farben nebeneinander, die Punkte
)

type Category string

const (
	Colors Category = "colors"
	Tones  Category = "tones"
	Rhythm Category = "rhythm"
	Shape  Category = "shape"
	Time   Category = "time"
)

// Die Kategorien der Reihe nach, je PerCategory Runden
var Categories = []Category{Colors, Tones, Rhythm, Shape, Time}

const (
	PerCategory = 2
	Rounds      = 5 * PerCategory
)

func categoryOf(round int) Category { return Categories[min(round/PerCategory, len(Categories)-1)] }

type Phase string

const (
	Ready  Phase = "ready"
	Show   Phase = "show"
	Guess  Phase = "guess"
	Reveal Phase = "reveal"
	Done   Phase = "done"
)

var (
	ErrNotNow = errors.New("You can't change your answer right now")
	ErrLocked = errors.New("You already locked in your answer")
)

type Seat struct {
	ID    string
	Auto  bool // ein Bot, oder der Computer spielt für jemanden, der weg ist
	Skill int  // 1 bis 5, nur für Bots
}

type seat struct {
	Seat
	start   Answer // zufällige Ausgangsfarbe der Runde
	guess   Answer
	locked  bool
	lockAt  time.Time // wann der Computer festlegt
	points  []int     // je Runde
	guesses []Answer  // je Runde
}

type Game struct {
	seats   []seat
	rng     *rand.Rand
	now     time.Time
	start   time.Time
	round   int // 0 bis Rounds-1
	phase   Phase
	until   time.Time     // Ende des Abschnitts
	show    time.Duration // wie lange die Aufgabe zu sehen oder zu hören ist
	target  Answer
	history []Answer // gesuchte Farben der aufgelösten Runden
	rhythms [][]int  // Notenlängen der bisherigen Rhythmen, damit keiner zweimal kommt
	dirty   bool     // für alle sichtbar etwas geändert
}

func New(seats []Seat, rng *rand.Rand, now time.Time) *Game {
	g := &Game{rng: rng, now: now, start: now}
	for _, s := range seats {
		g.seats = append(g.seats, seat{Seat: s})
	}
	g.begin(0)
	return g
}

func (g *Game) begin(round int) {
	g.round = round
	g.phase, g.until = Ready, g.now.Add(ReadyTime)
	cat := categoryOf(round)
	g.show = ShowTime
	switch cat {
	case Tones:
		g.target = g.randomTone()
	case Rhythm:
		g.target = g.randomRhythm(round)
		g.show = rhythmShow(g.target)
	case Shape:
		g.target = g.randomShape(round)
	case Time:
		g.target = g.randomTime()
		g.show = timeShow(g.target)
	default:
		g.target = g.randomTarget()
	}
	for i := range g.seats {
		s := &g.seats[i]
		s.start = Answer{H: g.rng.Float64() * 360, S: 100, V: 100} // die volle Farbe, nur der Farbton ist zufällig
		switch cat {
		case Tones:
			s.start = Answer{Hz: LowHz * math.Pow(2, 4*g.rng.Float64())}
		case Rhythm:
			s.start = Answer{}
		case Shape:
			s.start = Answer{Shape: g.target.Shape, X: 0, Y: 0, Scale: 1}
		case Time:
			s.start = Answer{}
		}
		s.guess, s.locked, s.lockAt = s.start, false, time.Time{}
	}
	g.dirty = true
}

// MinHueGap: so weit liegen die Farbtöne eines Spiels mindestens auseinander (Grad),
// damit nicht zweimal Blau kommt. Blau und Blauviolett sind dann schon verschieden.
const MinHueGap = 50

// randomTarget: Der Farbton ist gleichverteilt, aber mit Abstand zu den bisherigen.
// Sättigung und Helligkeit folgen je einer Kurve, damit nicht ständig fast graue, fast
// schwarze oder grelle Farben kommen.
func (g *Game) randomTarget() Answer {
	h := g.rng.Float64() * 360
	for g.tooClose(Colors, func(a Answer) bool { return hueGap(a.H, h) < MinHueGap }) {
		h = g.rng.Float64() * 360
	}
	return Answer{H: h, S: 100 * g.draw(fullishCurve), V: 100 * g.draw(fullishCurve)}
}

// hueGap: Abstand zweier Farbtöne auf dem Farbkreis, 0 bis 180
func hueGap(a, b float64) float64 {
	d := math.Mod(math.Abs(a-b), 360)
	return min(d, 360-d)
}

// tooClose: ob eine Aufgabe derselben Kategorie aus diesem Spiel zu nah dran ist
func (g *Game) tooClose(cat Category, near func(Answer) bool) bool {
	for i, a := range g.history {
		if categoryOf(i) == cat && near(a) {
			return true
		}
	}
	return false
}

// Wahrscheinlichkeit über 0 bis 1, Stützpunkte dazwischen linear verbunden
type curve [][2]float64

// Für Sättigung und Helligkeit: selten blass oder fast schwarz, am häufigsten kräftig,
// ganz am Anschlag wieder etwas seltener
var fullishCurve = curve{{0, 0}, {0.15, 0.05}, {0.3, 0.13}, {0.42, 0.32}, {0.55, 0.92}, {0.62, 1}, {0.8, 1}, {0.88, 0.88}, {1, 0.6}}

func (c curve) at(x float64) float64 {
	for i := 1; i < len(c); i++ {
		if x <= c[i][0] {
			a, b := c[i-1], c[i]
			return a[1] + (b[1]-a[1])*(x-a[0])/(b[0]-a[0])
		}
	}
	return c[len(c)-1][1]
}

// draw würfelt einen Wert nach der Kurve (Verwerfungsmethode, die Kurve reicht bis 1)
func (g *Game) draw(c curve) float64 {
	for {
		if x := g.rng.Float64(); g.rng.Float64() < c.at(x) {
			return x
		}
	}
}

func (g *Game) Over() bool { return g.phase == Done }

func (g *Game) SeatOf(id string) int {
	for i, s := range g.seats {
		if s.ID == id {
			return i
		}
	}
	return -1
}

// SetAuto: Wer weg ist, für den legt der Computer eine Farbe fest.
func (g *Game) SetAuto(seat int, auto bool) {
	s := &g.seats[seat]
	s.Auto = auto
	if auto && g.phase == Guess && !s.locked {
		g.planBot(seat)
	}
	g.dirty = true
}

// SetGuess merkt sich die Farbe auf den Reglern. Was beim Ablauf der Zeit eingestellt
// ist, zählt, auch ohne Festlegen.
func (g *Game) SetGuess(seat int, c Answer, lock bool, now time.Time) error {
	g.Advance(now)
	if g.phase != Guess {
		return ErrNotNow
	}
	s := &g.seats[seat]
	if s.locked {
		return ErrLocked
	}
	s.guess = c.clamp(categoryOf(g.round), g.target)
	if lock {
		s.locked = true
		g.dirty = true
		g.maybeAllLocked()
	}
	return nil
}

func (g *Game) maybeAllLocked() {
	for _, s := range g.seats {
		if !s.locked {
			return
		}
	}
	g.reveal()
}

// Wie genau und wie schnell die Bots sind, je Spielstärke:
// 1 = schwach (~60), 2 = locker (~73), 3 = guter Mensch (~85), 4 = stark (~93), 5 = Cheater (~97)
var botNoise = [5]struct {
	hue, sat, light float64          // Streuung bei Farben
	cents           float64          // Streuung bei Tönen
	ms              float64          // Streuung je Klopfer beim Rhythmus
	pos, scaleLog   float64          // Streuung bei Formen (Zentrum, Größe in log2)
	timeLog         float64          // Streuung bei Zeitgefühl (in log2)
	lock            [2]time.Duration // legt zwischen diesen Zeiten fest
}{
	{20, 16, 12, 340, 178, 0.28, 0.42, 0.30, [2]time.Duration{12 * time.Second, 18 * time.Second}},
	{12, 10, 7.5, 215, 110, 0.17, 0.25, 0.19, [2]time.Duration{10 * time.Second, 16 * time.Second}},
	{6, 5, 4, 120, 58, 0.09, 0.13, 0.11, [2]time.Duration{7 * time.Second, 14 * time.Second}},
	{3, 3, 2, 60, 28, 0.045, 0.06, 0.055, [2]time.Duration{5 * time.Second, 10 * time.Second}},
	{1.4, 1.3, 1.0, 28, 12, 0.020, 0.028, 0.024, [2]time.Duration{2 * time.Second, 5 * time.Second}},
}

// botSpread: radial gestreuter Fehler mit Vorzeichen für 1D-Aufgaben (Töne, Zeit).
// Verhindert, dass eine 1D-Glockenkurve ständig Punktlandungen nahe 0 (100/100) würfelt,
// während der typische Abstand weiter exakt der Spielstärke entspricht.
func (g *Game) botSpread(sigma float64) float64 {
	r := math.Hypot(g.rng.NormFloat64(), g.rng.NormFloat64()) / 1.57
	if g.rng.Intn(2) == 0 {
		return -r * sigma
	}
	return r * sigma
}

func (g *Game) planBot(i int) {
	s := &g.seats[i]
	n := botNoise[min(max(s.Skill, 1), 5)-1]
	if s.Skill == 0 {
		n = botNoise[2]
	}
	cat := categoryOf(g.round)
	s.guess = Answer{
		H: g.target.H + g.rng.NormFloat64()*n.hue,
		S: g.target.S + g.rng.NormFloat64()*n.sat,
		V: g.target.V + g.rng.NormFloat64()*n.light,
	}.clamp(cat, g.target)
	switch cat {
	case Tones:
		s.guess = Answer{Hz: g.target.Hz * math.Pow(2, g.botSpread(n.cents)/1200)}.clamp(cat, g.target)
	case Rhythm:
		// Jeder Abstand mit eigenem Fehler, vom eigenen vorigen Klopfer aus
		taps := []int{0}
		for i := 1; i < len(g.target.Taps); i++ {
			gap := g.target.Taps[i] - g.target.Taps[i-1]
			taps = append(taps, taps[i-1]+max(0, gap+int(g.rng.NormFloat64()*n.ms)))
		}
		s.guess = Answer{Taps: taps}.clamp(cat, g.target)
	case Shape:
		s.guess = Answer{
			Shape: g.target.Shape,
			X:     g.target.X + g.rng.NormFloat64()*n.pos,
			Y:     g.target.Y + g.rng.NormFloat64()*n.pos,
			Scale: g.target.Scale * math.Pow(2, g.rng.NormFloat64()*n.scaleLog),
		}.clamp(cat, g.target)
	case Time:
		ms := int(math.Round(float64(g.target.Ms) * math.Pow(2, g.botSpread(n.timeLog))))
		s.guess = Answer{Ms: max(100, ms)}.clamp(cat, g.target)
	}
	s.lockAt = g.now.Add(n.lock[0] + time.Duration(g.rng.Int63n(int64(n.lock[1]-n.lock[0]))))
}

func (g *Game) reveal() {
	for i := range g.seats {
		s := &g.seats[i]
		s.locked = true
		s.points = append(s.points, points(categoryOf(g.round), g.target, s.guess))
		s.guesses = append(s.guesses, s.guess)
	}
	g.history = append(g.history, g.target)
	g.phase, g.until = Reveal, g.now.Add(RevealTime)
	g.dirty = true
}

// NextEvent: wann sich als Nächstes von selbst etwas tut
func (g *Game) NextEvent() (time.Time, bool) {
	if g.phase == Done {
		return time.Time{}, false
	}
	next := g.until
	if g.phase == Guess {
		for _, s := range g.seats {
			if s.Auto && !s.locked && s.lockAt.Before(next) {
				next = s.lockAt
			}
		}
	}
	return next, true
}

func (g *Game) Advance(now time.Time) {
	for g.phase != Done {
		next, _ := g.NextEvent()
		if now.Before(next) {
			break
		}
		g.now = next
		g.step()
	}
	if now.After(g.now) {
		g.now = now
	}
}

func (g *Game) step() {
	if g.phase == Guess && g.now.Before(g.until) {
		// ein Bot legt fest
		for i := range g.seats {
			if s := &g.seats[i]; s.Auto && !s.locked && !s.lockAt.After(g.now) {
				s.locked = true
				g.dirty = true
			}
		}
		g.maybeAllLocked()
		return
	}
	switch g.phase {
	case Ready:
		g.phase, g.until = Show, g.now.Add(g.show)
	case Show:
		g.phase, g.until = Guess, g.now.Add(GuessTime)
		for i, s := range g.seats {
			if s.Auto {
				g.planBot(i)
			}
		}
	case Guess:
		g.reveal()
	case Reveal:
		if g.round+1 < Rounds {
			g.begin(g.round + 1)
		} else {
			g.phase = Done
		}
	}
	g.dirty = true
}

// TakeChanged: ob sich seit dem letzten Mal etwas für alle Sichtbares geändert hat
func (g *Game) TakeChanged() bool {
	d := g.dirty
	g.dirty = false
	return d
}

// Winner: der Platz mit den meisten Punkten, bei Gleichstand der mit der besten
// einzelnen Runde. -1, solange gespielt wird.
func (g *Game) Winner() int {
	if g.phase != Done {
		return -1
	}
	best := -1
	for i, s := range g.seats {
		if best < 0 || better(s.points, g.seats[best].points) {
			best = i
		}
	}
	return best
}

func total(p []int) int {
	n := 0
	for _, v := range p {
		n += v
	}
	return n
}

func better(a, b []int) bool {
	if total(a) != total(b) {
		return total(a) > total(b)
	}
	top := func(p []int) int {
		m := 0
		for _, v := range p {
			m = max(m, v)
		}
		return m
	}
	return top(a) > top(b)
}

// Points: Punkte je Platz und Runde, für die Erinnerung der Bots
func (g *Game) Points(seat int) []int { return append([]int(nil), g.seats[seat].points...) }

// Phase und Runde, für die Bots im Chat
func (g *Game) Stage() (round int, phase Phase) { return g.round, g.phase }
