package game

import (
	"slices"
	"time"
)

// Der Chaos-Stapel kommt, sobald die Hälfte aller Figuren im Ziel ist oder jemand drei
// drin hat. Danach wird alle paar Sekunden ein Event gezogen, immer nur eins auf einmal.
// Gezogene Events sind weg, erst wenn alle dran waren, wird neu gemischt.

const (
	Nuke      Kind = "nuke"
	Fog       Kind = "fog"
	Train     Kind = "train"
	TrapRain  Kind = "trapRain"
	Tornado   Kind = "tornado"
	Chest     Kind = "chest"
	Crown     Kind = "crown"
	Quickdraw Kind = "quickdraw"
	Potato    Kind = "potato"

	// Bonuskarten gibt es nur aus Events, sie liegen neben der Hand
	GoldenJoker Kind = "goldenJoker"
	SuperShield Kind = "superShield"
	MiniBomb    Kind = "miniBomb"
	Swap        Kind = "swap"
	BigStop     Kind = "bigStop"
)

var (
	chaosEvents = []Kind{Nuke, Fog, Train, TrapRain, Tornado, Chest, Crown, Quickdraw, Potato}
	bonuses     = []Kind{GoldenJoker, SuperShield, MiniBomb, Swap, BigStop}
)

// Zeiten wie auf der Testseite (client/src/lab/chaos.ts)
const (
	chaosArrival = 1400 * time.Millisecond // die Karten fliegen auf den Stapel, danach liegt er
	chaosFirst   = 3 * time.Second         // die erste Karte kommt kurz nach der Landung
	chaosGap     = 10 * time.Second
	chaosReveal  = 3200 * time.Millisecond // Spiel steht: Karte fliegt vom Stapel, wird groß gezeigt, ab in die Leiste

	nukeTime      = 10 * time.Second
	nukeAfter     = 2 * time.Second
	fogTime       = 15 * time.Second
	fogFade       = 900 * time.Millisecond
	trainWait     = 5 * time.Second
	trainRide     = 3 * time.Second
	trainGone     = 900 * time.Millisecond
	rainEvery     = 3 * time.Second
	rainCount     = 5 // Schauer
	rainBatch     = 2 // Fallen je Schauer
	rainShadow    = 3 * time.Second
	tornadoWarn   = 3 * time.Second
	tornadoSpin   = 1400 * time.Millisecond
	tornadoPlace  = 2000 * time.Millisecond
	tornadoCalm   = 600 * time.Millisecond
	tornadoSettle = 1100 * time.Millisecond // so lange vor dem Sturm bleiben Laufende stehen
	chestPlace    = 1100 * time.Millisecond // das X wird gemalt
	chestOpen     = 1600 * time.Millisecond // Münzen fliegen, dann ist die Truhe weg
	crownTime     = 20 * time.Second
	quickTime     = 15 * time.Second
	potatoTime    = 15 * time.Second

	superShieldTime = 15 * time.Second
	miniBombFuse    = 3 * time.Second
	bigStopTime     = 6 * time.Second

	maxBonus   = 1 // eine neue ersetzt die alte, die Karten sind stark
	blastSize  = 2 // so viele Felder davor und dahinter erwischt eine Explosion
	fogSight   = 2
	rideFields = lap / 4 // eine Fahrt geht bis zur nächsten Station
	neutral    = -1      // Besitzer von Fallen aus dem Fallenregen
)

type spot struct{ seat, fig int }

type rider struct {
	spot
	exit int // Index der Station, an der ausgestiegen wird
}

type trainState struct {
	stations []int
	leg      int
	state    string // wait, ride, gone
	since    time.Time
	ms       time.Duration
	riders   []rider
	used     []int // jeder Spieler fährt nur einmal
}

type drop struct {
	id    int
	field int
	at    time.Time
}

type swirled struct {
	spot       // fig -1: eine Falle
	owner      int
	from, to   int // Felder, to -1 bis zum Neuverteilen
	trapBefore bool
}

type tornadoState struct {
	phase   string // warn, spin, place, calm
	since   time.Time
	ms      time.Duration
	targets []swirled
}

type holder struct {
	spot
	until time.Time
	total time.Duration
	hop   int
}

type bomb struct {
	id    int
	field int
	at    time.Time
}

