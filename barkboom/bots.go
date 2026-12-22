package barkboom

import (
	"slices"
	"time"
)

// Bot-KI für Bark & Boom mit Skill-Stufen 1 bis 5 (100 % fair, nutzt nur öffentlich
// beobachtbare Spielereignisse und das eigene Gedächtnis — kein Schummeln!):
//
//   1 (Rookie):   entspannt & schlicht, verpasst Kombos und Fallenerkennung, wirft aber
//                 keine Nopes sinnlos ins Leere und verschenkt Defuses nicht dauernd.
//   2 (Casual):   nutzt gelegentlich Vorschnüffeln & Kombos, weicht bekannten Bomben aus.
//   3 (Solid):    solider menschlicher Spieler: vergisst nichts Offensichtliches, nutzt
//                 Kombos/5er-Ablage sinnvoll, spart Nopes für relevante Aktionen.
//   4 (Sharp):    zählt gegnerische Defuses mit, ahnt frisch versteckte Bomben, hebt
//                 Aktionskarten fürs Late-Game auf, noped gegnerische Fluchten.
//   5 (Ruthless): spielt am Limit — perfektes Deck-Gedächtnis, Defuse-Counting, Deduktion
//                 aus gegnerischem Sniff-Ahead & Bombe-Verstecken, tödliche Nope-Fallen
//                 bei bekannter Bombe auf #1, sicheres Ziehen um #2-Bombe freizulegen,
//                 gezieltes Defuse-Sniping per Pärchen/Drilling & Attack-Stacking.

type botMemory struct {
	known            map[int]Kind // Deck-Index (0 = oben) -> sicher bekannte Karte
	suspectedTopBomb bool         // Gegner hat wahrscheinlich gerade eine Bombe auf #1 gelegt/zurückgelassen
	peekedThisTurn   map[int]bool // wer im aktuellen Zug Vorschnüffeln gespielt hat
	estDefuses       []int        // geschätzte Anzahl Bauch-kraulen pro Spieler (startet bei 1)
}

func newBotMemory(numPlayers int) botMemory {
	defs := make([]int, numPlayers)
	for i := range defs {
		defs[i] = 1
	}
	return botMemory{
		known:          map[int]Kind{},
		peekedThisTurn: map[int]bool{},
		estDefuses:     defs,
	}
}

func (g *Game) clearAllBotMemory() {
	for i := range g.players {
		clear(g.players[i].bot.known)
		g.players[i].bot.suspectedTopBomb = false
		clear(g.players[i].bot.peekedThisTurn)
	}
}

func (g *Game) shiftAllBotMemoryOnDraw() {
	for i := range g.players {
		next := map[int]Kind{}
		for idx, k := range g.players[i].bot.known {
			if idx > 0 {
				next[idx-1] = k
			}
		}
		g.players[i].bot.known = next
		g.players[i].bot.suspectedTopBomb = false
		clear(g.players[i].bot.peekedThisTurn)
	}
}

func (g *Game) shiftAllBotMemoryOnInsert(inserter, index int) {
	for i := range g.players {
		next := map[int]Kind{}
		for idx, k := range g.players[i].bot.known {
			if idx >= index {
				next[idx+1] = k
			} else {
				next[idx] = k
			}
		}
		// Ab Skill 3 merkt sich der Bot exakt, wo er selbst die Bombe versteckt hat
		if i == inserter && g.players[i].skill >= 3 {
			next[index] = Boom
		}
		g.players[i].bot.known = next
	}
}

func (g *Game) botRememberTop(seat int, cards []Card) {
	if seat < 0 || seat >= len(g.players) {
		return
	}
	skill := g.players[seat].skill
	if skill == 1 && g.rng.Float64() < 0.30 {
		return // Rookie vergisst es ab und zu
	}
	for i, c := range cards {
		g.players[seat].bot.known[i] = c.Kind
	}
	// Wer selbst geschaut hat, weiß Bescheid und braucht keine bloße Vermutung mehr
	g.players[seat].bot.suspectedTopBomb = false
}

func (g *Game) botNoteDefuseUsed(seat int) {
	for i := range g.players {
		if seat < len(g.players[i].bot.estDefuses) && g.players[i].bot.estDefuses[seat] > 0 {
			g.players[i].bot.estDefuses[seat]--
		}
	}
}

