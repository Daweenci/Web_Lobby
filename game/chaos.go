package game

import (
	"math"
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
	chaosReveal  = 2650 * time.Millisecond // Karte fliegt vom Stapel, dreht sich um, kurz lesen, ab in die Leiste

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
	c.after(g.now, chaosReveal, func() {
		c.shown = ""
		g.beginChaos(kind)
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

// ---------- Hilfen ----------

func (g *Game) fig(s spot) *figure { return &g.seats[s.seat].figures[s.fig] }

// figField ist das Feld, auf dem die Figur steht oder das sie beim Laufen gerade erreicht hat.
func (g *Game) figField(s spot) int {
	f := g.fig(s)
	if f.walk != nil {
		return g.field(s.seat, g.reached(f))
	}
	return g.field(s.seat, f.pos)
}

// onTrack listet alle Figuren auf der Rundstrecke, ob sie laufen oder stehen. Wer im
// Zug sitzt oder im Sturm fliegt, ist nicht dabei.
func (g *Game) onTrack() []spot {
	var out []spot
	for i, s := range g.seats {
		for f := range s.figures {
			if !s.figures[f].held && g.figField(spot{i, f}) >= 0 {
				out = append(out, spot{i, f})
			}
		}
	}
	return out
}

// posOf rechnet ein Feld in die Position eines Spielers um.
func (g *Game) posOf(seat, field int) int {
	return (field - startField(seat, len(g.seats)) + lap) % lap
}

func distance(a, b int) int {
	d := (a - b + lap) % lap
	return min(d, lap-d)
}

// inHalf: die Hälften des ungedrehten Bretts, 0 oben, 1 rechts, 2 unten, 3 links. Wie
// auf dem Client liegt die Mittelreihe in beiden Hälften.
func inHalf(field, half int) bool {
	quarter := [10][2]int{{0, 4}, {1, 4}, {2, 4}, {3, 4}, {4, 4}, {4, 3}, {4, 2}, {4, 1}, {4, 0}, {5, 0}}
	x, y := quarter[field%10][0], quarter[field%10][1]
	for range field / 10 {
		x, y = 10-y, x
	}
	return [4]bool{y <= 5, x >= 5, y >= 5, x <= 5}[half]
}

func isStation(field int) bool { return field%10 == 4 }

// free sagt, ob auf das Feld etwas fallen oder gelegt werden darf.
func (g *Game) free(field int) bool {
	c := &g.chaos
	if _, _, taken := g.standing(field); taken || g.trapAt(field) >= 0 || g.isStart(field) {
		return false
	}
	if c.train != nil && slices.Contains(c.train.stations, field) {
		return false
	}
	if c.chest != nil && c.chest.seat == field {
		return false
	}
	return !slices.ContainsFunc(c.drops, func(d drop) bool { return d.field == field })
}

// blowUp schickt Figuren ohne direkten Gegner heim: Nuke, Bombe, Kartoffel.
func (g *Game) blowUp(list []spot) {
	for _, s := range list {
		f := g.fig(s)
		from := f.pos
		if f.walk != nil {
			from = g.reached(f)
		}
		g.emit(Event{Type: EventBlown, Seat: s.seat, Victim: s.seat, Figure: s.fig, From: from, To: Home})
		*f = figure{pos: Home}
		g.lost(s, nil)
	}
}

// explode: alles bis blastSize Felder um das Feld, Schilde halten
func (g *Game) explode(field int, traps bool) {
	g.emit(Event{Type: EventBoom, Seat: -1, Victim: -1, To: field, Value: blastSize})
	if traps {
		g.traps = slices.DeleteFunc(g.traps, func(t trap) bool { return distance(t.field, field) <= blastSize })
	}
	var hit []spot
	for _, s := range g.onTrack() {
		if distance(g.figField(s), field) <= blastSize && !g.shielded(g.fig(s)) {
			hit = append(hit, s)
		}
	}
	g.blowUp(hit)
}

// lost: Eine Figur ist raus. by ist, wer sie direkt geschlagen hat, sonst nil.
func (g *Game) lost(s spot, by *spot) {
	c := &g.chaos
	if c.crown != nil && c.crown.spot == s {
		if by != nil {
			c.crown.spot = *by
			c.crown.hop++
			g.emit(Event{Type: EventCrownStolen, Seat: by.seat, Victim: s.seat, Figure: by.fig})
		} else {
			g.emit(Event{Type: EventCrownLost, Seat: s.seat, Victim: s.seat, Figure: s.fig})
			g.endChaos()
		}
	}
	if c.potato != nil && c.potato.spot == s {
		g.emit(Event{Type: EventPotatoLost, Seat: s.seat, Victim: s.seat, Figure: s.fig})
		g.endChaos()
	}
}

// landedChaos: was beim Ankommen noch passiert. exact heißt, die Figur ist genau dort
// gelandet, wo der Zug hinging, ohne Falle und ohne Zurückrutschen.
func (g *Game) landedChaos(s spot, exact bool) {
	c := &g.chaos
	f := g.fig(s)
	if f.pos >= lap {
		if c.crown != nil && c.crown.spot == s {
			g.award(s.seat, -1)
			g.endChaos()
		}
		if c.potato != nil && c.potato.spot == s {
			g.emit(Event{Type: EventPotatoLost, Seat: s.seat, Victim: s.seat, Figure: s.fig})
			g.endChaos()
		}
		return
	}
	field := g.field(s.seat, f.pos)
	if !exact || field < 0 {
		return
	}
	if c.chest != nil && !c.chestOff && c.chest.seat == field {
		c.chestOff, c.chestEnd = true, g.now.Add(chestOpen)
		g.emit(Event{Type: EventChestOpened, Seat: s.seat, Victim: s.seat, Figure: s.fig, To: field})
		g.award(s.seat, field)
	}
	if t := c.train; t != nil && t.state == "wait" && t.stations[t.leg] == field && !slices.Contains(t.used, s.seat) {
		// Die Fahrt geht ein Viertel weiter, am eigenen Ziel vorbei geht es nicht
		if f.pos+rideFields+1 >= lap {
			return
		}
		f.held = true
		t.riders = append(t.riders, rider{s, (t.leg + 1) % 4})
		t.used = append(t.used, s.seat)
		g.emit(Event{Type: EventBoarded, Seat: s.seat, Victim: s.seat, Figure: s.fig, From: f.pos, To: f.pos})
	}
}

// award gibt eine zufällige Bonuskarte. Ist der Platz voll, ersetzt sie die alte.
func (g *Game) award(seat, field int) {
	s := g.seats[seat]
	kind := bonuses[g.rng.Intn(len(bonuses))]
	c := &card{id: bonusIDs + g.chaos.id(), kind: kind, owner: seat}
	if len(s.bonus) >= maxBonus {
		s.bonus[maxBonus-1] = c
	} else {
		s.bonus = append(s.bonus, c)
	}
	g.emit(Event{Type: EventBonus, Seat: seat, Victim: seat, Card: kind, To: field})
}

const bonusIDs = 100_000 // weit weg von den Ids der normalen Karten

// ---------- Zug ----------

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

// ---------- Fallenregen ----------

func (g *Game) rain(i int) {
	c := &g.chaos
	if i == rainCount {
		c.after(g.now, max(0, rainShadow-rainEvery)+300*time.Millisecond, g.endChaos)
		return
	}
	for range rainBatch {
		var options []int
		for field := range lap {
			if g.free(field) {
				options = append(options, field)
			}
		}
		if len(options) == 0 {
			break
		}
		c.drops = append(c.drops, drop{id: c.id(), field: options[g.rng.Intn(len(options))], at: g.now.Add(rainShadow)})
	}
	c.after(g.now, rainEvery, func() { g.rain(i + 1) })
}

func (g *Game) dropLands(d drop) {
	c := &g.chaos
	c.drops = slices.DeleteFunc(c.drops, func(o drop) bool { return o.id == d.id })
	g.emit(Event{Type: EventPoof, Seat: -1, Victim: -1, Card: TrapRain, To: d.field})
	if g.trapAt(d.field) < 0 {
		g.traps = append(g.traps, trap{owner: neutral, field: d.field})
	}
}

// ---------- Tornado ----------

// Laufende Figuren beenden kurz vor dem Sturm den angefangenen Schritt. Das passiert
// noch in der Warnzeit, damit der Sturm immer gleich lang dauert.
func (g *Game) tornadoSettle() {
	for i, s := range g.seats {
		for f := range s.figures {
			fig := &s.figures[f]
			if fig.walk == nil || fig.held {
				continue
			}
			steps := int(math.Ceil(float64(g.now.Sub(fig.walk.start)) / float64(g.cfg.Step)))
			g.halt(i, f, min(fig.pos+max(steps, 0), fig.walk.to))
		}
	}
	g.chaos.after(g.now, tornadoSettle, g.tornadoSpin)
}

// Der Sturm saugt alle Figuren ohne Schild und alle Fallen ein
func (g *Game) tornadoSpin() {
	c := &g.chaos
	t := c.tornado
	t.targets = nil
	for _, s := range g.onTrack() {
		f := g.fig(s)
		if f.walk != nil || g.shielded(f) {
			continue
		}
		f.held = true
		t.targets = append(t.targets, swirled{spot: s, owner: s.seat, from: g.field(s.seat, f.pos), to: -1})
	}
	for _, tr := range g.traps {
		t.targets = append(t.targets, swirled{spot: spot{tr.owner, -1}, owner: tr.owner, from: tr.field, to: -1, trapBefore: true})
	}
	t.phase, t.since, t.ms = "spin", g.now, tornadoSpin
	g.emit(Event{Type: EventTornado})
	c.after(g.now, tornadoSpin, g.tornadoPlace)
}

// Alles bekommt ein anderes der eingesammelten Felder. Wer inzwischen dort steht,
// bleibt stehen, das Neue rutscht dann zurück auf das nächste freie Feld.
func (g *Game) tornadoPlace() {
	c := &g.chaos
	t := c.tornado
	places := make([]int, len(t.targets))
	for i, x := range t.targets {
		places[i] = x.from
	}
	g.rng.Shuffle(len(places), func(i, j int) { places[i], places[j] = places[j], places[i] })
	var moved []int
	for i, tr := range t.targets {
		if tr.fig < 0 {
			continue
		}
		field := places[i]
		for range lap {
			if _, _, taken := g.standing(field); !taken && !slices.Contains(moved, field) {
				break
			}
			field = (field + lap - 1) % lap
		}
		moved = append(moved, field)
		t.targets[i].to = field
		g.fig(tr.spot).pos = g.posOf(tr.seat, field)
	}
	// Fallen: die alten weg, die eingesammelten auf die neuen Felder
	g.traps = slices.DeleteFunc(g.traps, func(tr trap) bool {
		return slices.ContainsFunc(t.targets, func(x swirled) bool { return x.fig < 0 && x.from == tr.field })
	})
	for i, tr := range t.targets {
		if tr.fig >= 0 {
			continue
		}
		t.targets[i].to = places[i]
		if g.trapAt(places[i]) < 0 {
			g.traps = append(g.traps, trap{owner: tr.owner, field: places[i]})
		}
	}
	t.phase, t.since, t.ms = "place", g.now, tornadoPlace
	g.emit(Event{Type: EventTornado})
	c.after(g.now, tornadoPlace+100*time.Millisecond, func() {
		for _, tr := range t.targets {
			if tr.fig >= 0 {
				g.release(tr.spot)
			}
		}
		t.phase, t.since, t.ms = "calm", g.now, tornadoCalm
		g.emit(Event{Type: EventTornado})
		c.after(g.now, tornadoCalm+100*time.Millisecond, g.endChaos)
	})
}

// ---------- Truhe ----------

// chestScores bewertet die Felder: eins, das alle ungefähr gleich gut erreichen. Es
// zählt die beste Figur jedes Spielers auf der Bahn.
func (g *Game) chestScores() map[int]float64 {
	scores := map[int]float64{}
	var players []int
	for i, s := range g.seats {
		for _, f := range s.figures {
			if g.field(i, f.pos) >= 0 {
				players = append(players, i)
				break
			}
		}
	}
	if len(players) == 0 {
		return scores
	}
	for field := range lap {
		if !g.free(field) || station(field) {
			continue // auf einer Station ginge die Truhe beim nächsten Zug kaputt
		}
		lo, hi, sum := 1.0, 0.0, 0.0
		for _, i := range players {
			best := 0.0
			for _, f := range g.seats[i].figures {
				if g.field(i, f.pos) < 0 {
					continue
				}
				d := g.posOf(i, field) - f.pos
				switch {
				case d >= 1 && d <= 6:
					best = max(best, 1)
				case d >= 7 && d <= 12:
					best = max(best, 0.4)
				case d >= 13 && d <= 18:
					best = max(best, 0.15)
				}
			}
			lo, hi, sum = min(lo, best), max(hi, best), sum+best
		}
		if hi > 0 {
			scores[field] = sum/float64(len(players)) - 1.5*(hi-lo)
		}
	}
	return scores
}

// station: die vier Felder, an denen der Zug hält
func station(field int) bool { return field%10 == 4 }

// startChest vergräbt eine Truhe. Sie bleibt, bis jemand sie öffnet; eine neue Truhe
// ersetzt die alte. Die Pause bis zum nächsten Event beginnt, sobald sie liegt.
func (g *Game) startChest() {
	c := &g.chaos
	if old := c.chest; old != nil {
		c.chest, c.chestOff = nil, false
		g.emit(Event{Type: EventPoof, Seat: -1, Victim: -1, Card: Chest, To: old.seat})
	}
	scores := g.chestScores()
	fields := make([]int, 0, len(scores))
	for f := range scores {
		fields = append(fields, f)
	}
	if len(fields) == 0 {
		g.fizzle(Chest)
		return
	}
	slices.SortFunc(fields, func(a, b int) int {
		if scores[a] != scores[b] {
			if scores[a] > scores[b] {
				return -1
			}
			return 1
		}
		return a - b
	})
	field := fields[g.rng.Intn(min(3, len(fields)))]
	// until und total sind hier die Zeit fürs Vergraben, danach liegt sie einfach da
	c.chest = &holder{spot: spot{seat: field}, until: g.now.Add(chestPlace), total: chestPlace}
	g.banner(Chest, chestPlace)
	c.after(g.now, chestPlace, g.endChaos)
}

// ---------- Krone ----------

// lastPlayer ist der insgesamt Letzte.
func (g *Game) lastPlayer() int {
	rank := func(i int) int {
		sum := g.goals(i) * 1000
		for _, f := range g.seats[i].figures {
			sum += max(f.pos, 0)
		}
		return sum
	}
	last := 0
	for i := range g.seats {
		if rank(i) < rank(last) {
			last = i
		}
	}
	return last
}

func (g *Game) startCrown() {
	seat := g.lastPlayer()
	front, best := -1, -1
	for f, fig := range g.seats[seat].figures {
		if !fig.held && fig.walk == nil && g.field(seat, fig.pos) >= 0 && fig.pos > best {
			front, best = f, fig.pos
		}
	}
	if front < 0 {
		// Ohne Figur draußen gibt es die Karte gleich
		g.chaos.active = Crown
		g.award(seat, -1)
		g.endChaos()
		return
	}
	c := &g.chaos
	c.crown = &holder{spot: spot{seat, front}, until: g.now.Add(crownTime), total: crownTime}
	g.banner(Crown, crownTime)
	c.after(g.now, crownTime, func() {
		g.award(c.crown.seat, g.figField(c.crown.spot))
		c.crown = nil
		c.after(g.now, 400*time.Millisecond, g.endChaos)
	})
}

// ---------- Kartoffel ----------

func (g *Game) startPotato() {
	var options []spot
	for _, s := range g.onTrack() {
		if !g.shielded(g.fig(s)) {
			options = append(options, s)
		}
	}
	if len(options) == 0 {
		g.fizzle(Potato)
		return
	}
	c := &g.chaos
	c.potato = &holder{spot: options[g.rng.Intn(len(options))], until: g.now.Add(potatoTime), total: potatoTime}
	g.banner(Potato, potatoTime)
	c.after(g.now, potatoTime, func() {
		field := g.figField(c.potato.spot)
		c.potato = nil
		if field >= 0 {
			g.explode(field, false)
		}
		c.after(g.now, 1200*time.Millisecond, g.endChaos)
	})
}

// passStep: eine laufende Figur kommt an einem Feld vorbei. Die Kartoffel wechselt,
// aber nie zu einer Figur mit Schild.
func (g *Game) passStep(s spot) {
	f := g.fig(s)
	f.walk.passed++
	c := &g.chaos
	if c.potato == nil {
		return
	}
	other, of, ok := g.standing(g.field(s.seat, f.pos+f.walk.passed))
	if !ok || (other == s.seat && of == s.fig) {
		return
	}
	there := spot{other, of}
	to := spot{-1, -1}
	switch {
	case c.potato.spot == s && !g.shielded(g.fig(there)):
		to = there
	case c.potato.spot == there && !g.shielded(f):
		to = s
	}
	if to.seat >= 0 {
		g.emit(Event{Type: EventPotatoPassed, Seat: c.potato.seat, Victim: to.seat, Figure: to.fig})
		c.potato.spot = to
		c.potato.hop++
	}
}

// ---------- Bonuskarten ----------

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
			f.shieldUntil = g.now.Add(superShieldTime)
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

// ---------- Nebel ----------

func (g *Game) fogged() bool { return g.chaos.fog && !g.chaos.fogFade }

// seen: Im Nebel sieht man nur bis zwei Felder vor und hinter den eigenen Figuren,
// dazu das eigene Startfeld, damit man weiß, ob man rauskommt. Bei einer laufenden
// Figur zählt der ganze Weg: der Client deckt ihn Schritt für Schritt auf.
func (g *Game) seen(you int) [lap]bool {
	var out [lap]bool
	out[g.field(you, 0)] = true
	around := func(field int) {
		for d := -fogSight; d <= fogSight; d++ {
			out[(field+d+lap)%lap] = true
		}
	}
	for f, fig := range g.seats[you].figures {
		if fig.walk != nil && !fig.held {
			for p := max(fig.pos, 0); p <= fig.walk.to; p++ {
				if field := g.field(you, p); field >= 0 {
					around(field)
				}
			}
			continue
		}
		if field := g.figField(spot{you, f}); field >= 0 {
			around(field)
		}
	}
	return out
}

// fogEnd: wohin eine fremde laufende Figur im Nebel zu laufen scheint. Nach dem letzten
// sichtbaren Feld ihres Wegs geht es nur noch ein Feld weiter, in den Nebel hinein, dort
// verschwindet sie. Das echte Ziel erfährt man so nicht, auch nicht aus den Daten.
func (g *Game) fogEnd(seen *[lap]bool, seat int, f *figure) int {
	last := -1
	for p := max(f.pos, 0); p <= f.walk.to; p++ {
		if field := g.field(seat, p); field >= 0 && seen[field] {
			last = p
		}
	}
	if last < 0 || last == f.walk.to {
		return f.walk.to
	}
	return last + 1
}

// fogDue: Läuft im Nebel eine Figur in die Sicht eines anderen, braucht der einen neuen
// Stand, sonst taucht sie erst bei ihrer Ankunft auf.
func (g *Game) fogDue(consider func(time.Time, func())) {
	if !g.fogged() {
		return
	}
	seen := make([][lap]bool, len(g.seats))
	for v := range g.seats {
		seen[v] = g.seen(v)
	}
	for seat, s := range g.seats {
		for f := range s.figures {
			fig := &s.figures[f]
			w := fig.walk
			if w == nil || fig.held {
				continue
			}
			for k := max(w.spotted+1, g.reached(fig)-fig.pos+1); fig.pos+k <= w.to; k++ {
				// nur wo sie für jemanden aus dem Nebel tritt, nicht bei jedem Schritt
				field, before := g.field(seat, fig.pos+k), g.field(seat, fig.pos+k-1)
				enters := false
				for v := range seen {
					if v != seat && field >= 0 && seen[v][field] && (before < 0 || !seen[v][before]) {
						enters = true
					}
				}
				if !enters {
					continue
				}
				// reached zählt ab der Hälfte eines Schritts
				consider(w.start.Add(time.Duration(k)*g.cfg.Step-g.cfg.Step/2), func() {
					w.spotted = k
					g.resend = true
				})
				break
			}
		}
	}
}

// visible: eine fremde Figur im Nebel. Eine laufende ist erst zu sehen, wenn das Feld,
// auf dem sie gerade ist, zu sehen ist. Vorher verrät nichts, dass sie kommt.
func (g *Game) visible(seen *[lap]bool, s spot) bool {
	f := g.fig(s)
	if f.held {
		return true // der Zug und der Sturm sind für alle zu sehen
	}
	if f.walk == nil {
		field := g.field(s.seat, f.pos)
		return field < 0 || seen[field]
	}
	field := g.field(s.seat, g.reached(f))
	return field >= 0 && seen[field]
}

// EventsFor filtert, was ein Platz erfahren darf: Bonuskarten sieht nur, wer sie
// bekommt, und im Nebel nichts, was auf verdeckten Feldern passiert.
func (g *Game) EventsFor(you int, events []Event) []Event {
	out := make([]Event, 0, len(events))
	fog := you >= 0 && g.fogged()
	var seen [lap]bool
	if fog {
		seen = g.seen(you)
	}
	for _, e := range events {
		if e.Type == EventBonus && e.Seat != you {
			e.Card = ""
		}
		if fog && e.Seat != you && e.Victim != you && !g.eventSeen(&seen, e) {
			continue
		}
		out = append(out, e)
	}
	return out
}

func (g *Game) eventSeen(seen *[lap]bool, e Event) bool {
	at := func(field int) bool { return field >= 0 && field < lap && seen[field] }
	switch e.Type {
	case EventPlayed:
		return false
	case EventLanded, EventCaptured, EventBlocked, EventTrapped, EventTrapBroken, EventGoal, EventSentHome, EventBlown:
		if e.Victim < 0 {
			return false
		}
		return at(g.field(e.Victim, e.From)) || at(g.field(e.Victim, e.To))
	case EventUnshielded, EventUnstopped:
		return g.visible(seen, spot{e.Victim, e.Figure})
	case EventPoof, EventBoom:
		return at(e.To)
	}
	return true
}

// ---------- Ansicht ----------

type ChaosView struct {
	Stage     string       `json:"stage"` // arriving, ready
	ArriveAt  int64        `json:"arriveAt"`
	Pile      int          `json:"pile"`
	GapFrom   int64        `json:"gapFrom"`
	NextAt    int64        `json:"nextAt"`
	Shown     Kind         `json:"shown"`
	ShowAt    int64        `json:"showAt"`
	Active    Kind         `json:"active"`
	Until     int64        `json:"until"`
	Total     int64        `json:"total"`
	Nuke      *NukeView    `json:"nuke"`
	Fog       string       `json:"fog"` // "", on, fading
	Train     *TrainView   `json:"train"`
	Drops     []DropView   `json:"drops"`
	Tornado   *TornadoView `json:"tornado"`
	Chest     *ChestView   `json:"chest"`
	Crown     *HolderView  `json:"crown"`
	Potato    *HolderView  `json:"potato"`
	Quickdraw bool         `json:"quickdraw"`
	Bombs     []BombView   `json:"bombs"`
	Golds     []GoldView   `json:"golds"`
	Riding    []SpotView   `json:"riding"`
	Seen      []int        `json:"seen,omitempty"` // im Nebel die eigenen sichtbaren Felder
}

type NukeView struct {
	Half  int   `json:"half"` // ungedreht: 0 oben, 1 rechts, 2 unten, 3 links
	Until int64 `json:"until"`
	Total int64 `json:"total"`
	Boom  bool  `json:"boom"`
}

type SpotView struct {
	Seat   int `json:"seat"`
	Figure int `json:"figure"`
}

type TrainView struct {
	Stations []int      `json:"stations"`
	Leg      int        `json:"leg"`
	State    string     `json:"state"`
	Since    int64      `json:"since"`
	Ms       int64      `json:"ms"`
	Riders   []SpotView `json:"riders"`
	Used     []int      `json:"used"`
}

type DropView struct {
	ID    int   `json:"id"`
	Field int   `json:"field"`
	At    int64 `json:"at"`
	Ms    int64 `json:"ms"`
}

type TornadoView struct {
	Phase   string         `json:"phase"`
	Since   int64          `json:"since"`
	Ms      int64          `json:"ms"`
	Targets []TornadoThing `json:"targets"`
}

type TornadoThing struct {
	Seat   int `json:"seat"`   // bei Fallen der Besitzer
	Figure int `json:"figure"` // -1: eine Falle
	From   int `json:"from"`
	To     int `json:"to"` // -1, bis neu verteilt ist
}

type ChestView struct {
	Field  int   `json:"field"`
	Until  int64 `json:"until"`
	Total  int64 `json:"total"`
	Opened bool  `json:"opened"`
}

type HolderView struct {
	Seat   int   `json:"seat"`
	Figure int   `json:"figure"`
	Until  int64 `json:"until"`
	Total  int64 `json:"total"`
	Hop    int   `json:"hop"`
}

type BombView struct {
	ID    int   `json:"id"`
	Field int   `json:"field"`
	Until int64 `json:"until"`
	Total int64 `json:"total"`
}

type GoldView struct {
	ID     int   `json:"id"`
	Seat   int   `json:"seat"`
	Figure int   `json:"figure"`
	Until  int64 `json:"until"`
	Total  int64 `json:"total"`
}

func (g *Game) chaosView(you int) *ChaosView {
	c := &g.chaos
	if !c.arrived && len(c.bombs) == 0 && len(c.golds) == 0 {
		return nil
	}
	v := &ChaosView{
		Stage: "ready", ArriveAt: millis(c.arriveAt), Pile: len(c.pile), GapFrom: millis(c.gapFrom), NextAt: millis(c.nextAt),
		Shown: c.shown, ShowAt: millis(c.showAt), Active: c.active, Until: millis(c.until), Total: c.total.Milliseconds(),
		Quickdraw: c.quick, Drops: []DropView{}, Bombs: []BombView{}, Golds: []GoldView{}, Riding: []SpotView{},
	}
	if !c.arrived {
		v.Stage = ""
	} else if g.now.Before(c.arriveAt.Add(chaosArrival)) {
		v.Stage = "arriving"
	}
	if !c.nukeAt.IsZero() {
		v.Nuke = &NukeView{Half: c.nukeHalf, Until: millis(c.nukeAt), Total: nukeTime.Milliseconds(), Boom: c.nukeBoom}
	}
	if c.fog {
		v.Fog = "on"
		if c.fogFade {
			v.Fog = "fading"
		}
	}
	if t := c.train; t != nil {
		tv := &TrainView{Stations: t.stations, Leg: t.leg, State: t.state, Since: millis(t.since), Ms: t.ms.Milliseconds(), Riders: []SpotView{}, Used: t.used}
		if tv.Used == nil {
			tv.Used = []int{}
		}
		for _, r := range t.riders {
			tv.Riders = append(tv.Riders, SpotView{r.seat, r.fig})
			v.Riding = append(v.Riding, SpotView{r.seat, r.fig})
		}
		v.Train = tv
	}
	for _, d := range c.drops {
		v.Drops = append(v.Drops, DropView{ID: d.id, Field: d.field, At: millis(d.at), Ms: rainShadow.Milliseconds()})
	}
	if t := c.tornado; t != nil {
		tv := &TornadoView{Phase: t.phase, Since: millis(t.since), Ms: t.ms.Milliseconds(), Targets: []TornadoThing{}}
		for _, x := range t.targets {
			tv.Targets = append(tv.Targets, TornadoThing{Seat: x.owner, Figure: x.fig, From: x.from, To: x.to})
		}
		v.Tornado = tv
	}
	if ch := c.chest; ch != nil {
		v.Chest = &ChestView{Field: ch.seat, Until: millis(ch.until), Total: ch.total.Milliseconds(), Opened: c.chestOff}
	}
	holderView := func(h *holder) *HolderView {
		if h == nil {
			return nil
		}
		return &HolderView{Seat: h.seat, Figure: h.fig, Until: millis(h.until), Total: h.total.Milliseconds(), Hop: h.hop}
	}
	v.Crown, v.Potato = holderView(c.crown), holderView(c.potato)
	for _, b := range c.bombs {
		v.Bombs = append(v.Bombs, BombView{ID: b.id, Field: b.field, Until: millis(b.at), Total: miniBombFuse.Milliseconds()})
	}
	for _, gd := range c.golds {
		if gd.until.After(g.now) {
			v.Golds = append(v.Golds, GoldView{ID: gd.id, Seat: gd.seat, Figure: gd.fig, Until: millis(gd.until), Total: gd.total.Milliseconds()})
		}
	}
	if you >= 0 && g.fogged() {
		seen := g.seen(you)
		v.Seen = []int{}
		for f, ok := range seen {
			if ok {
				v.Seen = append(v.Seen, f)
			}
		}
	}
	return v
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
