package main

import (
	"math/rand"
	"os"
	"slices"
	"time"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/blanked"
	"github.com/Daweenci/Web_Lobby/game"
	"github.com/Daweenci/Web_Lobby/senses"
)

// Das laufende Spiel: Züge, Zuschauen, Emotes. Die Züge selbst sind die von Card Ludo,
// ein weiteres Spiel bekäme hier seine eigenen.
func gameRoutes(r router) {
	on(r, RequestPlayCard, playCardHandler)
	on(r, RequestNewHand, newHandHandler)
	on(r, RequestLeaveGame, leaveGameHandler)
	on(r, RequestReturnToGame, returnToGameHandler)
	on(r, RequestWatchGame, watchGameHandler)
	onEmpty(r, RequestStopWatching, stopWatchingHandler)
	on(r, RequestEmote, emoteHandler)
	on(r, RequestSensesGuess, sensesGuessHandler)
	on(r, RequestBlankedSubmit, blankedSubmitHandler)
	on(r, RequestBlankedJudge, blankedJudgeHandler)
	on(r, RequestBlankedRedraw, blankedRedrawHandler)
	on(r, RequestBarkPlay, barkPlayHandler)
	on(r, RequestBarkDraw, barkDrawHandler)
	on(r, RequestBarkNope, barkNopeHandler)
	on(r, RequestBarkPassNope, barkPassNopeHandler)
	on(r, RequestBarkFavorGive, barkFavorGiveHandler)
	on(r, RequestBarkInsert, barkInsertHandler)
	on(r, RequestBarkDismissPeek, barkDismissPeekHandler)
	on(r, RequestBarkNopeMode, barkNopeModeHandler)
}

// rules: was jedes Spiel können muss, damit die Lobby es laufen lassen kann
type rules interface {
	Advance(now time.Time)
	NextEvent() (time.Time, bool)
	Over() bool
	SeatOf(id string) int
	SetAuto(seat int, auto bool)
}

// Hier treffen sich Lobby und Spiel: Die Regeln stehen im Paket game, das weder
// Lobby noch Verbindungen kennt. Ein Spiel gehört zu seiner Lobby und wird wie sie
// von lobby.Lock geschützt. Es lebt nur im Speicher, nach einem Neustart des
// Servers sind die Spieler wieder in der Lobby.

const gameTitle = "Rush Home" // Arbeitstitel

// Variablen für die Tests
var (
	minMatchPlayers = game.MinSeats
	matchConfig     = game.DefaultConfig
	startDelay      = 3 * time.Second // so lange müssen alle bereit bleiben
)

type match struct {
	rules   rules
	game    *game.Game        // Card Ludo, sonst nil
	senses  *senses.Game      // Sense Check, sonst nil
	blanked *blanked.Game     // Blackout, sonst nil
	bark    *barkboom.Game    // Bark & Boom, sonst nil
	players []MatchPlayerDTO  // in der Reihenfolge der Plätze
	wake    chan struct{}     // der nächste Termin hat sich geändert
	emoted  map[int]time.Time // letztes Emote je Platz
	moods   map[int]*botMood  // Laune der Bots je Platz

	// Wer gerade wo ist (spectate.go)
	away          map[string]bool      // Mitglieder, die die Lobby statt des Spiels sehen
	offline       map[string]bool      // Mitglieder ohne Verbindung
	gone          map[string]bool      // haben die Lobby verlassen, ihr Platz gehört dem Computer
	watchers      []*Player            // schauen von außen zu
	watcherEmoted map[string]time.Time // letztes Emote je Zuschauer

	// Spiel-Chat (game_chat.go)
	chat []LobbyChatMessage
	log  []logEntry // was zuletzt passiert ist, für die Bots

	outburstAt map[int]time.Time // letzter ungefragter Ausbruch je Platz

	payerID  string // Spieler, dessen Gemini-Key zu Spielbeginn für KI-Züge gemerkt wurde
	started  time.Time
	recorder roundRecorder // nil, wenn das Spiel keinen hat
}

