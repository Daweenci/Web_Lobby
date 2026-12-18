package game

import (
	"slices"
	"time"
)

// Spielstärke der Bots. Alle Stufen spielen sinnvoll und verstehen die Chaos-Events.
// Je höher die Stufe, desto schneller, genauer und gnadenloser: Stufe 3 ist der Bot,
// wie er vorher war, Stufe 5 soll sich anfühlen, als würde er schummeln (tut er nicht,
// er sieht nicht mehr als ein Spieler).
type profile struct {
	react [2]time.Duration // so lange überlegt er zwischen zwei Entscheidungen
	noise float64          // wie stark er unter den vernünftigen Zügen danebengreift
	idle  time.Duration    // so lange ohne guten Zug, dann nimmt er eine neue Hand

	trapLead   time.Duration // legt die Falle erst so kurz vor der Ankunft, 0 = sofort
	guessTrap  float64       // Falle auf Verdacht vor eine stehende Figur, 0 = nie
	waitShield time.Duration // schützt erst so kurz vor dem Treffer, 0 = sofort
	vague      float64       // wie viel bloße Gefahr in Reichweite fürs Schild zählt

	startFear float64 // Respekt vor fremden Startfeldern, solange dort noch wer rauskommt
	leader    float64 // wie sehr er auf den Führenden geht
	combos    bool    // Stop, um gleich draufzuziehen
	sense     float64 // wie sehr er auf Chaos-Events eingeht, alle tun es ein wenig
}

var profiles = [5]profile{
	{ // 1 Rookie: gemütlich, legt Fallen früh und auf Verdacht, schützt auf Verdacht
		react: [2]time.Duration{2000 * time.Millisecond, 2800 * time.Millisecond}, noise: 1.8, idle: 6 * time.Second,
		guessTrap: 12, vague: 1.2, startFear: 0.4, sense: 0.6,
	},
	{ // 2 Casual
		react: [2]time.Duration{1500 * time.Millisecond, 2300 * time.Millisecond}, noise: 1.35, idle: 5 * time.Second,
		guessTrap: 10, vague: 1.1, startFear: 0.7, sense: 0.8,
	},
	{ // 3 Solid: so, wie die Bots vorher gespielt haben
		react: [2]time.Duration{minReaction, maxReaction}, noise: 1, idle: 4500 * time.Millisecond,
		guessTrap: 4, vague: 1, startFear: 1, leader: 0.3, sense: 1,
	},
	{ // 4 Sharp: schnell, wartet mit Falle und Schild, kennt Kombos
		react: [2]time.Duration{1000 * time.Millisecond, 1600 * time.Millisecond}, noise: 0.45, idle: 3 * time.Second,
		trapLead: 1500 * time.Millisecond, waitShield: 2 * time.Second, vague: 0.4,
		startFear: 1.3, leader: 0.7, combos: true, sense: 1.25,
	},
	{ // 5 Ruthless: spielt sofort, alles auf den letzten Moment
		react: [2]time.Duration{120 * time.Millisecond, 250 * time.Millisecond}, noise: 0.05, idle: 1500 * time.Millisecond,
		trapLead: 700 * time.Millisecond, waitShield: 900 * time.Millisecond,
		startFear: 1.6, leader: 1, combos: true, sense: 1.5,
	},
}

// skill: 1 bis 5, Menschen und alte Stände zählen als 3
func (g *Game) skill(i int) int {
	if s := g.seats[i].Style.Skill; s >= 1 && s <= 5 {
		return s
	}
	return 3
}

func (g *Game) profile(i int) *profile { return &profiles[g.skill(i)-1] }

// arrival: wann eine laufende Figur ankommt
func (g *Game) arrival(f *figure) time.Time {
	return f.walk.start.Add(time.Duration(f.walk.to-f.pos) * g.cfg.Step)
}

// leader ist der Gegner, der am weitesten ist
func (g *Game) leader(i int) int {
	best, bestRank := -1, -1
	for j, s := range g.seats {
		if j == i {
			continue
		}
		rank := g.goals(j) * 100
		for _, f := range s.figures {
			rank += max(f.pos, 0)
		}
		if rank > bestRank {
			best, bestRank = j, rank
		}
	}
	return best
}

// atHome zählt die Figuren eines Spielers, die noch im Haus sind
func (g *Game) atHome(j int) int {
	count := 0
	for _, f := range g.seats[j].figures {
		if f.pos == Home && f.walk == nil && !f.held {
			count++
		}
	}
	return count
}

// enemyStart: Auf diesem Feld kommt gleich ein Gegner mit einer 6 heraus und schlägt.
func (g *Game) enemyStart(i, field int) bool {
	for j := range g.seats {
		if j != i && field == startField(j, len(g.seats)) && g.atHome(j) > 0 {
			return true
		}
	}
	return false
}

// doom: In wie vielen Sekunden fliegt das Feld in die Luft (Nuke, Bombe, Kartoffel).
// ok ist false, wenn ihm nichts droht. ownPotato: die eigene Kartoffel zählt nicht,
// sie wandert ja mit.
func (g *Game) doom(field int, ownPotato *spot) (time.Duration, bool) {
	c := &g.chaos
	left, ok := time.Duration(0), false
	consider := func(at time.Time) {
		if d := at.Sub(g.now); d >= 0 && (!ok || d < left) {
			left, ok = d, true
		}
	}
	if field < 0 {
		return 0, false
	}
	if !c.nukeAt.IsZero() && !c.nukeBoom && inHalf(field, c.nukeHalf) {
		consider(c.nukeAt)
	}
	for _, b := range c.bombs {
		if distance(b.field, field) <= blastSize {
			consider(b.at)
		}
	}
	if p := c.potato; p != nil && (ownPotato == nil || p.spot != *ownPotato) {
		if hf := g.figField(p.spot); hf >= 0 && distance(hf, field) <= blastSize {
			consider(p.until)
		}
	}
	return left, ok
}

