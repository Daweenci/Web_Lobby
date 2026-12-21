// Package blanked enthält die Regeln für das 18+-Lückentext-Kartenspiel:
// Jede Runde liegt eine schwarze Frage-/Lückentext-Karte aus. Ein wechselnder Judge
// wählt anonym die lustigste Kombination der weißen Handkarten (5 Karten auf der Hand).
// Bots spielen über getrennte KI-Aufrufe (Kartenwahl ohne Judge-Bias, anonymes Judging,
// optionaler Chat nach der Auflösung). Einmal pro Runde kann einstimmig ein kompletter
// Handtausch (5 neue Karten für alle) abgestimmt werden.
package blanked

import (
	"errors"
	"math/rand"
	"slices"
	"time"
)

const (
	MinSeats = 3
	MaxSeats = 4
	HandSize = 5
	WinScore = 5
)

// Zeiten je Abschnitt. Variablen für schnelle Tests.
var (
	PickTime      = 45 * time.Second
	JudgeTime     = 35 * time.Second
	RevealTime    = 8 * time.Second
	BotJudgeDelay = 5 * time.Second // Lesezeit, bevor ein Bot-Judge den Sieger kürt
	BotVoteMin    = 700 * time.Millisecond
	BotVoteMax    = 2100 * time.Millisecond
)

type Phase string

const (
	PhasePick   Phase = "pick"
	PhaseJudge  Phase = "judge"
	PhaseReveal Phase = "reveal"
	PhaseDone   Phase = "done"
)

var (
	ErrNotNow         = errors.New("You cannot do that right now")
	ErrIsJudge        = errors.New("You are the judge this round")
	ErrNotJudge       = errors.New("Only the judge can pick the winner")
	ErrAlreadyPicked  = errors.New("You already submitted your card")
	ErrInvalidCards   = errors.New("Pick the right number of cards from your hand")
	ErrInvalidEntry   = errors.New("Invalid choice")
	ErrRedrawUsed     = errors.New("Hands were already redrawn this round")
	ErrGameOver       = errors.New("The game is already over")
)

type BlackCard struct {
	ID   int    `json:"id"`
	Text string `json:"text"`
	Pick int    `json:"pick"`
}

type WhiteCard struct {
	ID   int    `json:"id"`
	Text string `json:"text"`
}

type Seat struct {
	ID   string
	Auto bool
}

type seat struct {
	Seat
	hand       []WhiteCard
	score      int
	submitted  bool
	picked     []WhiteCard
	planned    []int     // geplante Hand-Indizes für Bots (aus Call 1)
	submitAt   time.Time // wann ein Bot abgibt
	redrawVote bool
	botVoteAt  time.Time // wann ein Bot für Handtausch stimmt
}

type entry struct {
	seat  int
	cards []WhiteCard
}

// WinRecord merkt sich die Sieger-Kombination jeder Runde für die Endübersicht.
type WinRecord struct {
	Round  int         `json:"round"`
	Black  BlackCard   `json:"black"`
	Cards  []WhiteCard `json:"cards"`
	Winner int         `json:"winner"`
	Judge  int         `json:"judge"`
}

// BotHand beschreibt die Hand eines Bots für Call 1 (Kartenwahl).
type BotHand struct {
	Seat int
	ID   string
	Hand []WhiteCard
}

// BotPickTask startet Call 1 für alle spielenden Bots einer Runde.
type BotPickTask struct {
	Round   int
	PickGen int
	Black   BlackCard
	Bots    []BotHand
}

// AnonymousEntry ist eine anonymisierte Abgabe für Call 2 (Bot-Judge).
type AnonymousEntry struct {
	Index int
	Cards []WhiteCard
}

// BotJudgeTask startet Call 2 für einen Bot-Judge — streng ohne Spielernamen.
type BotJudgeTask struct {
	Round     int
	JudgeSeat int
	JudgeID   string
	Black     BlackCard
	Entries   []AnonymousEntry
}