// canStart erwartet, dass der Aufrufer lobby.Lock hält. Alle in der Lobby müssen
// bereit sein, freie Plätze stören nicht.
func (lobby *Lobby) canStart() bool {
	need := max(minMatchPlayers, gameInfo(lobby.Game).MinPlayers)
	return lobby.match == nil && !lobby.Closed && len(lobby.Players)+len(lobby.Bots) >= need &&
		lobby.hasRequiredBotKey() &&
		lobby.allPlayersReady() &&
		!slices.ContainsFunc(lobby.Bots, func(b *Bot) bool { return !lobby.isReady(b.ID) })
}

// updateCountdown erwartet, dass der Aufrufer lobby.Lock hält. Der Countdown läuft,
// solange alle bereit sind, und bricht ab, sobald es einer nicht mehr ist.
func (lobby *Lobby) updateCountdown() {
	if !lobby.canStart() {
		if lobby.startTimer != nil {
			lobby.startTimer.Stop()
			lobby.startTimer = nil
		}
		return
	}
	if lobby.startTimer != nil {
		return
	}
	lobby.startAt = time.Now().Add(startDelay)
	var timer *time.Timer
	timer = time.AfterFunc(startDelay, func() {
		lobby.Lock.Lock()
		defer lobby.Lock.Unlock()
		if lobby.startTimer != timer {
			return // im letzten Moment abgebrochen
		}
		lobby.startTimer = nil
		if lobby.canStart() {
			lobby.startMatch()
		}
	})
	lobby.startTimer = timer
}

// startMatch erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) startMatch() {
	m := &match{
		wake:    make(chan struct{}, 1),
		away:    map[string]bool{},
		offline: map[string]bool{},
		gone:    map[string]bool{},

		watcherEmoted: map[string]time.Time{},
	}
	var seats []game.Seat
	for _, p := range lobby.Players {
		seats = append(seats, game.Seat{ID: p.ID, Style: game.Style{Speed: 0.5, Temper: 0.5, Mistake: 0.3}})
		m.players = append(m.players, MatchPlayerDTO{PlayerDTO: p.toDTO()})
	}
	for _, b := range lobby.Bots {
		seats = append(seats, game.Seat{ID: b.ID, Auto: true, Style: b.Personality.gameStyle()})
		m.players = append(m.players, MatchPlayerDTO{PlayerDTO: PlayerDTO{ID: b.ID, Name: b.Name, Avatar: b.Avatar}, IsBot: true})
	}
	// Wer wo sitzt, soll nicht davon abhängen, wer zuerst in der Lobby war
	rand.Shuffle(len(seats), func(i, j int) {
		seats[i], seats[j] = seats[j], seats[i]
		m.players[i], m.players[j] = m.players[j], m.players[i]
	})
	rng := rand.New(rand.NewSource(rand.Int63()))
	switch lobby.Game {
	case senseCheck:
		var list []senses.Seat
		for _, s := range seats {
			list = append(list, senses.Seat{ID: s.ID, Auto: s.Auto, Skill: s.Style.Skill})
		}
		m.senses = senses.NewWithConfig(lobby.SensesConfig, list, rng, time.Now())
		m.rules = m.senses
	case blankedGame:
		var list []blanked.Seat
		for _, s := range seats {
			list = append(list, blanked.Seat{ID: s.ID, Auto: s.Auto})
		}
		m.blanked = blanked.New(list, rng, time.Now())
		m.rules = m.blanked
	case barkBoomGame:
		var list []barkboom.Seat
		for _, s := range seats {
			list = append(list, barkboom.Seat{ID: s.ID, Auto: s.Auto, Skill: s.Style.Skill})
		}
		m.bark = barkboom.NewWithConfig(lobby.BarkConfig, list, rng, time.Now())
		m.rules = m.bark
	default:
		m.game = game.New(matchConfig, seats, rng, time.Now())
		if os.Getenv("CHAOS_NOW") == "1" {
			m.game.ChaosAt(5 * time.Second) // nur zum Testen: der Chaos-Stapel kommt kurz nach dem Start
		}
		m.rules = m.game
	}
	m.started = time.Now()
	if ownerID, _ := lobby.gameBotKeyLocked(); ownerID != "" {
		m.payerID = ownerID
	}
	if rec := gameInfo(lobby.Game).recorder; rec != nil {
		m.recorder = rec(m)
	}
	lobby.match = m
	lobby.switchBotChat()
	lobby.startMoods(m)
	lobby.driveBlankedAI(m)
	for _, p := range lobby.Players {
		lobby.sendMatch(p)
	}
	go lobby.runMatch(m)
}