// threat: wann eine gegnerische Figur auf diesem Feld ankommt und schlägt
func (g *Game) threat(i, field int) (time.Duration, bool) {
	left, ok := time.Duration(0), false
	for j, s := range g.seats {
		if j == i {
			continue
		}
		for f := range s.figures {
			fig := &s.figures[f]
			if fig.walk == nil || g.field(j, fig.walk.to) != field {
				continue
			}
			if d := g.arrival(fig).Sub(g.now); !ok || d < left {
				left, ok = max(d, 0), true
			}
		}
	}
	return left, ok
}

// shieldScore: Lohnt sich ein Schild für diese Figur, und zwar jetzt?
func (g *Game) shieldScore(i, f int, superShield bool) float64 {
	p := g.profile(i)
	fig := &g.seats[i].figures[f]
	field := g.field(i, fig.pos)
	progress := float64(fig.pos) / float64(lap)
	// Zu früh verschenkt Schildzeit, die besten warten bis kurz vorher
	soon := func(left time.Duration) bool { return p.waitShield == 0 || left <= p.waitShield }

	score := 0.0
	if left, ok := g.threat(i, field); ok {
		if !soon(left) {
			return 0
		}
		score = 45 + 20*progress
	}
	if left, ok := g.doom(field, nil); ok && left < g.cfg.Shield {
		if !soon(left) {
			return 0
		}
		score = max(score, (30+25*progress)*p.sense)
	}
	if c := g.chaos.crown; c != nil && c.spot == (spot{i, f}) {
		score += 12 * p.sense // die Krone will er behalten
	}
	if score == 0 {
		// Nur Gefahr in Reichweite: unsicher, wer weiß, ob der Gegner die Zahl hat
		factor := 0.5
		if superShield {
			factor = 0.8
		}
		score = g.danger(i, fig.pos) * (factor + progress) * p.vague
	}
	return score
}

// hasNumber: Kann er gleich genau n Felder ziehen?
func (g *Game) hasNumber(i, n int) bool {
	s := g.seats[i]
	return slices.ContainsFunc(s.hand, func(c *card) bool {
		if c.lockedUntil.After(g.now) {
			return false
		}
		kind := c.kind
		if kind == Echo {
			kind = s.last
		}
		return kind == Joker || kind.number() == n
	})
}

// comboScore: Stoppt er die Figur jetzt, steht sie dort, wo er sie gleich schlagen kann.
func (g *Game) comboScore(i, j, f int) float64 {
	fig := &g.seats[j].figures[f]
	at := g.field(j, g.reached(fig))
	if at < 0 || g.shielded(fig) || g.walking(i) >= g.cfg.MaxWalking {
		return 0
	}
	best := 0.0
	for o, own := range g.seats[i].figures {
		if own.walk != nil || own.held || g.field(i, own.pos) < 0 || g.stopped(&own) {
			continue
		}
		gap := g.posOf(i, at) - own.pos
		if gap < 1 || gap > 6 || !g.hasNumber(i, gap) {
			continue
		}
		if _, ok := g.target(i, o, gap); ok {
			best = max(best, 28+14*float64(g.reached(fig))/float64(lap))
		}
	}
	return best
}

// eventScore: was ein Zug bei den laufenden Chaos-Events bringt
func (g *Game) eventScore(i, f, to int) float64 {
	p := g.profile(i)
	c := &g.chaos
	fig := &g.seats[i].figures[f]
	me := spot{i, f}
	from, dest := g.field(i, fig.pos), g.field(i, to)
	score := 0.0

	// Raus aus dem, was gleich explodiert, und nicht hinein
	if _, ok := g.doom(dest, &me); ok && dest >= 0 {
		score -= 30
	} else if left, ok := g.doom(from, &me); ok {
		score += 18
		if left < 5*time.Second {
			score += 14
		}
	}
	if dest >= 0 {
		// Truhe: genau draufziehen gibt eine Bonuskarte
		if c.chest != nil && !c.chestOff && c.chest.seat == dest {
			score += 28
		}
		// Zug: wer auf der Station wartet, fährt eine Viertelrunde gratis mit
		if t := c.train; t != nil && t.state == "wait" && t.stations[t.leg] == dest && !slices.Contains(t.used, i) &&
			to+rideFields+1 < lap && g.now.Add(time.Duration(to-max(fig.pos, 0))*g.cfg.Step).Before(t.since.Add(t.ms)) {
			score += 16
		}
	}
	if pt := c.potato; pt != nil {
		left := pt.until.Sub(g.now)
		urgent := 1.0
		if left < 6*time.Second {
			urgent = 1.8
		}
		passes := func(target spot) bool {
			tf := g.figField(target)
			for pos := fig.pos + 1; pos <= to; pos++ {
				if g.field(i, pos) == tf {
					return true
				}
			}
			return false
		}
		if pt.spot == me {
			// Weitergeben: an einer fremden Figur ohne Schild vorbeiziehen
			for _, s := range g.onTrack() {
				if s.seat != i && g.fig(s).walk == nil && !g.shielded(g.fig(s)) && passes(s) {
					score += 30 * urgent
					break
				}
			}
			if to >= lap {
				score += 20 // ins Ziel damit, dort ist sie weg
			}
		} else if pt.spot.seat != i && passes(pt.spot) && !g.shielded(fig) {
			score -= 30 * urgent // sie nicht abholen
		}
	}
	return score * p.sense
}
