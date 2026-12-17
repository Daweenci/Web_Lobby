package game

import (
	"slices"
	"time"
)

// Truhe, Krone und heiße Kartoffel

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
		if !g.free(field) || isStation(field) {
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