// gameStyle macht aus den Reglern eines Bots (1 bis 5) seine Spielweise.
func (p BotPersonality) gameStyle() game.Style {
	share := func(level int) float64 { return float64(min(max(level, 1), 5)-1) / 4 }
	return game.Style{Speed: share(p.EnergyLevel), Temper: share(p.TiltLevel), Mistake: share(p.ChaosLevel), Skill: clampSkill(p.Skill)}
}

// runMatch lässt die Zeit im Spiel laufen, bis es vorbei ist oder abgebrochen wird.
func (lobby *Lobby) runMatch(m *match) {
	broadcastLobbyUpdate(lobby)
	publishLobby(lobby)
	for {
		lobby.Lock.Lock()
		if lobby.match != m {
			lobby.Lock.Unlock()
			break
		}
		m.rules.Advance(time.Now())
		lobby.broadcastMatch(nil)
		if m.rules.Over() {
			lobby.endMatch()
			lobby.Lock.Unlock()
			break
		}
		next, _ := m.rules.NextEvent()
		lobby.Lock.Unlock()

		select {
		case <-m.wake:
		case <-time.After(time.Until(next)):
		}
	}
	broadcastLobbyUpdate(lobby)
	publishLobby(lobby)
}

// Alle folgenden Methoden von Lobby erwarten, dass der Aufrufer lobby.Lock hält.

// endMatch räumt auf. Für die nächste Runde müssen alle wieder bereit sein.
func (lobby *Lobby) endMatch() {
	if lobby.match == nil {
		return
	}
	lobby.match.poke()
	lobby.remember(lobby.match, lobby.match.started, time.Now())
	lobby.match.forgetWatchers()
	lobby.match = nil
	lobby.switchBotChat()
	lobby.GameStart = nil
}

func (m *match) poke() {
	select {
	case m.wake <- struct{}{}:
	default:
	}
}

// setAutoplay: Ist ein Spieler weg, spielt der Computer für ihn weiter.
func (lobby *Lobby) setAutoplay(playerID string, auto bool) {
	m := lobby.match
	if m == nil {
		return
	}
	seat := m.rules.SeatOf(playerID)
	if seat < 0 {
		return
	}
	m.rules.Advance(time.Now())
	m.rules.SetAuto(seat, auto)
	lobby.broadcastMatch([]game.Event{})
	m.poke()
}

// sendMatch schickt einem Spieler den ganzen Stand samt Mitspielern, zum Beispiel
// nach einem Neuladen.
func (lobby *Lobby) sendMatch(player *Player) {
	m := lobby.match
	if m == nil {
		return
	}
	m.rules.Advance(time.Now())
	lobby.broadcastMatch(nil)
	sendResponse(player, GameUpdateResponse{
		BaseResponse: newBaseResponse(ResponseGameUpdate),
		State:        m.view(m.seatOf(player.ID)),
		Events:       []game.Event{},
		Players:      m.players,
		Chat:         slices.Clone(m.chat),
	})
	sendResponse(player, GameSpectatorsResponse{
		BaseResponse: newBaseResponse(ResponseGameSpectators),
		Count:        lobby.spectatorCount(),
	})
}

