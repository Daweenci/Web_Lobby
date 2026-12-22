package barkboom

import (
	"errors"
	"math/rand"
	"slices"
	"time"
)

// Bark & Boom: Exploding-Kittens-Regeln im Hunde-Gewand für 2 bis 5 Spieler.
// Das Paket kennt weder Lobby noch WebSockets; der Server steuert es über
// Advance, NextEvent, Over, SeatOf und SetAuto.

const (
	MinSeats = 2
	MaxSeats = 4

	MinBombs     = 1
	MaxBombs     = 4
	DefaultBombs = 3

	InitialHandCards = 7 // + 1 Defuse = 8 Startkarten pro Spieler

	TurnTimeout      = 20 * time.Second
	TurnCardBonus    = 10 * time.Second
	TurnMaxTime      = 30 * time.Second
	TurnMinAfterPlay = 10 * time.Second
	ActionShowTime   = 2700 * time.Millisecond // Mindest-Anzeigezeit jeder gespielten Karte (davon ~0,8s Anflug)
	NopeWindow       = 4200 * time.Millisecond
	NopeReset        = 3500 * time.Millisecond
	NopeQuick        = 2700 * time.Millisecond // wenn kein Mensch reagieren will/kann, trotzdem gut lesbar!
	FavorTimeout     = 16 * time.Second
	InsertTimeout    = 23 * time.Second        // inkl. DefuseShow, das Fenster geht erst danach auf
	ShuffleShow      = 1500 * time.Millisecond // zweimal Teilen und Ineinanderschieben
	BoomPause        = 3300 * time.Millisecond
	DefuseShow       = 2900 * time.Millisecond // so lange zeigt der Tisch Boom Pup + Belly Rub
	MaxFeed          = 12
)

// Kind ist eine Kartenart im Deck.
type Kind string

const (
	Boom      Kind = "boom"      // Boom Pup (Exploding Kitten)
	Defuse    Kind = "defuse"    // Belly Rub (Defuse)
	Nope      Kind = "nope"      // Nope!
	Attack    Kind = "attack"    // Zoomies (Attack, stapelbar)
	Skip      Kind = "skip"      // Nap Time (Skip)
	Favor     Kind = "favor"     // Puppy Eyes (Favor)
	Shuffle   Kind = "shuffle"   // Dig & Bury (Shuffle)
	Future    Kind = "future"    // Sniff Ahead (See the Future, top 3)
	Pug       Kind = "pug"       // Potato Pug
	Corgi     Kind = "corgi"     // Baguette Corgi
	Shiba     Kind = "shiba"     // Drama Shiba
	Dachshund Kind = "dachshund" // Sausage Dog
	Poodle    Kind = "poodle"    // Disco Poodle
)

// AllRequestableKinds sind alle Kartenarten, die man per Drilling fordern darf.
var AllRequestableKinds = []Kind{
	Defuse, Nope, Attack, Skip, Favor, Shuffle, Future,
	Pug, Corgi, Shiba, Dachshund, Poodle,
}

func IsBreed(k Kind) bool {
	switch k {
	case Pug, Corgi, Shiba, Dachshund, Poodle:
		return true
	default:
		return false
	}
}

func isValidWanted(k Kind) bool {
	return slices.Contains(AllRequestableKinds, k)
}

// Fehler für abgelehnte Züge (in server_codes.go auf MsgCodes gemappt).
var (
	ErrNotRunning    = errors.New("The game is already over")
	ErrNotYourTurn   = errors.New("It is not your turn")
	ErrWrongPhase    = errors.New("You cannot do that right now")
	ErrNoCard        = errors.New("You do not have that card")
	ErrNeedCombo     = errors.New("Play 2 or 3 matching cards as a combo")
	ErrMismatchCombo = errors.New("Combo cards must match")
	ErrDefuseAuto    = errors.New("Belly Rub is used automatically when you draw a Boom Pup")
	ErrNothingToNope = errors.New("There is nothing to Nope right now")
	ErrCannotNopeOwn = errors.New("You cannot Nope your own action")
	ErrInvalidTarget = errors.New("Pick another active player")
	ErrTargetNoCards = errors.New("That player has no cards")
	ErrInvalidWanted    = errors.New("Choose a valid card type to demand")
	ErrInvalidIndex     = errors.New("Invalid deck position")
	ErrNeedFiveDistinct = errors.New("Play 5 different cards to take a card from the discard pile")
	ErrDiscardMissing   = errors.New("That card is not in the discard pile")
)

type Phase string

const (
	PhaseTurn   Phase = "turn"
	PhaseNope   Phase = "nope"
	PhaseFavor  Phase = "favor"
	PhaseInsert Phase = "insert"
	PhaseBoom   Phase = "boom"
	PhaseDone   Phase = "done"
)

type Card struct {
	ID   int  `json:"id"`
	Kind Kind `json:"kind"`
}

type Seat struct {
	ID    string
	Auto  bool
	Skill int // 1 bis 5
}

// NopeMode steuert wie in Master Duel, wann ein Spieler ein Nope-Fenster bekommt.
type NopeMode string

const (
	NopeOff  NopeMode = "off"  // nie fragen, immer automatisch durchlassen
	NopeAuto NopeMode = "auto" // nur wenn man selbst betroffen ist (Standard)
	NopeOn   NopeMode = "on"   // auf jede nope-bare Karte reagieren können
)