// RevealedEntry gehört zu RevealInfo für Call 3 (optionaler Chat nach Auflösung).
type RevealedEntry struct {
	Seat   int
	Cards  []WhiteCard
	Winner bool
}

// RevealInfo fasst eine aufgelöste Runde für den Spiel-Chat zusammen.
type RevealInfo struct {
	Round      int
	Black      BlackCard
	JudgeSeat  int
	WinnerSeat int
	Entries    []RevealedEntry
}

type Game struct {
	seats        []seat
	rng          *rand.Rand
	now          time.Time
	round        int
	pickGen      int // steigt bei jedem Handtausch, damit alte Bot-Picks verworfen werden
	phase        Phase
	until        time.Time
	judge        int
	black        BlackCard
	blackDeck    []BlackCard
	blackDiscard []BlackCard
	whiteDeck    []WhiteCard
	whiteDiscard []WhiteCard

	entries          []entry // gemischt für PhaseJudge / PhaseReveal
	roundWinner      int     // Index in entries, -1 solange offen
	botJudgeChoice   int     // gewählter Index in entries vom Bot-Judge, -1 bis Call 2 fertig
	botJudgeAt       time.Time
	redrawUsed       bool
	redrawCount      int
	highlights       []WinRecord
	winner           int // Gewinner-Platz bei PhaseDone, sonst -1
	dirty            bool
	needBotPicks     bool
	needBotJudge     bool
	pendingReveal    *RevealInfo
}

func New(seats []Seat, rng *rand.Rand, now time.Time) *Game {
	g := &Game{
		rng:            rng,
		now:            now,
		roundWinner:    -1,
		botJudgeChoice: -1,
		winner:         -1,
	}
	g.blackDeck = slices.Clone(defaultBlackDeck)
	g.whiteDeck = slices.Clone(defaultWhiteDeck)
	g.shuffleBlack()
	g.shuffleWhite()
	for _, s := range seats {
		st := seat{Seat: s}
		st.hand = g.drawWhite(HandSize)
		g.seats = append(g.seats, st)
	}
	g.judge = rng.Intn(len(g.seats))
	g.startRound(0)
	return g
}

func (g *Game) shuffleBlack() {
	g.rng.Shuffle(len(g.blackDeck), func(i, j int) { g.blackDeck[i], g.blackDeck[j] = g.blackDeck[j], g.blackDeck[i] })
}

func (g *Game) shuffleWhite() {
	g.rng.Shuffle(len(g.whiteDeck), func(i, j int) { g.whiteDeck[i], g.whiteDeck[j] = g.whiteDeck[j], g.whiteDeck[i] })
}

func (g *Game) drawBlack() BlackCard {
	if len(g.blackDeck) == 0 {
		g.blackDeck, g.blackDiscard = g.blackDiscard, nil
		g.shuffleBlack()
	}
	if len(g.blackDeck) == 0 {
		g.blackDeck = slices.Clone(defaultBlackDeck)
		g.shuffleBlack()
	}
	c := g.blackDeck[len(g.blackDeck)-1]
	g.blackDeck = g.blackDeck[:len(g.blackDeck)-1]
	return c
}

func (g *Game) drawWhite(n int) []WhiteCard {
	out := make([]WhiteCard, 0, n)
	for range n {
		if len(g.whiteDeck) == 0 {
			g.whiteDeck, g.whiteDiscard = g.whiteDiscard, nil
			g.shuffleWhite()
		}
		if len(g.whiteDeck) == 0 {
			g.whiteDeck = slices.Clone(defaultWhiteDeck)
			g.shuffleWhite()
		}
		c := g.whiteDeck[len(g.whiteDeck)-1]
		g.whiteDeck = g.whiteDeck[:len(g.whiteDeck)-1]
		out = append(out, c)
	}
	return out
}