// broadcastMatch verschickt den Stand und was seit dem letzten Mal passiert ist.
// Ohne Ereignisse passiert nur etwas, wenn der Aufrufer selbst eine Liste mitgibt.
func (lobby *Lobby) broadcastMatch(events []game.Event) {
	m := lobby.match
	if m.bark != nil {
		if !m.bark.TakeChanged() && events == nil {
			return
		}
		for _, p := range lobby.viewers() {
			sendResponse(p, GameUpdateResponse{
				BaseResponse: newBaseResponse(ResponseGameUpdate),
				State:        m.bark.View(m.seatOf(p.ID)),
				Events:       []game.Event{},
			})
		}
		return
	}
	if m.blanked != nil {
		lobby.driveBlankedAI(m)
		if !m.blanked.TakeChanged() && events == nil {
			return
		}
		for _, p := range lobby.viewers() {
			sendResponse(p, GameUpdateResponse{
				BaseResponse: newBaseResponse(ResponseGameUpdate),
				State:        m.blanked.View(m.seatOf(p.ID)),
				Events:       []game.Event{},
			})
		}
		return
	}
	if m.senses != nil {
		if !m.senses.TakeChanged() && events == nil {
			return
		}
		for _, p := range lobby.viewers() {
			sendResponse(p, GameUpdateResponse{
				BaseResponse: newBaseResponse(ResponseGameUpdate),
				State:        m.senses.View(m.seatOf(p.ID)),
				Events:       []game.Event{},
			})
		}
		return
	}
	if taken := m.game.TakeEvents(); taken != nil {
		events = taken
	}
	if events == nil {
		return
	}
	m.recordEvents(events, time.Now())
	lobby.botEmotes(events)
	for _, p := range lobby.viewers() {
		seat := m.seatOf(p.ID)
		sendResponse(p, GameUpdateResponse{
			BaseResponse: newBaseResponse(ResponseGameUpdate),
			State:        m.game.View(seat),
			Events:       m.game.EventsFor(seat, events), // Bonuskarten und Nebel
		})
	}
}

// matchAction führt einen Zug aus. Geht er nicht, erfährt es nur der Spieler selbst.
func matchAction(player *Player, lobbyID string, action func(g *game.Game, seat int) error) {
	lobby, ok := getLobby(lobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	if lobby.match == nil || lobby.match.game == nil || !lobby.hasPlayer(player.ID) {
		return // gerade zu Ende gegangen, oder ein anderes Spiel
	}
	m := lobby.match
	seat := m.seatOf(player.ID)
	if seat < 0 || m.away[player.ID] {
		return
	}
	err := action(m.game, seat)
	lobby.broadcastMatch(nil)
	if err != nil {
		sendGameRejected(player, err)
	}
	m.poke()
}

func playCardHandler(player *Player, msg PlayCardRequest) {
	matchAction(player, msg.LobbyID, func(g *game.Game, seat int) error {
		return g.Play(seat, msg.Move, time.Now())
	})
}

func newHandHandler(player *Player, msg GameRequest) {
	matchAction(player, msg.LobbyID, func(g *game.Game, seat int) error {
		return g.NewHand(seat, time.Now())
	})
}

// view: der Stand, wie ihn ein Platz sieht, egal welches Spiel
func (m *match) view(seat int) any {
	if m.bark != nil {
		return m.bark.View(seat)
	}
	if m.blanked != nil {
		return m.blanked.View(seat)
	}
	if m.senses != nil {
		return m.senses.View(seat)
	}
	return m.game.View(seat)
}

type SensesGuessRequest struct {
	Type    MessageType   `json:"type"`
	LobbyID string        `json:"lobbyID"`
	Answer  senses.Answer `json:"answer"`
	Lock    bool          `json:"lock"` // festlegen, danach nicht mehr änderbar
}

// sensesGuessHandler: die Antwort auf den Reglern. Kommt oft, solange jemand schiebt,
// deshalb geht nur etwas raus, wenn sich für alle etwas ändert.
func sensesGuessHandler(player *Player, msg SensesGuessRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	m := lobby.match
	if m == nil || m.senses == nil || !lobby.hasPlayer(player.ID) {
		return
	}
	seat := m.seatOf(player.ID)
	if seat < 0 || m.away[player.ID] {
		return
	}
	err := m.senses.SetGuess(seat, msg.Answer, msg.Lock, time.Now())
	lobby.broadcastMatch(nil)
	if err != nil && msg.Lock {
		sendGameRejected(player, err)
	}
	m.poke()
}

type BlankedSubmitRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Cards   []int       `json:"cards"`
}

type BlankedJudgeRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Entry   int         `json:"entry"`
}

type BlankedRedrawRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Yes     bool        `json:"yes"`
}

func blankedAction(player *Player, lobbyID string, action func(g *blanked.Game, seat int) error) {
	lobby, ok := getLobby(lobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	m := lobby.match
	if m == nil || m.blanked == nil || !lobby.hasPlayer(player.ID) {
		return
	}
	seat := m.seatOf(player.ID)
	if seat < 0 || m.away[player.ID] {
		return
	}
	err := action(m.blanked, seat)
	lobby.broadcastMatch(nil)
	if err != nil {
		sendGameRejected(player, err)
	}
	m.poke()
}

func blankedSubmitHandler(player *Player, msg BlankedSubmitRequest) {
	blankedAction(player, msg.LobbyID, func(g *blanked.Game, seat int) error {
		return g.Submit(seat, msg.Cards, time.Now())
	})
}

func blankedJudgeHandler(player *Player, msg BlankedJudgeRequest) {
	blankedAction(player, msg.LobbyID, func(g *blanked.Game, seat int) error {
		return g.PickWinner(seat, msg.Entry, time.Now())
	})
}

func blankedRedrawHandler(player *Player, msg BlankedRedrawRequest) {
	blankedAction(player, msg.LobbyID, func(g *blanked.Game, seat int) error {
		return g.VoteRedraw(seat, msg.Yes, time.Now())
	})
}

type BarkPlayRequest struct {
	Type    MessageType   `json:"type"`
	LobbyID string        `json:"lobbyID"`
	Cards   []int         `json:"cards"`
	Target  int           `json:"target"`
	Wanted  barkboom.Kind `json:"wanted"`
}

type BarkFavorGiveRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Card    int         `json:"card"`
}

type BarkInsertRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Index   int         `json:"index"`
}

func barkAction(player *Player, lobbyID string, action func(g *barkboom.Game, seat int) error) {
	lobby, ok := getLobby(lobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	m := lobby.match
	if m == nil || m.bark == nil || !lobby.hasPlayer(player.ID) {
		return
	}
	seat := m.seatOf(player.ID)
	if seat < 0 || m.away[player.ID] {
		return
	}
	err := action(m.bark, seat)
	lobby.broadcastMatch(nil)
	if err != nil {
		sendGameRejected(player, err)
	}
	m.poke()
}

func barkPlayHandler(player *Player, msg BarkPlayRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		return g.Play(seat, msg.Cards, msg.Target, msg.Wanted, time.Now())
	})
}

func barkDrawHandler(player *Player, msg GameRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		return g.Draw(seat, time.Now())
	})
}

func barkNopeHandler(player *Player, msg GameRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		return g.PlayNope(seat, time.Now())
	})
}

func barkPassNopeHandler(player *Player, msg GameRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		return g.PassNope(seat, time.Now())
	})
}

func barkFavorGiveHandler(player *Player, msg BarkFavorGiveRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		return g.GiveFavor(seat, msg.Card, time.Now())
	})
}

func barkInsertHandler(player *Player, msg BarkInsertRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		return g.InsertBoom(seat, msg.Index, time.Now())
	})
}

func barkDismissPeekHandler(player *Player, msg GameRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		g.DismissPeek(seat)
		return nil
	})
}

type BarkNopeModeRequest struct {
	Type    MessageType       `json:"type"`
	LobbyID string            `json:"lobbyID"`
	Mode    barkboom.NopeMode `json:"mode"`
}

func barkNopeModeHandler(player *Player, msg BarkNopeModeRequest) {
	barkAction(player, msg.LobbyID, func(g *barkboom.Game, seat int) error {
		g.SetNopeMode(seat, msg.Mode, time.Now())
		return nil
	})
}