// FeedEntry beschreibt ein sichtbares Spielereignis für den Client (sprachneutral via Type).
type FeedEntry struct {
	ID     int    `json:"id"`
	Type   string `json:"type"` // play, combo2, combo3, nope, yup, cancelled, draw, future, shuffle, favor, steal, demandHit, demandMiss, defuse, insert, insertShuffle, boom, win
	Actor  int    `json:"actor"`
	Target int    `json:"target"`
	Card   Kind   `json:"card,omitempty"`
	Wanted Kind   `json:"wanted,omitempty"`
	Count  int    `json:"count,omitempty"` // z. B. TurnsLeft oder Nope-Anzahl
	Hit    bool   `json:"hit,omitempty"`
}

// PendingAction wartet im Nope-Fenster auf mögliche Gegenreaktionen.
type PendingAction struct {
	Actor       int    `json:"actor"`
	Action      string `json:"action"` // attack, skip, favor, shuffle, future, pair, triple
	Cards       []Card `json:"cards"`
	Target      int    `json:"target"`
	Wanted      Kind   `json:"wanted,omitempty"`
	Nopes       int    `json:"nopes"`
	LastActor   int    `json:"lastActor"` // darf nicht direkt nochmal Nopen
	NopeActors  []int  `json:"nopeActors,omitempty"`
	ChainSeats  []int  `json:"chainSeats,omitempty"`
	PassedSeats []int  `json:"passedSeats,omitempty"`
}

type playerState struct {
	id           string
	auto         bool
	skill        int
	alive        bool
	nopeMode     NopeMode
	hand         []Card
	elimOrder    int // 0 = noch am Leben, 1 = zuerst raus, ...
	defusesUsed  int
	cardsPlayed  int
	nopesPlayed  int
	turnsDrawn   int
	bot          botMemory
	nextBotActAt time.Time
}

type InsertMode string

const (
	InsertChoose  InsertMode = "choose"  // Spieler wählt beim Entschärfen die Stelle (oder Zufall)
	InsertShuffle InsertMode = "shuffle" // nach dem Entschärfen wird die Bombe ins Deck gemischt
)

// Config legt die Lobby-Einstellungen für Bark & Boom fest.
type Config struct {
	Bombs      int        `json:"bombs"`
	InsertMode InsertMode `json:"insertMode"`
}

func DefaultConfig() Config {
	return Config{Bombs: DefaultBombs, InsertMode: InsertChoose}
}

func (c Config) Normalize() Config {
	out := c
	if out.Bombs < MinBombs || out.Bombs > MaxBombs {
		out.Bombs = DefaultBombs
	}
	if out.InsertMode != InsertChoose && out.InsertMode != InsertShuffle {
		out.InsertMode = InsertChoose
	}
	return out
}

type Game struct {
	cfg     Config
	rng     *rand.Rand
	now     time.Time
	phase   Phase
	until   time.Time
	changed bool

	players []playerState
	deck    []Card // index 0 = oberste Karte!
	discard []Card // letzte gespielte Karte am Ende
	nextCID int
	nextFID int

	turn          int // aktueller Zug-Platz
	turnsLeft     int // wie viele Züge der Spieler noch beenden muss (mind. 1)
	turnSavedLeft time.Duration
	elimCount     int
	winner        int

	pending *PendingAction

	favorFrom int
	favorTo   int

	insertSeat int
	insertCard Card

	boomSeat int
	boomCard Card

	peekSeat  int    // -1 wenn niemand schaut
	peekCards []Card // Kopie der obersten 3 Karten für peekSeat

	showUntil time.Time // bis dahin läuft am Tisch eine lange Animation, Bots warten sie ab

	feed []FeedEntry
}

func New(seats []Seat, rng *rand.Rand, now time.Time) *Game {
	return NewWithConfig(DefaultConfig(), seats, rng, now)
}

func NewWithConfig(cfg Config, seats []Seat, rng *rand.Rand, now time.Time) *Game {
	if rng == nil {
		rng = rand.New(rand.NewSource(now.UnixNano()))
	}
	cfg = cfg.Normalize()
	g := &Game{
		cfg:        cfg,
		rng:        rng,
		now:        now,
		phase:      PhaseTurn,
		winner:     -1,
		favorFrom:  -1,
		favorTo:    -1,
		insertSeat: -1,
		boomSeat:   -1,
		peekSeat:   -1,
		turnsLeft:  1,
		feed:       []FeedEntry{},
	}

	n := len(seats)
	g.players = make([]playerState, n)
	for i, s := range seats {
		sk := s.Skill
		if sk < 1 || sk > 5 {
			sk = 3
		}
		g.players[i] = playerState{
			id:       s.ID,
			auto:     s.Auto,
			skill:    sk,
			alive:    true,
			nopeMode: NopeAuto,
			bot:      newBotMemory(n),
		}
	}

	// Basis-Deck ohne Bomben und ohne Defuses bauen
	var pool []Card
	add := func(k Kind, count int) {
		for range count {
			g.nextCID++
			pool = append(pool, Card{ID: g.nextCID, Kind: k})
		}
	}
	add(Nope, 5)
	add(Attack, 4)
	add(Skip, 4)
	add(Favor, 4)
	add(Shuffle, 4)
	add(Future, 5)
	add(Pug, 4)
	add(Corgi, 4)
	add(Shiba, 4)
	add(Dachshund, 4)
	add(Poodle, 4)

	g.shuffleSlice(pool)

	// Jeder Spieler erhält 7 Zufallskarten + 1 Defuse (= 8 Karten)
	for i := range g.players {
		g.nextCID++
		def := Card{ID: g.nextCID, Kind: Defuse}
		hand := make([]Card, 0, InitialHandCards+1)
		hand = append(hand, def)
		take := min(InitialHandCards, len(pool))
		hand = append(hand, pool[:take]...)
		pool = pool[take:]
		g.players[i].hand = hand
	}

	// Übrige Defuses ins Deck (bei 2 Spielern max. 2 extra wie im Original)
	extraDefuses := max(0, 6-n)
	if n == 2 && extraDefuses > 2 {
		extraDefuses = 2
	}
	for range extraDefuses {
		g.nextCID++
		pool = append(pool, Card{ID: g.nextCID, Kind: Defuse})
	}

	// Konfigurierte Anzahl Boom Pups (1–4, Standard 3) ins Deck mischen
	for range cfg.Bombs {
		g.nextCID++
		pool = append(pool, Card{ID: g.nextCID, Kind: Boom})
	}

	g.shuffleSlice(pool)
	g.deck = pool

	// Zufälligen Startspieler wählen
	if n > 0 {
		g.turn = g.rng.Intn(n)
	}
	g.until = now.Add(TurnTimeout)
	g.scheduleBots(now)
	g.changed = true
	return g
}