func (g *Game) startRound(round int) {
	if round > 0 {
		g.blackDiscard = append(g.blackDiscard, g.black)
		g.judge = (g.judge + 1) % len(g.seats)
	}
	g.round = round
	g.pickGen++
	g.phase = PhasePick
	g.until = g.now.Add(PickTime)
	g.black = g.drawBlack()
	g.entries = nil
	g.roundWinner = -1
	g.botJudgeChoice = -1
	g.botJudgeAt = time.Time{}
	g.redrawUsed = false
	g.needBotJudge = false

	hasAutoSubmitter := false
	for i := range g.seats {
		s := &g.seats[i]
		s.submitted = false
		s.picked = nil
		s.planned = nil
		s.submitAt = time.Time{}
		s.redrawVote = false
		s.botVoteAt = time.Time{}
		if need := HandSize - len(s.hand); need > 0 {
			s.hand = append(s.hand, g.drawWhite(need)...)
		}
		if i != g.judge && s.Auto {
			hasAutoSubmitter = true
		}
	}
	g.needBotPicks = hasAutoSubmitter
	g.dirty = true
}

func (g *Game) Over() bool { return g.phase == PhaseDone }

func (g *Game) SeatOf(id string) int {
	for i, s := range g.seats {
		if s.ID == id {
			return i
		}
	}
	return -1
}

// SetAuto schaltet einen Platz auf Computersteuerung um (oder zurück).
func (g *Game) SetAuto(seatIdx int, auto bool) {
	if seatIdx < 0 || seatIdx >= len(g.seats) {
		return
	}
	s := &g.seats[seatIdx]
	if s.Auto == auto {
		return
	}
	s.Auto = auto
	if auto {
		switch g.phase {
		case PhasePick:
			if seatIdx != g.judge && !s.submitted && s.submitAt.IsZero() {
				g.scheduleFallbackPick(seatIdx)
			}
		case PhaseJudge:
			if seatIdx == g.judge && g.botJudgeChoice < 0 {
				g.needBotJudge = true
				if g.botJudgeAt.IsZero() {
					g.botJudgeAt = g.now.Add(BotJudgeDelay)
				}
			}
		}
	} else {
		// Rückkehrende Spieler erben weder Bot-Stimmen noch alte Bot-Timer
		s.redrawVote = false
		s.botVoteAt = time.Time{}
		s.planned = nil
		s.submitAt = time.Time{}
		if seatIdx == g.judge {
			g.botJudgeChoice = -1
			g.botJudgeAt = time.Time{}
			g.needBotJudge = false
		}
	}
	g.updateRedrawBotVotes()
	g.dirty = true
}

func (g *Game) scheduleFallbackPick(seatIdx int) {
	s := &g.seats[seatIdx]
	s.planned = g.randomHandIndices(len(s.hand), g.black.Pick)
	s.submitAt = g.now.Add(g.botSubmitDelay())
}

func (g *Game) botSubmitDelay() time.Duration {
	if g.allHumansSubmitted() {
		return 600*time.Millisecond + time.Duration(g.rng.Int63n(int64(1200*time.Millisecond)))
	}
	return 2500*time.Millisecond + time.Duration(g.rng.Int63n(int64(6*time.Second)))
}

func (g *Game) allHumansSubmitted() bool {
	for i, s := range g.seats {
		if i != g.judge && !s.Auto && !s.submitted {
			return false
		}
	}
	return true
}

