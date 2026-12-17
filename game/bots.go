package game

import "time"

// Der Computer spielt nach einfachen Bewertungen und ohne Sprachmodell. Er sieht
// nicht mehr als ein Spieler.

// Style macht aus dem Charakter eines Bots eine Spielweise, alles von 0 bis 1.
type Style struct {
	Speed   float64 // wie schnell er reagiert
	Temper  float64 // wie gern er schlägt und stört
	Mistake float64 // wie oft er daneben liegt
}

const (
	takeoverDelay = 5 * time.Second
	minReaction   = 900 * time.Millisecond
	maxReaction   = 2600 * time.Millisecond

	worthIt   = 10 // darunter behält er die Karte
	idleLimit = 3  // so oft überlegt er vergeblich, bevor er eine neue Hand nimmt
)

// reaction ist die Zeit bis zur nächsten Entscheidung.
func (g *Game) reaction(s *seat) time.Duration {
	span := float64(maxReaction - minReaction)
	slow := (1 - s.Style.Speed) * 0.6
	return minReaction + time.Duration(span*(slow+g.rng.Float64()*0.4))
}

func (g *Game) think(i int) {
	s := g.seats[i]
	s.thinkAt = g.now.Add(g.reaction(s))
	if len(s.hand) == 0 {
		return
	}

	best, bestScore := Move{}, float64(worthIt)
	for _, c := range s.hand {
		if c.lockedUntil.After(g.now) {
			continue
		}
		for _, o := range g.options(i, c) {
			if o.score += (g.rng.Float64() - 0.5) * (6 + 30*s.Style.Mistake); o.score > bestScore {
				best, bestScore = o.move, o.score
			}
		}
	}
	for _, c := range s.bonus {
		for _, o := range g.bonusOptions(i, c) {
			if o.score += (g.rng.Float64() - 0.5) * (6 + 30*s.Style.Mistake); o.score > bestScore {
				best, bestScore = o.move, o.score
			}
		}
	}
	if best.Card != 0 && g.play(i, best) == nil {
		s.idle = 0
		return
	}
	// Solange eine eigene Figur läuft, ist Nichtstun normal
	if g.walking(i) > 0 {
		return
	}
	if s.idle++; s.idle >= idleLimit {
		s.idle = 0
		g.newHand(i)
	}
}

type option struct {
	move  Move
	score float64
}

// options bewertet, was mit einer Karte möglich ist.
func (g *Game) options(i int, c *card) []option {
	s := g.seats[i]
	var found []option
	add := func(m Move, score float64) {
		m.Card = c.id
		found = append(found, option{m, score})
	}
	kind := c.kind
	if kind == Echo {
		kind = s.last
	}
	switch kind {
	case Stop:
		for j, other := range g.seats {
			for f := range other.figures {
				fig := &other.figures[f]
				if j == i || g.stopped(fig) {
					continue
				}
				if fig.walk != nil {
					add(Move{Seat: j, Figure: f}, g.stopScore(i, j, f))
				} else if g.field(j, fig.pos) >= 0 {
					add(Move{Seat: j, Figure: f}, g.holdScore(i, j, f))
				}
			}
		}
	case Shield:
		for f := range s.figures {
			fig := &s.figures[f]
			if g.field(i, fig.pos) >= 0 && !g.shielded(fig) {
				add(Move{Figure: f}, g.danger(i, fig.pos)*(0.5+float64(fig.pos)/float64(lap)))
			}
		}
	case Trap:
		for j, other := range g.seats {
			for f := range other.figures {
				// Am besten dorthin, wo gerade jemand hinläuft. Einer stehenden Figur
				// versperrt sie nur ein Feld, das lohnt sich selten.
				fig := &other.figures[f]
				if j == i || fig.pos == Home && fig.walk == nil {
					continue
				}
				spot, score := fig.pos+2+g.rng.Intn(5), 4.0
				if fig.walk != nil {
					spot, score = fig.walk.to, 18
				}
				field := g.field(j, spot)
				if _, _, taken := g.standing(field); field >= 0 && !taken && g.trapAt(field) < 0 && !g.isStart(field) && !g.shielded(fig) &&
					g.trapAllowed(field) && (!g.fogged() || g.seen(i)[field]) {
					add(Move{Field: field}, score+14*float64(spot)/float64(lap))
				}
			}
		}
	case Lock, Thief:
		for j, other := range g.seats {
			if j == i || len(other.hand) == 0 {
				continue
			}
			score := 10 + 5*float64(g.goals(j)) + 4*s.Style.Temper
			if kind == Thief {
				score += 4
			}
			add(Move{Seat: j}, score)
		}
	case Joker:
		if g.walking(i) >= g.cfg.MaxWalking {
			break
		}
		for n := 1; n <= 6; n++ {
			for f := range s.figures {
				// Für einen gewöhnlichen Zug ist er zu schade
				add(Move{Figure: f, Value: n}, g.walkScore(i, f, n)-20)
			}
		}
	default:
		if g.walking(i) >= g.cfg.MaxWalking {
			break
		}
		for f := range s.figures {
			add(Move{Figure: f}, g.walkScore(i, f, kind.number()))
		}
	}
	return found
}