func (g *Game) shuffleSlice(cards []Card) {
	g.rng.Shuffle(len(cards), func(i, j int) {
		cards[i], cards[j] = cards[j], cards[i]
	})
}

func (g *Game) TakeChanged() bool {
	c := g.changed
	g.changed = false
	return c
}

func (g *Game) Over() bool { return g.phase == PhaseDone }

func (g *Game) SeatOf(id string) int {
	for i, p := range g.players {
		if p.id == id {
			return i
		}
	}
	return -1
}

func (g *Game) SetAuto(seat int, auto bool) {
	if seat < 0 || seat >= len(g.players) {
		return
	}
	g.players[seat].auto = auto
	if auto {
		g.scheduleBots(g.now)
	}
	g.changed = true
}

func (g *Game) NextEvent() (time.Time, bool) {
	if g.phase == PhaseDone {
		return time.Time{}, false
	}
	next := g.until
	for i := range g.players {
		p := &g.players[i]
		if !p.auto || !p.alive || p.nextBotActAt.IsZero() {
			continue
		}
		if next.IsZero() || p.nextBotActAt.Before(next) {
			next = p.nextBotActAt
		}
	}
	return next, !next.IsZero()
}

func (g *Game) Advance(now time.Time) {
	if g.phase == PhaseDone {
		return
	}
	if now.After(g.now) {
		g.now = now
	}

	// Bot-Aktionen ausführen, deren Timer abgelaufen ist
	for range 8 {
		if g.phase == PhaseDone {
			return
		}
		if !g.stepBots(now) {
			break
		}
	}

	// Phasen-Timer prüfen
	if !g.until.IsZero() && !now.Before(g.until) {
		g.onTimeout(now)
	}
}

func (g *Game) onTimeout(now time.Time) {
	switch g.phase {
	case PhaseTurn:
		// Zeit abgelaufen -> automatisch ziehen, damit niemand das Spiel blockiert
		_ = g.Draw(g.turn, now)
	case PhaseNope:
		g.resolvePending(now)
	case PhaseFavor:
		// Automatisch eine Karte abgeben
		p := &g.players[g.favorFrom]
		if len(p.hand) == 0 {
			g.phase = PhaseTurn
			g.until = now.Add(TurnTimeout)
			g.scheduleBots(now)
			g.changed = true
			return
		}
		cardID := g.pickFavorCardForBot(g.favorFrom)
		_ = g.GiveFavor(g.favorFrom, cardID, now)
	case PhaseInsert:
		idx := 0
		if len(g.deck) > 0 {
			idx = g.rng.Intn(len(g.deck) + 1)
		}
		_ = g.InsertBoom(g.insertSeat, idx, now)
	case PhaseBoom:
		g.finishBoomPause(now)
	}
}

func (g *Game) resumeSameTurnWithBonus(now time.Time) {
	dur := g.turnSavedLeft + TurnCardBonus
	if dur < TurnMinAfterPlay {
		dur = TurnMinAfterPlay
	}
	if dur > TurnMaxTime {
		dur = TurnMaxTime
	}
	g.turnSavedLeft = 0
	g.phase = PhaseTurn
	g.until = now.Add(dur)
	g.scheduleBots(now)
	g.changed = true
}

// SetNopeMode ändert die Reaktions-Einstellung eines Spielers (off / auto / on).
func (g *Game) SetNopeMode(seat int, mode NopeMode, now time.Time) {
	if seat < 0 || seat >= len(g.players) {
		return
	}
	if mode != NopeOff && mode != NopeAuto && mode != NopeOn {
		return
	}
	if now.After(g.now) {
		g.now = now
	}
	g.players[seat].nopeMode = mode
	if g.phase == PhaseNope && g.pending != nil && g.allEligibleNopersPassed() {
		g.resolvePending(now)
		return
	}
	g.changed = true
}