func (g *Game) botNotePublicTransfer(from, to int, kind Kind) {
	if kind != Defuse {
		return
	}
	for i := range g.players {
		if g.players[i].skill < 3 {
			continue
		}
		if from >= 0 && from < len(g.players[i].bot.estDefuses) && g.players[i].bot.estDefuses[from] > 0 {
			g.players[i].bot.estDefuses[from]--
		}
		if to >= 0 && to < len(g.players[i].bot.estDefuses) {
			g.players[i].bot.estDefuses[to]++
		}
	}
}

func (g *Game) botNoteDemandMiss(target int, wanted Kind) {
	if wanted != Defuse {
		return
	}
	// Wenn ein Gegner auf einen Drilling kein Bauch-kraulen hatte, wissen Profis: er hat 0!
	for i := range g.players {
		if g.players[i].skill >= 4 && target >= 0 && target < len(g.players[i].bot.estDefuses) {
			g.players[i].bot.estDefuses[target] = 0
		}
	}
}

func (g *Game) botNotePeeked(actor int) {
	for i := range g.players {
		g.players[i].bot.peekedThisTurn[actor] = true
	}
}

func (g *Game) botNoteInsertChosen(inserter int) {
	// Wenn ein Gegner gerade eine Bombe gezielt versteckt hat, vermuten starke Bots sie oben (#1)
	for i := range g.players {
		if i != inserter && g.players[i].skill >= 4 {
			if _, knowsTop := g.players[i].bot.known[0]; !knowsTop {
				g.players[i].bot.suspectedTopBomb = true
			}
		}
	}
}

func (g *Game) botNoteEscapeAfterPeek(actor int) {
	// Hat ein Spieler gerade vorgeschnüffelt und flieht dann sofort per Attack/Skip?
	// Dann liegt oben extrem wahrscheinlich ein Boom-Welpe!
	for i := range g.players {
		if i != actor && g.players[i].skill >= 4 && g.players[i].bot.peekedThisTurn[actor] {
			if _, knowsTop := g.players[i].bot.known[0]; !knowsTop {
				g.players[i].bot.suspectedTopBomb = true
			}
		}
	}
}

func (g *Game) clearBotTimers() {
	for i := range g.players {
		g.players[i].nextBotActAt = time.Time{}
	}
}

// scheduleBots plant für alle gerade handlungsfähigen Bots eine natürliche Reaktionszeit.
func (g *Game) scheduleBots(now time.Time) {
	g.clearBotTimers()
	delay := func(minMs, maxMs int) time.Time {
		span := max(1, maxMs-minMs)
		start := now
		if g.showUntil.After(now) {
			start = g.showUntil.Add(-time.Second) // das Entschärfen erst fertig zeigen
		}
		return start.Add(time.Duration(minMs+g.rng.Intn(span)) * time.Millisecond)
	}

	switch g.phase {
	case PhaseTurn:
		if g.turn >= 0 && g.turn < len(g.players) && g.players[g.turn].auto && g.players[g.turn].alive {
			g.players[g.turn].nextBotActAt = delay(1750, 2700)
		}
	case PhaseNope:
		if g.pending == nil {
			return
		}
		for i := range g.players {
			p := &g.players[i]
			if !p.auto || !p.alive || i == g.pending.LastActor {
				continue
			}
			if slices.Contains(g.pending.PassedSeats, i) {
				continue
			}
			if _, ok := g.hasKind(i, Nope); ok {
				p.nextBotActAt = delay(1300, 2300) // erst wenn die Karte in der Mitte liegt
			}
		}
	case PhaseFavor:
		if g.favorFrom >= 0 && g.favorFrom < len(g.players) && g.players[g.favorFrom].auto {
			g.players[g.favorFrom].nextBotActAt = delay(1400, 2300)
		}
	case PhaseInsert:
		if g.insertSeat >= 0 && g.insertSeat < len(g.players) && g.players[g.insertSeat].auto {
			g.players[g.insertSeat].nextBotActAt = delay(1600, 2500)
		}
	}
}