type gold struct {
	id int
	spot
	until time.Time
	total time.Duration
}

type chaos struct {
	arrived  bool
	arriveAt time.Time
	testAt   time.Time // nur zum Ausprobieren: der Stapel kommt zu dieser Zeit
	pile     []Kind
	nextAt   time.Time // nächstes Ziehen
	gapFrom  time.Time

	shown  Kind // Karte, die gerade aufgedeckt wird
	showAt time.Time

	active Kind
	until  time.Time // für die Leiste
	total  time.Duration
	stepAt time.Time // nächster Schritt des laufenden Events
	step   func()

	nukeHalf int
	nukeAt   time.Time
	nukeBoom bool
	fog      bool
	fogFade  bool
	train    *trainState
	drops    []drop
	tornado  *tornadoState
	chest    *holder   // spot.seat ist hier das Feld. Sie bleibt liegen, bis sie jemand öffnet
	chestOff bool      // schon geöffnet
	chestEnd time.Time // dann verschwindet die geöffnete Truhe
	crown    *holder
	potato   *holder
	quick    bool
	bombs    []bomb
	golds    []gold
	nextID   int
}

func (c *chaos) id() int {
	c.nextID++
	return c.nextID
}

func (c *chaos) after(at time.Time, d time.Duration, f func()) {
	c.stepAt, c.step = at.Add(d), f
}

// ---------- Ankunft, Ziehen, Pause ----------

// checkArrival läuft nach jedem Ziel.
func (g *Game) checkArrival() {
	c := &g.chaos
	if c.arrived {
		return
	}
	total, most := 0, 0
	for i := range g.seats {
		total += g.goals(i)
		most = max(most, g.goals(i))
	}
	if 2*total < Figures*len(g.seats) && most < 3 {
		return
	}
	g.ChaosNow()
}

// ChaosAt bringt den Stapel kurz nach dem Countdown ins Spiel, zum Ausprobieren (CHAOS_NOW=1).
func (g *Game) ChaosAt(d time.Duration) {
	g.chaos.testAt = g.startAt.Add(d)
}

// ChaosNow bringt den Stapel sofort ins Spiel.
func (g *Game) ChaosNow() {
	c := &g.chaos
	if c.arrived {
		return
	}
	c.testAt = time.Time{}
	c.arrived, c.arriveAt = true, g.now
	c.pile = g.shuffled(chaosEvents)
	c.gapFrom, c.nextAt = g.now.Add(chaosArrival), g.now.Add(chaosArrival+chaosFirst)
	g.emit(Event{Type: EventChaosArrive})
}

func (g *Game) shuffled(kinds []Kind) []Kind {
	out := slices.Clone(kinds)
	g.rng.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	return out
}

func (g *Game) drawChaos() {
	c := &g.chaos
	if len(c.pile) == 0 {
		c.pile = g.shuffled(chaosEvents)
	}
	kind := c.pile[0]
	c.pile = c.pile[1:]
	c.nextAt, c.gapFrom = time.Time{}, time.Time{}
	c.shown, c.showAt = kind, g.now
	g.emit(Event{Type: EventChaosDraw, Card: kind})
	// Solange die Karte groß gezeigt wird, steht das Spiel. Danach beginnt sie sofort.
	g.freezeFor(chaosReveal, func() {
		c.shown = ""
		g.beginChaos(kind)
		// Ohne Ereignis ginge der neue Stand erst mit dem nächsten Zug hinaus
		g.emit(Event{Type: EventChaosStart, Card: kind})
	})
}

// banner zeigt das laufende Event oben an.
func (g *Game) banner(kind Kind, d time.Duration) {
	c := &g.chaos
	c.active, c.until, c.total = kind, g.now.Add(d), d
}