// wantsNopePrompt prüft gemäß Master-Duel-Toggle (off / auto / on), ob ein Mensch
// für die laufende Aktion ein Nope-Fenster erhalten soll.
func (g *Game) wantsNopePrompt(seat int) bool {
	if g.pending == nil || seat < 0 || seat >= len(g.players) {
		return false
	}
	p := &g.players[seat]
	if !p.alive || p.auto || g.pending.LastActor == seat {
		return false
	}
	if _, has := g.hasKind(seat, Nope); !has {
		return false
	}
	switch p.nopeMode {
	case NopeOff:
		return false
	case NopeOn:
		return true
	default: // NopeAuto: nur wenn direkt betroffen oder Teil der Kette
		if g.pending.Target == seat {
			return true
		}
		if g.pending.Action == string(Attack) && g.nextAlive(g.pending.Actor) == seat {
			return true
		}
		if g.pending.Actor == seat && g.pending.Nopes > 0 {
			return true
		}
		if slices.Contains(g.pending.ChainSeats, seat) {
			return true
		}
		return false
	}
}

func (g *Game) addFeed(entry FeedEntry) {
	g.nextFID++
	entry.ID = g.nextFID
	g.feed = append(g.feed, entry)
	if len(g.feed) > MaxFeed {
		g.feed = g.feed[len(g.feed)-MaxFeed:]
	}
}

func (g *Game) aliveCount() int {
	n := 0
	for _, p := range g.players {
		if p.alive {
			n++
		}
	}
	return n
}

func (g *Game) nextAlive(from int) int {
	n := len(g.players)
	for step := 1; step <= n; step++ {
		idx := (from + step) % n
		if g.players[idx].alive {
			return idx
		}
	}
	return from
}

func (g *Game) removeCardsFromHand(seat int, ids []int) ([]Card, bool) {
	hand := g.players[seat].hand
	seen := map[int]bool{}
	removed := make([]Card, 0, len(ids))
	for _, id := range ids {
		if seen[id] {
			return nil, false
		}
		seen[id] = true
		idx := slices.IndexFunc(hand, func(c Card) bool { return c.ID == id })
		if idx < 0 {
			return nil, false
		}
		removed = append(removed, hand[idx])
	}
	next := make([]Card, 0, len(hand)-len(removed))
	for _, c := range hand {
		if !seen[c.ID] {
			next = append(next, c)
		}
	}
	g.players[seat].hand = next
	return removed, true
}

func (g *Game) hasKind(seat int, kind Kind) (int, bool) {
	for _, c := range g.players[seat].hand {
		if c.Kind == kind {
			return c.ID, true
		}
	}
	return 0, false
}

// ---------- Spieler-Aktionen ----------

// Play spielt 1 Aktionskarte, 2 gleiche Karten (Zufallsklau) oder 3 gleiche Karten (Wunschklau).
func (g *Game) Play(seat int, cardIDs []int, target int, wanted Kind, now time.Time) error {
	if g.phase == PhaseDone {
		return ErrNotRunning
	}
	if now.After(g.now) {
		g.now = now
	}
	if g.phase != PhaseTurn {
		return ErrWrongPhase
	}
	if seat != g.turn || !g.players[seat].alive {
		return ErrNotYourTurn
	}
	if len(cardIDs) < 1 || (len(cardIDs) > 3 && len(cardIDs) != 5) {
		return ErrNoCard
	}

	// Karten vorab prüfen ohne Hand zu verändern
	hand := g.players[seat].hand
	seen := map[int]bool{}
	picked := make([]Card, 0, len(cardIDs))
	for _, id := range cardIDs {
		if seen[id] {
			return ErrNoCard
		}
		seen[id] = true
		idx := slices.IndexFunc(hand, func(c Card) bool { return c.ID == id })
		if idx < 0 {
			return ErrNoCard
		}
		picked = append(picked, hand[idx])
	}

	var action string
	switch len(picked) {
	case 1:
		k := picked[0].Kind
		switch k {
		case Defuse:
			return ErrDefuseAuto
		case Nope:
			return ErrNothingToNope
		case Boom:
			return ErrWrongPhase
		case Attack, Skip, Shuffle, Future:
			action = string(k)
			target = -1
			wanted = ""
		case Favor:
			if err := g.validateTarget(seat, target); err != nil {
				return err
			}
			action = string(Favor)
			wanted = ""
		default:
			return ErrNeedCombo
		}
	case 2:
		if picked[0].Kind != picked[1].Kind || picked[0].Kind == Boom {
			return ErrMismatchCombo
		}
		if err := g.validateTarget(seat, target); err != nil {
			return err
		}
		action = "pair"
		wanted = ""
	case 3:
		if picked[0].Kind != picked[1].Kind || picked[0].Kind != picked[2].Kind || picked[0].Kind == Boom {
			return ErrMismatchCombo
		}
		if err := g.validateTarget(seat, target); err != nil {
			return err
		}
		if !isValidWanted(wanted) {
			return ErrInvalidWanted
		}
		action = "triple"
	case 5:
		// 5 unterschiedliche Karten (z. B. 5 verschiedene Bildkarten) -> beliebige Karte aus der Ablage holen!
		kinds := map[Kind]bool{}
		for _, c := range picked {
			if c.Kind == Boom || kinds[c.Kind] {
				return ErrNeedFiveDistinct
			}
			kinds[c.Kind] = true
		}
		if wanted == "" || wanted == Boom || !slices.ContainsFunc(g.discard, func(c Card) bool { return c.Kind == wanted }) {
			return ErrDiscardMissing
		}
		target = -1
		action = "five"
	}

	removed, _ := g.removeCardsFromHand(seat, cardIDs)
	g.discard = append(g.discard, removed...)
	g.players[seat].cardsPlayed += len(removed)
	if g.peekSeat == seat {
		g.peekSeat = -1
		g.peekCards = nil
	}

	switch action {
	case "pair":
		g.addFeed(FeedEntry{Type: "combo2", Actor: seat, Target: target, Card: removed[0].Kind})
	case "triple":
		g.addFeed(FeedEntry{Type: "combo3", Actor: seat, Target: target, Card: removed[0].Kind, Wanted: wanted})
	case "five":
		g.addFeed(FeedEntry{Type: "combo5", Actor: seat, Target: -1, Wanted: wanted})
	default:
		g.addFeed(FeedEntry{Type: "play", Actor: seat, Target: target, Card: removed[0].Kind})
	}

	g.turnSavedLeft = max(0, g.until.Sub(now))
	g.pending = &PendingAction{
		Actor:      seat,
		Action:     action,
		Cards:      removed,
		Target:     target,
		Wanted:     wanted,
		Nopes:      0,
		LastActor:  seat,
		ChainSeats: []int{seat},
	}
	g.phase = PhaseNope
	if g.allEligibleNopersPassed() {
		// Niemand mit Nope will/kann reagieren -> Karte trotzdem in Ruhe groß zeigen!
		g.until = now.Add(ActionShowTime)
	} else {
		g.until = now.Add(g.nopeDuration(false))
	}
	g.scheduleBots(now)
	g.changed = true
	return nil
}