// stepBots führt höchstens eine fällige Bot-Aktion aus.
func (g *Game) stepBots(now time.Time) bool {
	for i := range g.players {
		p := &g.players[i]
		if !p.auto || !p.alive || p.nextBotActAt.IsZero() || now.Before(p.nextBotActAt) {
			continue
		}
		p.nextBotActAt = time.Time{}
		switch g.phase {
		case PhaseTurn:
			if i == g.turn {
				g.botPlayTurn(i, now)
				return true
			}
		case PhaseNope:
			g.botDecideNope(i, now)
			return true
		case PhaseFavor:
			if i == g.favorFrom {
				cardID := g.pickFavorCardForBot(i)
				_ = g.GiveFavor(i, cardID, now)
				return true
			}
		case PhaseInsert:
			if i == g.insertSeat {
				idx := g.pickInsertIndexForBot(i)
				_ = g.InsertBoom(i, idx, now)
				return true
			}
		}
	}
	return false
}

func (g *Game) countKind(seat int, kind Kind) int {
	n := 0
	for _, c := range g.players[seat].hand {
		if c.Kind == kind {
			n++
		}
	}
	return n
}

func (g *Game) botPlayTurn(seat int, now time.Time) {
	p := &g.players[seat]
	skill := p.skill
	deckLen := len(g.deck)
	bombs := g.bombsInDeck()
	bombProb := 0.0
	if deckLen > 0 {
		bombProb = float64(bombs) / float64(deckLen)
	}
	myDefuses := g.countKind(seat, Defuse)
	hasDefuse := myDefuses > 0

	topKind, knowsTop := p.bot.known[0]
	nextKind, knowsNext := p.bot.known[1]
	knownBombOnTop := knowsTop && topKind == Boom
	knownSafeOnTop := knowsTop && topKind != Boom
	knownBombSecond := knowsNext && nextKind == Boom
	suspectedBomb := !knowsTop && p.bot.suspectedTopBomb && skill >= 4

	// 1. SICHERE BOMBE AUF #1 -> Ausweichen oder an den Nächsten weiterreichen!
	if knownBombOnTop && (skill >= 2 || g.rng.Float64() < 0.72) {
		if g.botEscapeTopBomb(seat, skill, now) {
			return
		}
		// Keine direkte Fluchtkarte da? Profi versucht noch per 5er/Drilling/Pärchen/Favor
		// ein Skip/Attack/Defuse aufzutreiben, bevor er in die Bombe ziehen muss!
		if skill >= 4 {
			if g.botTryValuePlay(seat, skill, hasDefuse, true, now) {
				return
			}
		}
		_ = g.Draw(seat, now)
		return
	}

	// 2. VERMUTETE BOMBE AUF #1 (Gegner hat gerade versteckt oder nach Sniff Ahead geflohen)
	if suspectedBomb && deckLen > 0 {
		// Erst mit Vorschnüffeln sicher prüfen, falls vorhanden
		if id, ok := g.hasKind(seat, Future); ok {
			if g.Play(seat, []int{id}, -1, "", now) == nil {
				return
			}
		}
		// Ohne Defuse oder auf Skill 5 -> Falle entschärfen (Shuffle) oder weiterreichen (Attack/Skip)
		if !hasDefuse || skill == 5 {
			if id, ok := g.hasKind(seat, Attack); ok && (g.turnsLeft > 1 || skill == 5) {
				if g.Play(seat, []int{id}, -1, "", now) == nil {
					return
				}
			}
			if id, ok := g.hasKind(seat, Skip); ok && g.turnsLeft == 1 {
				if g.Play(seat, []int{id}, -1, "", now) == nil {
					return
				}
			}
			if id, ok := g.hasKind(seat, Shuffle); ok {
				if g.Play(seat, []int{id}, -1, "", now) == nil {
					return
				}
			}
		}
	}

	// 3. KARTENVORTEIL-ZÜGE (5er-Ablage, Drilling, Pärchen, Hundeblick)
	//    Spielt der Bot auch vor einem sicheren Ziehen, damit er erst Ressourcen einsammelt.
	if g.botTryValuePlay(seat, skill, hasDefuse, false, now) {
		return
	}

	// 4. VORSCHNÜFFELN (See the Future) — schlau timen, nie verschwenden wenn #1 schon bekannt!
	if !knowsTop && deckLen > 0 {
		if id, ok := g.hasKind(seat, Future); ok {
			_, hasEscape := g.hasAnyKind(seat, Attack, Skip, Shuffle)
			worthPeeking := false
			switch skill {
			case 5:
				// Grandmaster spart Future im frühen sicheren Spiel und zündet es, sobald Gefahr
				// steigt, er unter Attack-Druck steht oder direkt darauf reagieren kann.
				worthPeeking = g.turnsLeft > 1 || !hasDefuse && bombProb >= 0.10 || bombProb >= 0.16 || (hasEscape && bombProb >= 0.12)
			case 4:
				worthPeeking = g.turnsLeft > 1 || !hasDefuse || bombProb >= 0.12
			case 3:
				worthPeeking = g.turnsLeft > 1 || bombProb >= 0.12 || g.rng.Float64() < 0.45
			case 2:
				worthPeeking = g.rng.Float64() < 0.45
			default:
				worthPeeking = g.rng.Float64() < 0.25
			}
			if worthPeeking && g.Play(seat, []int{id}, -1, "", now) == nil {
				return
			}
		}
	}

	// 5. WISSEN, DASS #1 SICHER IST:
	//    Ab Skill 3 einfach sicher ziehen! Besonders stark auf Skill 4–5, wenn #2 eine Bombe ist:
	//    Durch Ziehen von #1 landet die Bombe direkt oben auf dem Stapel für den nächsten Spieler!
	if knownSafeOnTop && skill >= 3 {
		if knownBombSecond && g.turnsLeft == 1 {
			_ = g.Draw(seat, now)
			return
		}
		_ = g.Draw(seat, now)
		return
	}

	// 6. GEFAHREN-ABWÄGUNG (Attack / Skip / Shuffle im Mid-/Late-Game)
	danger := bombProb
	if !hasDefuse {
		danger *= 1.75
	} else if myDefuses >= 2 && skill >= 4 {
		// Mit 2+ Defuses kann ein Profi deutlich länger sicher Karten horten!
		danger *= 0.65
	}
	if g.turnsLeft > 1 {
		danger += 0.28
	}

	// Skill 4–5 horten Attack/Skip im ungefährlichen Early-Game bewusst statt sie zu verpulvern
	evadeThreshold := []float64{0, 0.58, 0.44, 0.34, 0.26, 0.22}[skill]
	if danger >= evadeThreshold {
		// Unter Attack-Druck (turnsLeft > 1) ist Gegen-Attack mit Abstand am stärksten (+2 stapeln!)
		if id, ok := g.hasKind(seat, Attack); ok && (g.turnsLeft > 1 || danger >= evadeThreshold+0.10) {
			if g.Play(seat, []int{id}, -1, "", now) == nil {
				return
			}
		}
		if id, ok := g.hasKind(seat, Skip); ok {
			if g.Play(seat, []int{id}, -1, "", now) == nil {
				return
			}
		}
		// Shuffle nur spielen, wenn wir NICHT wissen, dass oben sicher ist
		if !knownSafeOnTop {
			if id, ok := g.hasKind(seat, Shuffle); ok && (bombProb >= 0.32 || (!hasDefuse && bombProb >= 0.22)) {
				if skill >= 3 || g.rng.Float64() < 0.55 {
					if g.Play(seat, []int{id}, -1, "", now) == nil {
						return
					}
				}
			}
		}
	}

	// 7. Zug beenden durch Ziehen
	_ = g.Draw(seat, now)
}