// Submit gibt 1 oder 2 Karten (per Karten-ID in gewünschter Reihenfolge) ab.
func (g *Game) Submit(seatIdx int, cardIDs []int, now time.Time) error {
	g.Advance(now)
	if g.phase != PhasePick {
		return ErrNotNow
	}
	if seatIdx < 0 || seatIdx >= len(g.seats) {
		return ErrNotNow
	}
	if seatIdx == g.judge {
		return ErrIsJudge
	}
	s := &g.seats[seatIdx]
	if s.submitted {
		return ErrAlreadyPicked
	}
	if len(cardIDs) != g.black.Pick {
		return ErrInvalidCards
	}
	indices := make([]int, 0, len(cardIDs))
	for _, id := range cardIDs {
		idx := slices.IndexFunc(s.hand, func(c WhiteCard) bool { return c.ID == id })
		if idx < 0 || slices.Contains(indices, idx) {
			return ErrInvalidCards
		}
		indices = append(indices, idx)
	}
	g.commitPick(seatIdx, indices)
	// Wenn jetzt alle Menschen abgegeben haben, sollen Bots mit geplanter Karte nicht mehr lange trödeln
	if g.allHumansSubmitted() {
		capAt := g.now.Add(1600 * time.Millisecond)
		for i := range g.seats {
			if i != g.judge && g.seats[i].Auto && !g.seats[i].submitted && !g.seats[i].submitAt.IsZero() && g.seats[i].submitAt.After(capAt) {
				g.seats[i].submitAt = g.now.Add(400*time.Millisecond + time.Duration(g.rng.Int63n(int64(1200*time.Millisecond))))
			}
		}
	}
	g.maybeEnterJudge()
	return nil
}

func (g *Game) commitPick(seatIdx int, indices []int) {
	s := &g.seats[seatIdx]
	picked := make([]WhiteCard, 0, len(indices))
	for _, idx := range indices {
		picked = append(picked, s.hand[idx])
	}
	// Von hinten löschen, damit die Indizes stabil bleiben
	sorted := slices.Clone(indices)
	slices.Sort(sorted)
	for i := len(sorted) - 1; i >= 0; i-- {
		s.hand = slices.Delete(s.hand, sorted[i], sorted[i]+1)
	}
	s.picked = picked
	s.submitted = true
	s.planned = nil
	s.submitAt = time.Time{}
	g.dirty = true
}

func (g *Game) maybeEnterJudge() {
	if g.phase != PhasePick {
		return
	}
	for i, s := range g.seats {
		if i != g.judge && !s.submitted {
			return
		}
	}
	g.enterJudge()
}

func (g *Game) enterJudge() {
	g.entries = nil
	for i, s := range g.seats {
		if i == g.judge {
			continue
		}
		if !s.submitted {
			idx := s.planned
			if !validHandIndices(idx, len(s.hand), g.black.Pick) {
				idx = g.randomHandIndices(len(s.hand), g.black.Pick)
			}
			g.commitPick(i, idx)
		}
		g.entries = append(g.entries, entry{seat: i, cards: slices.Clone(g.seats[i].picked)})
	}
	g.rng.Shuffle(len(g.entries), func(i, j int) { g.entries[i], g.entries[j] = g.entries[j], g.entries[i] })
	g.phase = PhaseJudge
	g.until = g.now.Add(JudgeTime)
	g.roundWinner = -1
	g.botJudgeChoice = -1
	g.needBotPicks = false
	if g.seats[g.judge].Auto {
		g.needBotJudge = true
		g.botJudgeAt = g.now.Add(BotJudgeDelay)
	} else {
		g.needBotJudge = false
		g.botJudgeAt = time.Time{}
	}
	g.dirty = true
}

// PickWinner lässt den menschlichen Judge den Sieger wählen.
func (g *Game) PickWinner(seatIdx, entryIdx int, now time.Time) error {
	g.Advance(now)
	if g.phase != PhaseJudge {
		return ErrNotNow
	}
	if seatIdx != g.judge {
		return ErrNotJudge
	}
	if entryIdx < 0 || entryIdx >= len(g.entries) {
		return ErrInvalidEntry
	}
	g.enterReveal(entryIdx)
	return nil
}