func (g *Game) validateTarget(actor, target int) error {
	if target < 0 || target >= len(g.players) || target == actor || !g.players[target].alive {
		return ErrInvalidTarget
	}
	if len(g.players[target].hand) == 0 {
		return ErrTargetNoCards
	}
	return nil
}

func (g *Game) nopeDuration(isCounter bool) time.Duration {
	humanCanNope := false
	for i := range g.players {
		if g.wantsNopePrompt(i) {
			humanCanNope = true
			break
		}
	}
	if !humanCanNope {
		return NopeQuick
	}
	if isCounter {
		return NopeReset
	}
	return NopeWindow
}

// PlayNope wirft während des Nope-Fensters eine Nope-Karte auf den Stapel.
func (g *Game) PlayNope(seat int, now time.Time) error {
	if g.phase == PhaseDone {
		return ErrNotRunning
	}
	if now.After(g.now) {
		g.now = now
	}
	if g.phase != PhaseNope || g.pending == nil {
		return ErrNothingToNope
	}
	if seat < 0 || seat >= len(g.players) || !g.players[seat].alive {
		return ErrWrongPhase
	}
	if g.pending.LastActor == seat {
		return ErrCannotNopeOwn
	}
	cardID, ok := g.hasKind(seat, Nope)
	if !ok {
		return ErrNoCard
	}
	removed, _ := g.removeCardsFromHand(seat, []int{cardID})
	g.discard = append(g.discard, removed...)
	g.players[seat].cardsPlayed++
	g.players[seat].nopesPlayed++

	g.pending.Nopes++
	g.pending.LastActor = seat
	g.pending.NopeActors = append(g.pending.NopeActors, seat)
	if !slices.Contains(g.pending.ChainSeats, seat) {
		g.pending.ChainSeats = append(g.pending.ChainSeats, seat)
	}
	g.pending.PassedSeats = nil

	if g.pending.Nopes%2 == 1 {
		g.addFeed(FeedEntry{Type: "nope", Actor: seat, Target: -1, Card: Nope, Count: g.pending.Nopes})
	} else {
		g.addFeed(FeedEntry{Type: "yup", Actor: seat, Target: -1, Card: Nope, Count: g.pending.Nopes})
	}

	if g.allEligibleNopersPassed() {
		g.until = now.Add(ActionShowTime)
	} else {
		g.until = now.Add(g.nopeDuration(true))
	}
	g.scheduleBots(now)
	g.changed = true
	return nil
}

// PassNope signalisiert, dass ein Spieler im Nope-Fenster nicht eingreifen will.
func (g *Game) PassNope(seat int, now time.Time) error {
	if g.phase != PhaseNope || g.pending == nil {
		return nil
	}
	if now.After(g.now) {
		g.now = now
	}
	if !slices.Contains(g.pending.PassedSeats, seat) {
		g.pending.PassedSeats = append(g.pending.PassedSeats, seat)
	}
	if g.allEligibleNopersPassed() {
		// Wenn nur noch sehr wenig Zeit übrig ist oder schon >= 1.5s gezeigt wurde,
		// direkt auflösen; sonst kurz auf lesbare Anzeigezeit kürzen.
		minEnd := now.Add(500 * time.Millisecond)
		if g.until.After(minEnd) && !g.players[seat].auto {
			g.resolvePending(now)
			return nil
		}
		if g.until.After(now.Add(900 * time.Millisecond)) {
			g.until = now.Add(900 * time.Millisecond)
		}
	}
	g.changed = true
	return nil
}

func (g *Game) allEligibleNopersPassed() bool {
	if g.pending == nil {
		return true
	}
	for i := range g.players {
		p := &g.players[i]
		if !p.alive || i == g.pending.LastActor {
			continue
		}
		if _, has := g.hasKind(i, Nope); !has {
			continue
		}
		if !p.auto && !g.wantsNopePrompt(i) {
			continue // Spieler hat Toggle auf OFF oder AUTO (nicht betroffen)
		}
		if !slices.Contains(g.pending.PassedSeats, i) {
			return false
		}
	}
	return true
}