func (g *Game) hasAnyKind(seat int, kinds ...Kind) (int, bool) {
	for _, k := range kinds {
		if id, ok := g.hasKind(seat, k); ok {
			return id, true
		}
	}
	return 0, false
}

// botEscapeTopBomb spielt die beste Fluchtkarte bei bekannter Bombe auf #1.
func (g *Game) botEscapeTopBomb(seat, skill int, now time.Time) bool {
	// Attack ist die stärkste Waffe: drückt dem nächsten Spieler direkt die Bombe + 2 Züge rein!
	if id, ok := g.hasKind(seat, Attack); ok {
		if skill >= 3 || g.rng.Float64() < 0.7 {
			if g.Play(seat, []int{id}, -1, "", now) == nil {
				return true
			}
		}
	}
	// Skip lässt die Bombe oben liegen (viel stärker als Shuffle!)
	if id, ok := g.hasKind(seat, Skip); ok {
		if g.Play(seat, []int{id}, -1, "", now) == nil {
			return true
		}
	}
	// Shuffle als letzte Rettung
	if id, ok := g.hasKind(seat, Shuffle); ok {
		if g.Play(seat, []int{id}, -1, "", now) == nil {
			return true
		}
	}
	return false
}

// botTryValuePlay spielt 5er-Kombo, Drilling, Pärchen oder Hundeblick nach Skill-Stufe.
func (g *Game) botTryValuePlay(seat, skill int, hasDefuse, desperate bool, now time.Time) bool {
	// 1. 5er-Kombo aus der Ablage (ab Skill 3)
	if skill >= 3 && len(g.discard) > 0 {
		if wanted, ok := g.pickDiscardSalvageForBot(seat, hasDefuse, desperate); ok {
			if five := g.findFiveDistinct(seat, desperate || (wanted == Defuse && !hasDefuse)); len(five) == 5 {
				if g.Play(seat, five, -1, wanted, now) == nil {
					return true
				}
			}
		}
	}

	// 2. Drilling (3 gleiche Karten)
	if triple := g.findCombo(seat, 3, skill >= 4); len(triple) == 3 {
		target, wanted := g.pickTripleTargetAndWanted(seat, skill, desperate)
		if target >= 0 {
			if g.Play(seat, triple, target, wanted, now) == nil {
				return true
			}
		}
	}

	// 3. Pärchen (2 gleiche Karten -> Zufallskarte klauen)
	pairChance := []float64{0, 0.45, 0.65, 0.85, 0.96, 1.0}[skill]
	if desperate {
		pairChance = 1.0
	}
	if pair := g.findCombo(seat, 2, true); len(pair) == 2 && g.rng.Float64() < pairChance {
		if target := g.pickPairTarget(seat, skill); target >= 0 {
			if g.Play(seat, pair, target, "", now) == nil {
				return true
			}
		}
	}

	// 4. Hundeblick (Favor)
	favorChance := []float64{0, 0.40, 0.65, 0.85, 0.95, 1.0}[skill]
	if desperate {
		favorChance = 1.0
	}
	if id, ok := g.hasKind(seat, Favor); ok && g.rng.Float64() < favorChance {
		if target := g.pickFavorTarget(seat, skill); target >= 0 {
			if g.Play(seat, []int{id}, target, "", now) == nil {
				return true
			}
		}
	}
	return false
}

