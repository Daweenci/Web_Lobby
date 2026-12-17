package game

import (
	"math"
	"slices"
	"time"
)

// Fallenregen und Tornado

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