func (g *Game) resolvePending(now time.Time) {
	act := g.pending
	g.pending = nil
	if act == nil {
		g.resumeSameTurnWithBonus(now)
		return
	}

	// Ungerade Anzahl Nopes => Aktion wird komplett abgebrochen!
	if act.Nopes%2 == 1 {
		g.addFeed(FeedEntry{Type: "cancelled", Actor: act.Actor, Target: -1, Card: act.Cards[0].Kind})
		g.resumeSameTurnWithBonus(now)
		return
	}

	switch act.Action {
	case string(Skip):
		g.botNoteEscapeAfterPeek(act.Actor)
		g.endOneTurn(now)

	case string(Attack):
		g.botNoteEscapeAfterPeek(act.Actor)
		nextTurns := 2
		if g.turnsLeft > 1 {
			nextTurns = g.turnsLeft + 2
		}
		g.turn = g.nextAlive(g.turn)
		g.turnsLeft = nextTurns
		g.turnSavedLeft = 0
		g.peekSeat = -1
		g.peekCards = nil
		g.phase = PhaseTurn
		g.until = now.Add(TurnTimeout)
		g.scheduleBots(now)
		g.changed = true

	case string(Shuffle):
		g.shuffleSlice(g.deck)
		g.clearAllBotMemory()
		g.addFeed(FeedEntry{Type: "shuffle", Actor: act.Actor, Target: -1})
		g.showUntil = now.Add(ShuffleShow)
		g.resumeSameTurnWithBonus(now)

	case string(Future):
		top := min(3, len(g.deck))
		g.peekSeat = act.Actor
		g.peekCards = slices.Clone(g.deck[:top])
		g.botRememberTop(act.Actor, g.peekCards)
		g.botNotePeeked(act.Actor)
		g.addFeed(FeedEntry{Type: "future", Actor: act.Actor, Target: -1, Count: top})
		g.resumeSameTurnWithBonus(now)

	case string(Favor):
		if act.Target < 0 || act.Target >= len(g.players) || !g.players[act.Target].alive || len(g.players[act.Target].hand) == 0 {
			g.resumeSameTurnWithBonus(now)
			return
		}
		g.favorFrom = act.Target
		g.favorTo = act.Actor
		g.phase = PhaseFavor
		g.until = now.Add(FavorTimeout)
		g.scheduleBots(now)
		g.changed = true

	case "pair":
		if act.Target >= 0 && act.Target < len(g.players) && g.players[act.Target].alive && len(g.players[act.Target].hand) > 0 {
			tHand := g.players[act.Target].hand
			idx := g.rng.Intn(len(tHand))
			stolen := tHand[idx]
			g.players[act.Target].hand = slices.Delete(tHand, idx, idx+1)
			g.players[act.Actor].hand = append(g.players[act.Actor].hand, stolen)
			g.addFeed(FeedEntry{Type: "steal", Actor: act.Actor, Target: act.Target})
		}
		g.resumeSameTurnWithBonus(now)

	case "triple":
		hit := false
		if act.Target >= 0 && act.Target < len(g.players) && g.players[act.Target].alive {
			tHand := g.players[act.Target].hand
			if idx := slices.IndexFunc(tHand, func(c Card) bool { return c.Kind == act.Wanted }); idx >= 0 {
				stolen := tHand[idx]
				g.players[act.Target].hand = slices.Delete(tHand, idx, idx+1)
				g.players[act.Actor].hand = append(g.players[act.Actor].hand, stolen)
				hit = true
			}
		}
		if hit {
			g.botNotePublicTransfer(act.Target, act.Actor, act.Wanted)
			g.addFeed(FeedEntry{Type: "demandHit", Actor: act.Actor, Target: act.Target, Wanted: act.Wanted, Hit: true})
		} else {
			g.botNoteDemandMiss(act.Target, act.Wanted)
			g.addFeed(FeedEntry{Type: "demandMiss", Actor: act.Actor, Target: act.Target, Wanted: act.Wanted, Hit: false})
		}
		g.resumeSameTurnWithBonus(now)

	case "five":
		spent := map[int]bool{}
		for _, c := range act.Cards {
			spent[c.ID] = true
		}
		// Neueste passende Karte aus der Ablage holen (nicht eine der 5 gerade abgelegten)
		for i := len(g.discard) - 1; i >= 0; i-- {
			if g.discard[i].Kind == act.Wanted && !spent[g.discard[i].ID] {
				salvaged := g.discard[i]
				g.discard = slices.Delete(g.discard, i, i+1)
				g.players[act.Actor].hand = append(g.players[act.Actor].hand, salvaged)
				g.botNotePublicTransfer(-1, act.Actor, salvaged.Kind)
				g.addFeed(FeedEntry{Type: "salvage", Actor: act.Actor, Target: -1, Wanted: salvaged.Kind})
				break
			}
		}
		g.resumeSameTurnWithBonus(now)
	}
}