func (g *Game) enterReveal(entryIdx int) {
	if len(g.entries) == 0 {
		g.startRound(g.round + 1)
		return
	}
	if entryIdx < 0 || entryIdx >= len(g.entries) {
		entryIdx = g.rng.Intn(len(g.entries))
	}
	g.roundWinner = entryIdx
	winSeat := g.entries[entryIdx].seat
	g.seats[winSeat].score++

	rec := WinRecord{
		Round:  g.round,
		Black:  g.black,
		Cards:  slices.Clone(g.entries[entryIdx].cards),
		Winner: winSeat,
		Judge:  g.judge,
	}
	g.highlights = append(g.highlights, rec)

	revealed := make([]RevealedEntry, len(g.entries))
	for i, e := range g.entries {
		revealed[i] = RevealedEntry{
			Seat:   e.seat,
			Cards:  slices.Clone(e.cards),
			Winner: i == entryIdx,
		}
		g.whiteDiscard = append(g.whiteDiscard, e.cards...)
	}
	g.pendingReveal = &RevealInfo{
		Round:      g.round,
		Black:      g.black,
		JudgeSeat:  g.judge,
		WinnerSeat: winSeat,
		Entries:    revealed,
	}
	g.phase = PhaseReveal
	g.until = g.now.Add(RevealTime)
	g.needBotJudge = false
	g.botJudgeAt = time.Time{}
	g.dirty = true
}

// ApplyBotPicks trägt die von Gemini Call 1 gewählten Hand-Indizes je Bot ein.
// Veraltete Antworten (andere Runde oder nach einem Handtausch) werden ignoriert.
func (g *Game) ApplyBotPicks(round, pickGen int, picks map[int][]int, now time.Time) {
	g.Advance(now)
	if g.phase != PhasePick || g.round != round || g.pickGen != pickGen {
		return
	}
	for i := range g.seats {
		s := &g.seats[i]
		if i == g.judge || !s.Auto || s.submitted {
			continue
		}
		chosen := picks[i]
		if !validHandIndices(chosen, len(s.hand), g.black.Pick) {
			chosen = g.randomHandIndices(len(s.hand), g.black.Pick)
		}
		s.planned = slices.Clone(chosen)
		s.submitAt = g.now.Add(g.botSubmitDelay())
	}
	g.dirty = true
}

// ApplyBotJudge trägt die anonyme Entscheidung von Gemini Call 2 ein.
func (g *Game) ApplyBotJudge(round, entryIdx int, now time.Time) {
	g.Advance(now)
	if g.phase != PhaseJudge || g.round != round || !g.seats[g.judge].Auto {
		return
	}
	if entryIdx < 0 || entryIdx >= len(g.entries) {
		entryIdx = g.rng.Intn(len(g.entries))
	}
	g.botJudgeChoice = entryIdx
	if g.botJudgeAt.IsZero() {
		g.botJudgeAt = g.now
	}
	// Wenn die Lesezeit schon um ist, sofort auflösen
	if !g.now.Before(g.botJudgeAt) {
		g.enterReveal(g.botJudgeChoice)
	}
	g.dirty = true
}

// VoteRedraw setzt oder zieht die Stimme eines Spielers für den kompletten Handtausch
// zurück (1x pro Runde). Bots stimmen erst nach allen echten Spielern zeitversetzt zu.
func (g *Game) VoteRedraw(seatIdx int, yes bool, now time.Time) error {
	g.Advance(now)
	if g.phase == PhaseDone {
		return ErrGameOver
	}
	if g.redrawUsed {
		return ErrRedrawUsed
	}
	if seatIdx < 0 || seatIdx >= len(g.seats) {
		return ErrNotNow
	}
	g.seats[seatIdx].redrawVote = yes
	g.updateRedrawBotVotes()
	g.dirty = true
	return nil
}

func (g *Game) allHumansVotedRedraw() (allYes bool, hasHuman bool) {
	for _, s := range g.seats {
		if s.Auto {
			continue
		}
		hasHuman = true
		if !s.redrawVote {
			return false, true
		}
	}
	return hasHuman, hasHuman
}