func (g *Game) botDecideNope(seat int, now time.Time) {
	act := g.pending
	if act == nil || act.LastActor == seat {
		return
	}
	p := &g.players[seat]
	skill := p.skill
	isCurrentlyCancelled := act.Nopes%2 == 1

	topKind, knowsTop := p.bot.known[0]
	knownBombOnTop := knowsTop && topKind == Boom
	suspectedBomb := !knowsTop && p.bot.suspectedTopBomb && skill >= 4

	shouldNope := false
	if !isCurrentlyCancelled {
		nextSeat := g.nextAlive(act.Actor)
		targetsMe := act.Target == seat
		attacksMe := act.Action == string(Attack) && nextSeat == seat
		myDefuses := g.countKind(seat, Defuse)

		switch {
		case act.Action == "triple" && targetsMe:
			_, haveWanted := g.hasKind(seat, act.Wanted)
			if !haveWanted {
				// Ab Skill 2 verschwendet kein Bot ein Nope, wenn er die Karte gar nicht hat
				if skill >= 2 {
					break
				}
				shouldNope = g.rng.Float64() < 0.08
				break
			}
			chance := []float64{0, 0.35, 0.60, 0.85, 0.96, 1.0}[skill]
			if act.Wanted != Defuse && act.Wanted != Attack && act.Wanted != Nope && skill >= 4 {
				chance *= 0.65 // Profi spart Nope bei unwichtigen Karten
			}
			shouldNope = g.rng.Float64() < chance

		case act.Action == "five" && act.Actor != seat:
			// Wenn ein Gegner sich ein Bauch-kraulen aus der Ablage holt -> auf hohem Skill unbedingt stoppen!
			if act.Wanted == Defuse && skill >= 4 {
				chance := []float64{0, 0, 0, 0, 0.85, 0.96}[skill]
				shouldNope = g.rng.Float64() < chance
			}

		case attacksMe:
			// Wenn Skill 5 selbst ein Attack auf der Hand hat und der nächste nach ihm 0 Defuses hat,
			// kann er manchmal lieber durchlassen und +2 weiterstapeln; sonst konsequent nopen!
			chance := []float64{0, 0.30, 0.52, 0.78, 0.92, 0.96}[skill]
			if knownBombOnTop && skill >= 3 {
				chance = 1.0 // Niemals eine Attacke mit bekannter Bombe oben durchlassen!
			}
			shouldNope = g.rng.Float64() < chance

		case act.Action == "pair" && targetsMe:
			handLen := len(p.hand)
			if skill >= 4 {
				// Präzise Risiko-Abwägung: Wie hoch ist die Chance, dass der Gegner mein Defuse trifft?
				if myDefuses > 0 && handLen <= 4 {
					shouldNope = g.rng.Float64() < 0.90
				} else if myDefuses > 0 && handLen <= 6 {
					shouldNope = g.rng.Float64() < 0.55
				} else if handLen <= 2 {
					shouldNope = g.rng.Float64() < 0.70
				}
			} else {
				chance := []float64{0, 0.15, 0.30, 0.48, 0.65, 0.80}[skill]
				if myDefuses > 0 && handLen <= 4 && skill >= 3 {
					chance += 0.25
				}
				shouldNope = g.rng.Float64() < chance
			}

		case act.Action == string(Favor) && targetsMe:
			// Nur nopen, wenn man fast nur noch wertvolle Karten (z. B. Defuse) abgeben könnte
			if skill >= 4 && len(p.hand) <= 2 && myDefuses > 0 {
				shouldNope = g.rng.Float64() < 0.85
			} else if skill == 3 && len(p.hand) == 1 && myDefuses > 0 {
				shouldNope = g.rng.Float64() < 0.75
			}

		case act.Action == string(Skip) || act.Action == string(Shuffle) || act.Action == string(Attack):
			// TÖDLICHE FALLE (Skill 4–5): Wir WISSEN (oder ahnen im Late-Game), dass oben eine Bombe
			// liegt, und der Gegner will gerade entkommen -> NOPE zwingt ihn direkt in die Bombe!
			if knownBombOnTop && skill >= 4 {
				chance := 0.88
				if skill == 5 {
					chance = 0.98
				}
				shouldNope = g.rng.Float64() < chance
			} else if (suspectedBomb || len(g.deck) <= 5) && skill >= 4 {
				chance := 0.50
				if skill == 5 {
					chance = 0.72
				}
				if act.Actor < len(p.bot.estDefuses) && p.bot.estDefuses[act.Actor] == 0 {
					chance += 0.22 // Gegner hat kein Defuse mehr -> sofort tödlich!
				}
				shouldNope = g.rng.Float64() < chance
			}
			// Skill 1–3 werfen hier KEIN Nope sinnlos weg!
		}
	} else {
		// Aktion wurde gerade ge-noped -> Counter-Nope ("Yup!") für eigene starke Züge!
		if act.Actor == seat {
			critical := act.Action == string(Attack) ||
				(act.Action == "triple" && act.Wanted == Defuse) ||
				(act.Action == "five" && act.Wanted == Defuse) ||
				((act.Action == string(Skip) || act.Action == string(Shuffle)) && (knownBombOnTop || len(g.deck) <= 6))
			if critical {
				chance := []float64{0, 0.20, 0.40, 0.68, 0.88, 0.96}[skill]
				shouldNope = g.rng.Float64() < chance
			}
		}
	}

	if shouldNope {
		if g.PlayNope(seat, now) == nil {
			return
		}
	}
	_ = g.PassNope(seat, now)
}