// GiveFavor übergibt dem Fragesteller die gewählte Karte.
func (g *Game) GiveFavor(seat int, cardID int, now time.Time) error {
	if g.phase == PhaseDone {
		return ErrNotRunning
	}
	if now.After(g.now) {
		g.now = now
	}
	if g.phase != PhaseFavor || seat != g.favorFrom {
		return ErrWrongPhase
	}
	removed, ok := g.removeCardsFromHand(seat, []int{cardID})
	if !ok {
		return ErrNoCard
	}
	g.players[g.favorTo].hand = append(g.players[g.favorTo].hand, removed[0])
	g.addFeed(FeedEntry{Type: "favor", Actor: g.favorTo, Target: g.favorFrom})
	g.favorFrom = -1
	g.favorTo = -1
	g.resumeSameTurnWithBonus(now)
	return nil
}

// Draw zieht die oberste Karte vom Stapel und beendet 1 Zug (oder löst Boom Pup aus).
func (g *Game) Draw(seat int, now time.Time) error {
	if g.phase == PhaseDone {
		return ErrNotRunning
	}
	if now.After(g.now) {
		g.now = now
	}
	if g.phase != PhaseTurn {
		return ErrWrongPhase
	}
	if seat != g.turn || !g.players[seat].alive {
		return ErrNotYourTurn
	}
	if len(g.deck) == 0 {
		// Sicherheitsnetz: sollte bei n-1 Bomben nie passieren
		g.endOneTurn(now)
		return nil
	}

	drawn := g.deck[0]
	g.deck = g.deck[1:]
	g.shiftAllBotMemoryOnDraw()
	g.players[seat].turnsDrawn++
	if g.peekSeat == seat {
		g.peekSeat = -1
		g.peekCards = nil
	}

	if drawn.Kind != Boom {
		g.players[seat].hand = append(g.players[seat].hand, drawn)
		g.addFeed(FeedEntry{Type: "draw", Actor: seat, Target: -1})
		g.endOneTurn(now)
		return nil
	}

	// Boom Pup gezogen!
	if defID, hasDef := g.hasKind(seat, Defuse); hasDef {
		removed, _ := g.removeCardsFromHand(seat, []int{defID})
		g.discard = append(g.discard, removed...)
		g.players[seat].defusesUsed++
		g.players[seat].cardsPlayed++
		g.botNoteDefuseUsed(seat)
		g.addFeed(FeedEntry{Type: "defuse", Actor: seat, Target: -1, Card: Defuse})
		g.showUntil = now.Add(DefuseShow)
		if g.cfg.InsertMode == InsertShuffle {
			g.deck = append(g.deck, drawn)
			g.shuffleSlice(g.deck)
			g.clearAllBotMemory()
			g.addFeed(FeedEntry{Type: "insertShuffle", Actor: seat, Target: -1})
			g.showUntil = g.showUntil.Add(ShuffleShow)
			g.endOneTurn(now)
			return nil
		}
		g.insertSeat = seat
		g.insertCard = drawn
		g.phase = PhaseInsert
		g.until = now.Add(InsertTimeout)
		g.scheduleBots(now)
		g.changed = true
		return nil
	}

	// Kein Defuse -> BOOM! Die Bombe bleibt im Spiel und wird nach der Pause wieder eingemischt.
	g.players[seat].alive = false
	g.elimCount++
	g.players[seat].elimOrder = g.elimCount
	g.boomSeat = seat
	g.boomCard = drawn
	g.addFeed(FeedEntry{Type: "boom", Actor: seat, Target: -1, Card: Boom})
	g.phase = PhaseBoom
	g.until = now.Add(BoomPause)
	g.clearBotTimers()
	g.changed = true
	return nil
}

// InsertBoom steckt den entschärften Boom Pup an Stelle index (0 = oben, len(deck) = unten,
// -1 = geheim zufällig) zurück in den Nachziehstapel.
func (g *Game) InsertBoom(seat int, index int, now time.Time) error {
	if g.phase == PhaseDone {
		return ErrNotRunning
	}
	if now.After(g.now) {
		g.now = now
	}
	if g.phase != PhaseInsert || seat != g.insertSeat {
		return ErrWrongPhase
	}
	secretRandom := index == -1
	if secretRandom {
		index = g.rng.Intn(len(g.deck) + 1)
	}
	if index < 0 || index > len(g.deck) {
		return ErrInvalidIndex
	}

	g.deck = slices.Insert(g.deck, index, g.insertCard)
	if secretRandom {
		g.shiftAllBotMemoryOnInsert(-1, index)
	} else {
		g.shiftAllBotMemoryOnInsert(seat, index)
		g.botNoteInsertChosen(seat)
	}
	g.insertSeat = -1
	g.insertCard = Card{}
	g.addFeed(FeedEntry{Type: "insert", Actor: seat, Target: -1})
	g.endOneTurn(now)
	return nil
}

// DismissPeek schließt das Sniff-Ahead-Fenster für den Spieler.
func (g *Game) DismissPeek(seat int) {
	if g.peekSeat == seat {
		g.peekSeat = -1
		g.peekCards = nil
		g.changed = true
	}
}

func (g *Game) endOneTurn(now time.Time) {
	if g.turnsLeft > 1 {
		g.turnsLeft--
	} else {
		g.turn = g.nextAlive(g.turn)
		g.turnsLeft = 1
	}
	g.turnSavedLeft = 0
	g.peekSeat = -1
	g.peekCards = nil
	g.phase = PhaseTurn
	g.until = now.Add(TurnTimeout)
	g.scheduleBots(now)
	g.changed = true
}

