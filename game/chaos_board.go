package game

import "slices"

// Hilfen für alle Events: Felder, Figuren, Explosionen und Belohnungen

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

// isStation: die vier Felder, an denen der Zug hält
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
	if t := c.train; t != nil && t.state == "wait" && t.stations[t.leg] == field {
		g.board(s)
	}
}

// board: Jeder Spieler darf einmal pro Zug mitfahren. Die Fahrt geht ein Viertel weiter,
// am eigenen Ziel vorbei geht es nicht.
func (g *Game) board(s spot) {
	t := g.chaos.train
	f := g.fig(s)
	if slices.Contains(t.used, s.seat) || f.pos+rideFields+1 >= lap {
		return
	}
	f.held = true
	t.riders = append(t.riders, rider{s, (t.leg + 1) % 4})
	t.used = append(t.used, s.seat)
	g.emit(Event{Type: EventBoarded, Seat: s.seat, Victim: s.seat, Figure: s.fig, From: f.pos, To: f.pos})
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