// bonusOptions bewertet die Bonuskarten. Sie sind selten, also nur, wenn es sich lohnt.
func (g *Game) bonusOptions(i int, c *card) []option {
	s := g.seats[i]
	var found []option
	add := func(m Move, score float64) {
		m.Card = c.id
		found = append(found, option{m, score})
	}
	switch c.kind {
	case GoldenJoker:
		if g.walking(i) >= g.cfg.MaxWalking {
			break
		}
		for n := 1; n <= 12; n++ {
			for f := range s.figures {
				add(Move{Figure: f, Value: n}, g.walkScore(i, f, n)+float64(n)-8)
			}
		}
	case SuperShield:
		for f := range s.figures {
			fig := &s.figures[f]
			if !fig.held && g.field(i, fig.pos) >= 0 && !g.shielded(fig) {
				add(Move{Seat: i, Figure: f}, g.danger(i, fig.pos)*(0.8+float64(fig.pos)/float64(lap)))
			}
		}
	case MiniBomb:
		for field := range lap {
			score := -5.0
			for _, t := range g.onTrack() {
				if distance(g.figField(t), field) > blastSize || g.shielded(g.fig(t)) {
					continue
				}
				if t.seat == i {
					score -= 30
				} else {
					score += 12 + 10*float64(g.fig(t).pos)/float64(lap)*(0.5+s.Style.Temper)
				}
			}
			add(Move{Field: field}, score)
		}
	case Swap:
		for f := range s.figures {
			if other, ok := g.swapTarget(spot{i, f}); ok {
				gain := g.posOf(i, g.field(other.seat, g.fig(other).pos)) - s.figures[f].pos
				add(Move{Figure: f}, float64(gain)*1.6+4*s.Style.Temper)
			}
		}
	case BigStop:
		score := 0.0
		for _, t := range g.onTrack() {
			if t.seat == i || g.shielded(g.fig(t)) {
				continue
			}
			score += 4
			if g.fig(t).walk != nil {
				score += g.stopScore(i, t.seat, t.fig)/2 + 4
			}
		}
		add(Move{}, score)
	}
	return found
}

const impossible = -1000

func (g *Game) walkScore(i, f, n int) float64 {
	fig := &g.seats[i].figures[f]
	to, ok := g.target(i, f, n)
	if !ok {
		return impossible
	}
	// Lieber eine Figur schnell ins Ziel bringen als vier zur Zielscheibe machen
	score := 12 + float64(n) + 18*float64(max(fig.pos, 0))/float64(lap)
	if fig.pos == Home {
		score += []float64{30, 18, 4, 0}[min(g.outside(i), 3)]
	}
	if fig.pos < lap && to >= lap {
		score += 45
	}
	if other, victim, hit := g.standing(g.field(i, to)); hit {
		target := &g.seats[other].figures[victim]
		if g.shielded(target) {
			return 0
		}
		score += 4 + 16*g.seats[i].Style.Temper + 14*float64(target.pos)/float64(lap)
	}
	if g.trapAt(g.field(i, to)) >= 0 {
		return 0
	}
	// Weg aus der Gefahr ist gut, hinein ist schlecht, und beides zählt umso mehr,
	// je weiter die Figur schon ist
	score += (g.danger(i, fig.pos) - g.danger(i, to)) * (0.3 + float64(to)/float64(lap)) / 2
	return score
}

// outside zählt die eigenen Figuren auf der Rundstrecke.
func (g *Game) outside(i int) int {
	count := 0
	for _, f := range g.seats[i].figures {
		if f.walk != nil || g.field(i, f.pos) >= 0 {
			count++
		}
	}
	return count
}

// danger schätzt, wie leicht eine Figur auf dieser Position geschlagen wird.
func (g *Game) danger(i, pos int) float64 {
	field := g.field(i, pos)
	if field < 0 {
		return 0
	}
	danger := 0.0
	for j, other := range g.seats {
		if j == i {
			continue
		}
		for _, f := range other.figures {
			if g.stopped(&f) {
				continue // die darf gerade nicht ziehen
			}
			at := max(f.pos, 0)
			if f.walk != nil {
				at = f.walk.to
				if g.field(j, at) == field {
					return 40
				}
			}
			// Positionen ab lap sind das Ziel, von dort kommt niemand mehr heraus
			gap := (field - g.field(j, at) + lap) % lap
			if at < lap && gap >= 1 && gap <= 6 && at+gap < lap {
				danger += 8
			}
		}
	}
	return min(danger, 30)
}

func (g *Game) stopScore(i, j, f int) float64 {
	fig := &g.seats[j].figures[f]
	to, now := fig.walk.to, g.reached(fig)
	if other, _, ok := g.standing(g.field(j, now)); ok && other == i {
		return impossible // die eigene Figur würde geschlagen
	}
	score := 0.0
	if other, _, ok := g.standing(g.field(j, to)); ok && other == i {
		score += 50
	}
	if to >= lap && now < lap {
		score += 35 + 10*float64(g.goals(j))
	}
	return score
}

// holdScore bewertet, eine stehende Figur festzuhalten: Das lohnt sich, wenn sie eine
// eigene Figur bedroht oder kurz vor dem Ziel steht.
func (g *Game) holdScore(i, j, f int) float64 {
	fig := &g.seats[j].figures[f]
	from := g.field(j, fig.pos)
	score := 0.0
	for _, own := range g.seats[i].figures {
		if gap := (g.field(i, own.pos) - from + lap) % lap; own.walk == nil && g.field(i, own.pos) >= 0 && gap >= 1 && gap <= 6 {
			score = max(score, 12+6*g.seats[i].Style.Temper+10*float64(own.pos)/float64(lap))
		}
	}
	if fig.pos >= lap-8 {
		score += 8
	}
	return score
}