func (g *Game) updateRedrawBotVotes() {
	if g.redrawUsed || g.phase == PhaseDone {
		return
	}
	want, hasHuman := g.allHumansVotedRedraw()
	if !hasHuman {
		return
	}
	for i := range g.seats {
		s := &g.seats[i]
		if !s.Auto {
			continue
		}
		if !want {
			s.redrawVote = false
			s.botVoteAt = time.Time{}
		} else if !s.redrawVote && s.botVoteAt.IsZero() {
			delay := BotVoteMin
			if span := BotVoteMax - BotVoteMin; span > 0 {
				delay += time.Duration(g.rng.Int63n(int64(span)))
			}
			s.botVoteAt = g.now.Add(delay)
		}
	}
	g.maybeExecuteRedraw()
}

func (g *Game) maybeExecuteRedraw() {
	if g.redrawUsed || g.phase == PhaseDone {
		return
	}
	for _, s := range g.seats {
		if !s.redrawVote {
			return
		}
	}
	g.executeRedraw()
}

// executeRedraw wirft alle Hände ab und zieht für jeden Spieler 5 frische Karten.
func (g *Game) executeRedraw() {
	g.redrawUsed = true
	g.redrawCount++
	hasAutoSubmitter := false
	for i := range g.seats {
		s := &g.seats[i]
		s.redrawVote = false
		s.botVoteAt = time.Time{}
		g.whiteDiscard = append(g.whiteDiscard, s.hand...)
		if g.phase == PhasePick && s.submitted {
			g.whiteDiscard = append(g.whiteDiscard, s.picked...)
			s.picked = nil
			s.submitted = false
		}
		s.planned = nil
		s.submitAt = time.Time{}
		s.hand = g.drawWhite(HandSize)
		if g.phase == PhasePick && i != g.judge && s.Auto {
			hasAutoSubmitter = true
		}
	}
	if g.phase == PhasePick {
		g.pickGen++
		g.until = g.now.Add(PickTime)
		g.needBotPicks = hasAutoSubmitter
	}
	g.dirty = true
}

func (g *Game) NextEvent() (time.Time, bool) {
	if g.phase == PhaseDone {
		return time.Time{}, false
	}
	next := g.until
	if g.phase == PhasePick {
		for i, s := range g.seats {
			if i != g.judge && s.Auto && !s.submitted && !s.submitAt.IsZero() && s.submitAt.Before(next) {
				next = s.submitAt
			}
		}
	}
	if g.phase == PhaseJudge && g.seats[g.judge].Auto && g.botJudgeChoice >= 0 && !g.botJudgeAt.IsZero() && g.botJudgeAt.Before(next) {
		next = g.botJudgeAt
	}
	if !g.redrawUsed {
		for _, s := range g.seats {
			if s.Auto && !s.redrawVote && !s.botVoteAt.IsZero() && s.botVoteAt.Before(next) {
				next = s.botVoteAt
			}
		}
	}
	return next, true
}