func (g *Game) findCombo(seat, need int, breedsFirst bool) []int {
	byKind := map[Kind][]int{}
	for _, c := range g.players[seat].hand {
		if c.Kind == Boom {
			continue
		}
		byKind[c.Kind] = append(byKind[c.Kind], c.ID)
	}
	for _, k := range []Kind{Pug, Corgi, Shiba, Dachshund, Poodle} {
		if len(byKind[k]) >= need {
			return byKind[k][:need]
		}
	}
	if breedsFirst && need == 2 {
		return nil
	}
	for _, k := range []Kind{Favor, Shuffle, Future, Skip} {
		if len(byKind[k]) >= need {
			return byKind[k][:need]
		}
	}
	return nil
}

func (g *Game) pickTripleTargetAndWanted(actor, skill int, desperate bool) (int, Kind) {
	candidates := g.aliveTargetsWithCards(actor)
	if len(candidates) == 0 {
		return -1, ""
	}
	if skill <= 2 {
		target := candidates[g.rng.Intn(len(candidates))]
		useful := []Kind{Defuse, Attack, Skip, Nope}
		return target, useful[g.rng.Intn(len(useful))]
	}
	p := &g.players[actor]
	// Wenn wir in akuter Bombennot ohne Fluchtkarte sind: Skip/Attack fordern!
	if desperate && skill >= 4 {
		best := candidates[0]
		for _, c := range candidates[1:] {
			if len(g.players[c].hand) > len(g.players[best].hand) {
				best = c
			}
		}
		return best, Attack
	}
	// Skill 4–5 zielen auf den Gegner, der laut Defuse-Counting noch ein Bauch-kraulen hat!
	bestDefTarget := -1
	bestScore := -1
	for _, c := range candidates {
		est := 0
		if c < len(p.bot.estDefuses) {
			est = p.bot.estDefuses[c]
		}
		if est > 0 {
			score := est*100 + len(g.players[c].hand)
			if score > bestScore {
				bestScore = score
				bestDefTarget = c
			}
		}
	}
	if bestDefTarget >= 0 {
		return bestDefTarget, Defuse
	}
	// Niemand hat mehr ein geschätztes Defuse -> Attack oder Nope vom reichsten Gegner fordern!
	richest := candidates[0]
	for _, c := range candidates[1:] {
		if len(g.players[c].hand) > len(g.players[richest].hand) {
			richest = c
		}
	}
	if skill >= 4 {
		return richest, Attack
	}
	return richest, Defuse
}