func (g *Game) finishBoomPause(now time.Time) {
	boomCard := g.boomCard
	g.boomSeat = -1
	g.boomCard = Card{}
	if g.aliveCount() <= 1 {
		for i, p := range g.players {
			if p.alive {
				g.winner = i
				break
			}
		}
		g.phase = PhaseDone
		g.until = time.Time{}
		g.addFeed(FeedEntry{Type: "win", Actor: g.winner})
		g.changed = true
		return
	}
	// Die ausgelöste Bombe bleibt im Spiel und wird zurück in den Nachziehstapel gemischt.
	if boomCard.Kind != Boom {
		g.nextCID++
		boomCard = Card{ID: g.nextCID, Kind: Boom}
	}
	g.deck = append(g.deck, boomCard)
	g.shuffleSlice(g.deck)
	g.clearAllBotMemory()
	g.turn = g.nextAlive(g.turn)
	g.turnsLeft = 1
	g.phase = PhaseTurn
	g.until = now.Add(TurnTimeout)
	g.scheduleBots(now)
	g.changed = true
}

func (g *Game) bombsInDeck() int {
	n := 0
	for _, c := range g.deck {
		if c.Kind == Boom {
			n++
		}
	}
	return n
}

// ---------- Ansicht für den Client ----------

type SeatView struct {
	ID          string `json:"id"`
	Alive       bool   `json:"alive"`
	Auto        bool   `json:"auto"`
	Cards       int    `json:"cards"`
	ElimOrder   int    `json:"elimOrder"`
	DefusesUsed int    `json:"defusesUsed"`
	CardsPlayed int    `json:"cardsPlayed"`
	NopesPlayed int    `json:"nopesPlayed"`
	TurnsDrawn  int    `json:"turnsDrawn"`
}

type View struct {
	Kind       string         `json:"kind"` // "bark-boom"
	Now        int64          `json:"now"`
	Phase      Phase          `json:"phase"`
	Until      int64          `json:"until"`
	You        int            `json:"you"`
	Turn       int            `json:"turn"`
	TurnsLeft  int            `json:"turnsLeft"`
	DeckCount  int            `json:"deckCount"`
	BombsLeft  int            `json:"bombsLeft"`
	DiscardTop *Card          `json:"discardTop,omitempty"`
	DiscardLen int            `json:"discardLen"`
	Discard    []Card         `json:"discard,omitempty"`
	Seats      []SeatView     `json:"seats"`
	NopeMode   NopeMode       `json:"nopeMode"`
	CanNope    bool           `json:"canNope"`
	Hand       []Card         `json:"hand,omitempty"`
	Pending    *PendingAction `json:"pending,omitempty"`
	FavorFrom  int            `json:"favorFrom"`
	FavorTo    int            `json:"favorTo"`
	InsertSeat int            `json:"insertSeat"`
	BoomSeat   int            `json:"boomSeat"`
	Peek       []Card         `json:"peek,omitempty"` // nur für peekSeat befüllt
	Feed       []FeedEntry    `json:"feed"`
	Winner     int            `json:"winner"`
}

func (g *Game) View(seat int) View {
	feed := slices.Clone(g.feed)
	if feed == nil {
		feed = []FeedEntry{}
	}
	bombsLeft := g.bombsInDeck()
	if g.phase == PhaseBoom && g.boomCard.Kind == Boom && g.aliveCount() > 1 {
		bombsLeft++
	}
	v := View{
		Kind:       "bark-boom",
		Now:        g.now.UnixMilli(),
		Phase:      g.phase,
		You:        seat,
		Turn:       g.turn,
		TurnsLeft:  g.turnsLeft,
		DeckCount:  len(g.deck),
		BombsLeft:  bombsLeft,
		DiscardLen: len(g.discard),
		Discard:    slices.Clone(g.discard),
		Seats:      make([]SeatView, len(g.players)),
		NopeMode:   NopeAuto,
		FavorFrom:  g.favorFrom,
		FavorTo:    g.favorTo,
		InsertSeat: g.insertSeat,
		BoomSeat:   g.boomSeat,
		Feed:       feed,
		Winner:     g.winner,
	}
	if !g.until.IsZero() {
		v.Until = g.until.UnixMilli()
	}
	if len(g.discard) > 0 {
		top := g.discard[len(g.discard)-1]
		v.DiscardTop = &top
	}
	if g.pending != nil {
		cp := *g.pending
		cp.Cards = slices.Clone(g.pending.Cards)
		cp.NopeActors = slices.Clone(g.pending.NopeActors)
		cp.PassedSeats = slices.Clone(g.pending.PassedSeats)
		v.Pending = &cp
	}
	for i, p := range g.players {
		v.Seats[i] = SeatView{
			ID:          p.id,
			Alive:       p.alive,
			Auto:        p.auto,
			Cards:       len(p.hand),
			ElimOrder:   p.elimOrder,
			DefusesUsed: p.defusesUsed,
			CardsPlayed: p.cardsPlayed,
			NopesPlayed: p.nopesPlayed,
			TurnsDrawn:  p.turnsDrawn,
		}
	}
	if seat >= 0 && seat < len(g.players) {
		v.NopeMode = g.players[seat].nopeMode
		v.CanNope = g.phase == PhaseNope && g.wantsNopePrompt(seat)
		v.Hand = slices.Clone(g.players[seat].hand)
		if g.peekSeat == seat && len(g.peekCards) > 0 {
			v.Peek = slices.Clone(g.peekCards)
		}
	}
	return v
}