// endChaos räumt das laufende Event ab und startet die Pause bis zum nächsten.
func (g *Game) endChaos() {
	c := &g.chaos
	kind := c.active
	c.active, c.until, c.stepAt, c.step = "", time.Time{}, time.Time{}, nil
	c.nukeAt, c.nukeBoom, c.fog, c.fogFade, c.quick = time.Time{}, false, false, false, false
	if c.train != nil {
		// Wer noch drinsitzt, steigt dort aus, wo der Zug gerade ist
		train := c.train
		c.train = nil
		for _, r := range train.riders {
			g.release(r.spot)
		}
	}
	if c.tornado != nil {
		tornado := c.tornado
		c.tornado = nil
		for _, t := range tornado.targets {
			if t.fig >= 0 {
				g.release(t.spot)
			}
		}
	}
	c.crown, c.potato = nil, nil
	c.gapFrom, c.nextAt = g.now, g.now.Add(chaosGap)
	g.emit(Event{Type: EventChaosEnd, Card: kind})
}

// fizzle: das Event findet nichts, womit es etwas anfangen kann
func (g *Game) fizzle(kind Kind) {
	g.chaos.active = kind
	g.emit(Event{Type: EventChaosFizzle, Card: kind})
	g.endChaos()
}

func (g *Game) beginChaos(kind Kind) {
	c := &g.chaos
	switch kind {
	case Nuke:
		c.nukeHalf, c.nukeAt = g.rng.Intn(4), g.now.Add(nukeTime)
		g.banner(Nuke, nukeTime)
		c.after(g.now, nukeTime, func() {
			c.nukeBoom = true
			g.emit(Event{Type: EventNukeBoom, Seat: -1, Victim: -1, To: c.nukeHalf})
			c.after(g.now, 250*time.Millisecond, func() {
				var hit []spot
				for _, s := range g.onTrack() {
					if inHalf(g.figField(s), c.nukeHalf) && !g.shielded(g.fig(s)) {
						hit = append(hit, s)
					}
				}
				g.blowUp(hit)
				c.after(g.now, nukeAfter, g.endChaos)
			})
		})
	case Fog:
		c.fog = true
		g.banner(Fog, fogTime)
		c.after(g.now, fogTime, func() {
			c.fogFade = true
			c.after(g.now, fogFade, g.endChaos)
		})
	case Train:
		g.startTrain()
	case TrapRain:
		g.banner(TrapRain, rainEvery*rainCount)
		g.rain(0)
	case Tornado:
		// Die Leiste läuft genau so lange wie der ganze Sturm
		g.banner(Tornado, tornadoWarn+tornadoSpin+tornadoPlace+tornadoCalm+200*time.Millisecond)
		c.tornado = &tornadoState{phase: "warn", since: g.now, ms: tornadoWarn}
		c.after(g.now, tornadoWarn-tornadoSettle, g.tornadoSettle)
	case Chest:
		g.startChest()
	case Crown:
		g.startCrown()
	case Quickdraw:
		c.quick = true
		g.banner(Quickdraw, quickTime)
		c.after(g.now, quickTime, g.endChaos)
	case Potato:
		g.startPotato()
	}
}

// chaosDue meldet die Termine des Stapels an nextDue.
func (g *Game) chaosDue(consider func(time.Time, func())) {
	c := &g.chaos
	for _, b := range c.bombs {
		consider(b.at, func() {
			c.bombs = slices.DeleteFunc(c.bombs, func(o bomb) bool { return o.id == b.id })
			g.explode(b.field, true)
		})
	}
	c.golds = slices.DeleteFunc(c.golds, func(gd gold) bool { return !gd.until.After(g.now) })
	if !c.arrived {
		if !c.testAt.IsZero() {
			consider(c.testAt, g.ChaosNow)
		}
		return
	}
	consider(c.nextAt, g.drawChaos)
	if c.step != nil {
		step := c.step
		consider(c.stepAt, func() {
			c.stepAt, c.step = time.Time{}, nil
			step()
		})
	}
	for _, d := range c.drops {
		consider(d.at, func() { g.dropLands(d) })
	}
	if c.chest != nil && c.chestOff {
		consider(c.chestEnd, func() { c.chest, c.chestOff = nil, false })
	}
	if c.potato == nil {
		return
	}
	// Vorbeiziehen an der Kartoffel: jedes Zwischenfeld eines Laufs
	for i, s := range g.seats {
		for f := range s.figures {
			w := s.figures[f].walk
			if w == nil || s.figures[f].pos+w.passed+1 >= w.to {
				continue
			}
			consider(w.start.Add(time.Duration(w.passed+1)*g.cfg.Step), func() { g.passStep(spot{i, f}) })
		}
	}
}