func (g *Game) pickPairTarget(actor, skill int) int {
	candidates := g.aliveTargetsWithCards(actor)
	if len(candidates) == 0 {
		return -1
	}
	if skill <= 2 {
		return candidates[g.rng.Intn(len(candidates))]
	}
	p := &g.players[actor]
	if skill >= 4 {
		// Höchste Trefferwahrscheinlichkeit auf ein gegnerisches Defuse (estDefuses / Handgröße)!
		best := candidates[0]
		bestProb := -1.0
		for _, c := range candidates {
			est := 0
			if c < len(p.bot.estDefuses) {
				est = p.bot.estDefuses[c]
			}
			prob := float64(est) / float64(max(1, len(g.players[c].hand)))
			if prob > bestProb {
				bestProb = prob
				best = c
			}
		}
		if bestProb > 0 {
			return best
		}
	}
	// Fallback: Gegner mit den meisten Karten (oder knappster Hand)
	best := candidates[0]
	for _, c := range candidates[1:] {
		if len(g.players[c].hand) > len(g.players[best].hand) {
			best = c
		}
	}
	return best
}

func (g *Game) pickFavorTarget(actor, skill int) int {
	candidates := g.aliveTargetsWithCards(actor)
	if len(candidates) == 0 {
		return -1
	}
	if skill <= 2 {
		return candidates[g.rng.Intn(len(candidates))]
	}
	// Bei Hundeblick wählt der Gegner selbst: Wer am WENIGSTEN Karten hat, muss eher was Gutes abgeben!
	if skill >= 4 {
		best := candidates[0]
		for _, c := range candidates[1:] {
			if len(g.players[c].hand) < len(g.players[best].hand) {
				best = c
			}
		}
		return best
	}
	best := candidates[0]
	for _, c := range candidates[1:] {
		if len(g.players[c].hand) > len(g.players[best].hand) {
			best = c
		}
	}
	return best
}

func (g *Game) aliveTargetsWithCards(actor int) []int {
	var out []int
	for i, p := range g.players {
		if i != actor && p.alive && len(p.hand) > 0 {
			out = append(out, i)
		}
	}
	return out
}

func (g *Game) pickFavorCardForBot(seat int) int {
	hand := g.players[seat].hand
	if len(hand) == 0 {
		return 0
	}
	skill := g.players[seat].skill
	if skill == 1 && g.rng.Float64() < 0.12 {
		return hand[g.rng.Intn(len(hand))].ID
	}

	counts := map[Kind]int{}
	for _, c := range hand {
		counts[c.Kind]++
	}
	rank := func(k Kind) int {
		switch k {
		case Defuse:
			return 100
		case Attack:
			return 78
		case Nope:
			return 74
		case Skip:
			return 58
		case Future:
			return 46
		case Shuffle:
			return 36
		case Favor:
			return 30
		default:
			if counts[k] >= 3 && skill >= 3 {
				return 52 // Drilling auf keinen Fall aufbrechen!
			}
			if counts[k] >= 2 && skill >= 3 {
				return 32
			}
			return 10
		}
	}
	worst := hand[0]
	for _, c := range hand[1:] {
		if rank(c.Kind) < rank(worst.Kind) {
			worst = c
		}
	}
	return worst.ID
}