func (g *Game) Advance(now time.Time) {
	for g.phase != PhaseDone {
		next, ok := g.NextEvent()
		if !ok || now.Before(next) {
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
	// Bot-Redraw-Stimmen abarbeiten
	if !g.redrawUsed {
		voted := false
		for i := range g.seats {
			s := &g.seats[i]
			if s.Auto && !s.redrawVote && !s.botVoteAt.IsZero() && !s.botVoteAt.After(g.now) {
				s.redrawVote = true
				s.botVoteAt = time.Time{}
				voted = true
				g.dirty = true
			}
		}
		if voted {
			g.maybeExecuteRedraw()
			return
		}
	}

	switch g.phase {
	case PhasePick:
		if g.now.Before(g.until) {
			for i := range g.seats {
				s := &g.seats[i]
				if i != g.judge && s.Auto && !s.submitted && !s.submitAt.IsZero() && !s.submitAt.After(g.now) {
					idx := s.planned
					if !validHandIndices(idx, len(s.hand), g.black.Pick) {
						idx = g.randomHandIndices(len(s.hand), g.black.Pick)
					}
					g.commitPick(i, idx)
				}
			}
			g.maybeEnterJudge()
			return
		}
		g.enterJudge()
	case PhaseJudge:
		if g.seats[g.judge].Auto && g.botJudgeChoice >= 0 && !g.botJudgeAt.IsZero() && !g.botJudgeAt.After(g.now) {
			g.enterReveal(g.botJudgeChoice)
			return
		}
		if !g.now.Before(g.until) {
			choice := g.botJudgeChoice
			if choice < 0 && len(g.entries) > 0 {
				choice = g.rng.Intn(len(g.entries))
			}
			g.enterReveal(choice)
		}
	case PhaseReveal:
		if !g.now.Before(g.until) {
			if win := g.findWinner(); win >= 0 {
				g.winner = win
				g.phase = PhaseDone
				g.dirty = true
			} else {
				g.startRound(g.round + 1)
			}
		}
	}
}

func (g *Game) findWinner() int {
	best, bestScore := -1, WinScore-1
	for i, s := range g.seats {
		if s.score > bestScore {
			best, bestScore = i, s.score
		}
	}
	return best
}

func (g *Game) TakeChanged() bool {
	d := g.dirty
	g.dirty = false
	return d
}

// TakeBotPickTask liefert genau einmal pro Pick-Runde / Handtausch die Aufgabe für Call 1.
func (g *Game) TakeBotPickTask() *BotPickTask {
	if !g.needBotPicks || g.phase != PhasePick {
		return nil
	}
	g.needBotPicks = false
	var bots []BotHand
	for i, s := range g.seats {
		if i != g.judge && s.Auto && !s.submitted {
			bots = append(bots, BotHand{Seat: i, ID: s.ID, Hand: slices.Clone(s.hand)})
		}
	}
	if len(bots) == 0 {
		return nil
	}
	return &BotPickTask{
		Round:   g.round,
		PickGen: g.pickGen,
		Black:   g.black,
		Bots:    bots,
	}
}

// TakeBotJudgeTask liefert genau einmal die anonyme Aufgabe für Call 2.
func (g *Game) TakeBotJudgeTask() *BotJudgeTask {
	if !g.needBotJudge || g.phase != PhaseJudge || !g.seats[g.judge].Auto {
		return nil
	}
	g.needBotJudge = false
	entries := make([]AnonymousEntry, len(g.entries))
	for i, e := range g.entries {
		entries[i] = AnonymousEntry{Index: i, Cards: slices.Clone(e.cards)}
	}
	return &BotJudgeTask{
		Round:     g.round,
		JudgeSeat: g.judge,
		JudgeID:   g.seats[g.judge].ID,
		Black:     g.black,
		Entries:   entries,
	}
}

// TakeRevealInfo liefert genau einmal pro Auflösung alle Details für Call 3 (Chat).
func (g *Game) TakeRevealInfo() *RevealInfo {
	info := g.pendingReveal
	g.pendingReveal = nil
	return info
}

func (g *Game) Winner() int { return g.winner }

func (g *Game) Scores() []int {
	out := make([]int, len(g.seats))
	for i, s := range g.seats {
		out[i] = s.score
	}
	return out
}

func validHandIndices(indices []int, handLen, want int) bool {
	if len(indices) != want {
		return false
	}
	for i, idx := range indices {
		if idx < 0 || idx >= handLen {
			return false
		}
		if slices.Contains(indices[:i], idx) {
			return false
		}
	}
	return true
}

func (g *Game) randomHandIndices(handLen, want int) []int {
	perm := g.rng.Perm(handLen)
	if want > len(perm) {
		want = len(perm)
	}
	return perm[:want]
}