func (g *Game) pickInsertIndexForBot(seat int) int {
	n := len(g.deck)
	if n == 0 {
		return 0
	}
	p := &g.players[seat]
	skill := p.skill

	// Wenn wir selbst noch weitere Züge haben (z. B. nach Attack), legen wir die Bombe
	// nicht direkt auf unseren eigenen nächsten Zug (außer Skill 5 hat noch Attack/Skip).
	if g.turnsLeft > 1 {
		_, hasEscape := g.hasAnyKind(seat, Attack, Skip)
		if skill == 5 && hasEscape {
			return 0 // Direkt oben drauf und sofort per Attack/Skip weiterschieben!
		}
		safeIdx := min(g.turnsLeft-1, n)
		if skill <= 2 && safeIdx < n {
			return safeIdx + g.rng.Intn(n-safeIdx+1)
		}
		return safeIdx
	}

	if skill == 1 {
		return g.rng.Intn(n + 1)
	}
	if skill == 2 {
		half := max(1, (n+1)/2)
		return g.rng.Intn(min(half, n) + 1)
	}
	if skill == 3 {
		limit := max(1, n/3)
		return g.rng.Intn(min(limit, n) + 1)
	}

	// Skill 4–5: gezielter Kill-Shot auf den nächsten Gegner ohne Defuse!
	next1 := g.nextAlive(seat)
	next2 := g.nextAlive(next1)
	next1Def := 1
	if next1 >= 0 && next1 < len(p.bot.estDefuses) {
		next1Def = p.bot.estDefuses[next1]
	}
	next2Def := 1
	if next2 >= 0 && next2 < len(p.bot.estDefuses) {
		next2Def = p.bot.estDefuses[next2]
	}

	if skill == 5 {
		if next1Def == 0 {
			return 0 // 100 % Kill-Shot direkt auf #1!
		}
		if next2 != seat && next2 != next1 && next2Def == 0 && n >= 1 && g.rng.Float64() < 0.72 {
			return 1 // Überspringt next1 mit Defuse und trifft den schutzlosen next2!
		}
		if g.rng.Float64() < 0.85 {
			return 0 // Zwingt next1 sofort, sein Defuse zu verbrennen
		}
		return min(1, n)
	}

	// Skill 4
	if next1Def == 0 {
		return 0
	}
	r := g.rng.Float64()
	if r < 0.65 {
		return 0
	}
	if r < 0.90 {
		return min(1, n)
	}
	return min(2, n)
}

func (g *Game) pickDiscardSalvageForBot(seat int, hasDefuse, desperate bool) (Kind, bool) {
	skill := g.players[seat].skill
	has := func(k Kind) bool {
		return slices.ContainsFunc(g.discard, func(c Card) bool { return c.Kind == k })
	}
	if desperate {
		for _, k := range []Kind{Attack, Skip, Defuse, Shuffle} {
			if has(k) {
				return k, true
			}
		}
	}
	if has(Defuse) && (!hasDefuse || skill >= 4) {
		return Defuse, true
	}
	if skill >= 4 && !hasDefuse {
		for _, k := range []Kind{Attack, Nope, Skip} {
			if has(k) {
				return k, true
			}
		}
	}
	return "", false
}

// findFiveDistinct sammelt 5 unterschiedliche Karten (bevorzugt Rassekarten; Defuse wird nie geopfert).
func (g *Game) findFiveDistinct(seat int, desperate bool) []int {
	hand := g.players[seat].hand
	byKind := map[Kind]int{}
	for _, c := range hand {
		if c.Kind == Boom || c.Kind == Defuse {
			continue
		}
		if _, exists := byKind[c.Kind]; !exists {
			byKind[c.Kind] = c.ID
		}
	}
	order := []Kind{Pug, Corgi, Shiba, Dachshund, Poodle}
	if desperate {
		order = append(order, Favor, Shuffle, Future, Skip, Nope, Attack)
	}
	ids := make([]int, 0, 5)
	for _, k := range order {
		if id, ok := byKind[k]; ok {
			ids = append(ids, id)
			if len(ids) == 5 {
				return ids
			}
		}
	}
	return nil
}
