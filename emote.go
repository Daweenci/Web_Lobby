package main

import (
	"math/rand"
	"slices"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// Emotes sind kurze Sticker wie bei Mario Party. Sie laufen am Spiel vorbei, die
// Regeln kennen sie nicht.

var emotes = []string{"hi", "oops", "sorry", "wow", "well-played", "revenge"}

var emoteCooldown = 3 * time.Second // Variable für die Tests

type EmoteRequest struct {
	GameRequest
	Emote string `json:"emote"`
}

type EmoteResponse struct {
	BaseResponse
	Seat  int    `json:"seat"` // -1: ein Zuschauer
	Emote string `json:"emote"`
	Name  string `json:"name,omitempty"` // nur bei Zuschauern
}

func emoteHandler(player *Player, msg EmoteRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	m := lobby.match
	switch {
	case m == nil:
	case lobby.hasPlayer(player.ID):
		if m.away[player.ID] {
			return
		}
		if seat := m.seatOf(player.ID); seat >= 0 {
			lobby.emote(seat, msg.Emote)
		} else {
			lobby.spectatorEmote(player, msg.Emote)
		}
	case slices.Contains(m.watchers, player):
		lobby.spectatorEmote(player, msg.Emote)
	}
}

// emote erwartet, dass der Aufrufer lobby.Lock hält. Wer zu schnell hintereinander
// emotet, wird still übergangen.
func (lobby *Lobby) emote(seat int, emote string) {
	m := lobby.match
	if seat < 0 || !slices.Contains(emotes, emote) {
		return
	}
	now := time.Now()
	if m.emoted == nil {
		m.emoted = map[int]time.Time{}
	}
	if now.Sub(m.emoted[seat]) < emoteCooldown {
		return
	}
	m.emoted[seat] = now
	sendToAll(lobby.viewers(), EmoteResponse{BaseResponse: newBaseResponse(ResponseGameEmote), Seat: seat, Emote: emote})
}

// Bots emoten nach Laune: Jede Handlung hat eine Chance auf ein Emote, und welches
// es wird, hängen von der Lage und vom Charakter ab. Gegen jeden Mitspieler führt
// ein Bot einen Groll, der Revenge! wahrscheinlicher macht. Alle Zahlen stehen hier.
const (
	grudgeCaptured = 0.45 // so viel Groll bringt es, wenn dich jemand schlägt
	grudgeTrapped  = 0.30 // auf seine Falle getreten
	grudgeStopped  = 0.20 // von ihm gestoppt
	grudgeBlocked  = 0.10 // an seinem Schild abgeprallt
	grudgeGrace    = 20 * time.Second
	grudgeDecay    = 0.02 // pro Sekunde, nach der Schonfrist
	grudgeKept     = 0.15 // so viel bleibt nach einem Revenge!

	grudgeChance = 0.5  // ein voller Groll macht ein Emote um so viel wahrscheinlicher
	maxChance    = 0.95 // ganz sicher ist nie etwas
	lateChance   = 0.4  // hat schon ein Bot reagiert, sind die anderen so viel zurückhaltender
	chaosChance  = 0.15 // höchstens so oft kommt ein ganz zufälliges Emote
)

type moment int

const (
	momentStart      moment = iota
	momentCapture           // der Bot schlägt jemanden
	momentTrap              // jemand tritt auf die Falle des Bots
	momentStop              // der Bot stoppt jemanden
	momentBounced           // der Bot prallt an einem Schild ab, oder seine Falle zerbricht daran
	momentShieldHeld        // das Schild des Bots hat etwas abgewehrt
	momentHit               // der Bot wird geschlagen oder tritt auf eine Falle
	momentOtherWon          // jemand anderes hat gewonnen
	momentGoal              // der Bot bringt eine Figur ins Ziel
)

var momentChance = map[moment]float64{
	momentStart: 0.65, momentCapture: 0.65, momentTrap: 0.6, momentStop: 0.2,
	momentBounced: 0.45, momentShieldHeld: 0.35, momentHit: 0.5, momentOtherWon: 0.7, momentGoal: 0.4,
}

type botMood struct {
	energy, tilt, humor, chaos float64 // 0 bis 1
	grudge                     map[int]*grudge
}

type grudge struct {
	value float64
	since time.Time // ab dann klingt er ab
}

func newBotMood(p BotPersonality) *botMood {
	share := func(level int) float64 { return float64(min(max(level, 1), 5)-1) / 4 }
	return &botMood{energy: share(p.EnergyLevel), tilt: share(p.TiltLevel), humor: share(p.HumorLevel), chaos: share(p.ChaosLevel), grudge: map[int]*grudge{}}
}

// against liefert den Groll gegen einen Platz, mit dem Abklingen bis jetzt.
func (b *botMood) against(seat int, now time.Time) *grudge {
	g := b.grudge[seat]
	if g == nil {
		g = &grudge{since: now}
		b.grudge[seat] = g
	}
	if d := now.Sub(g.since).Seconds(); d > 0 {
		g.value = max(0, g.value-grudgeDecay*d)
		g.since = now
	}
	return g
}

func (b *botMood) hurt(by int, amount float64, now time.Time) {
	g := b.against(by, now)
	g.value = min(1, g.value+amount*(0.6+0.8*b.tilt))
	g.since = now.Add(grudgeGrace)
}

// chance, dass der Bot in diesem Moment überhaupt etwas sagt.
func (b *botMood) chance(m moment, anger float64) float64 {
	lively := 0.5 + 0.6*b.energy + 0.4*b.humor // 0.5 bis 1.5
	return min(maxChance, momentChance[m]*lively+grudgeChance*anger)
}

// weights verteilt die Wahl auf die Emotes, die zu dem Moment passen.
func (b *botMood) weights(m moment, anger float64) map[string]float64 {
	revenge := 8 * anger * (0.5 + b.tilt)
	funny, calm := 1+b.humor, 1.2-b.tilt
	switch m {
	case momentStart:
		return map[string]float64{"hi": 1}
	case momentCapture:
		return map[string]float64{"oops": 3 * funny, "hi": 1.5 * funny, "sorry": 2 * calm, "revenge": revenge}
	case momentTrap:
		return map[string]float64{"oops": 3 * funny, "hi": 2 * funny, "sorry": 2 * calm, "revenge": revenge}
	case momentStop:
		return map[string]float64{"sorry": 2 * calm, "revenge": revenge}
	case momentBounced:
		return map[string]float64{"well-played": 3 * calm, "wow": 2 * funny}
	case momentGoal:
		return map[string]float64{"wow": 2 * funny, "hi": funny}
	case momentShieldHeld:
		return map[string]float64{"wow": 2 * funny, "well-played": calm}
	case momentHit:
		return map[string]float64{"oops": 2 * funny, "wow": 2}
	default:
		return map[string]float64{"well-played": 1}
	}
}

// react würfelt, ob und was der Bot sagt. Gegen wen es geht, zählt nur für den Groll,
// target < 0 heißt: gegen niemanden.
func (b *botMood) react(r *rand.Rand, m moment, target int, late bool, now time.Time) string {
	anger := 0.0
	if target >= 0 {
		anger = b.against(target, now).value
	}
	chance := b.chance(m, anger)
	if late {
		chance *= lateChance
	}
	if r.Float64() >= chance {
		return ""
	}
	if r.Float64() < chaosChance*b.chaos {
		return emotes[r.Intn(len(emotes))]
	}
	w := b.weights(m, anger)
	total := 0.0
	for _, e := range emotes { // feste Reihenfolge, damit Tests wiederholbar sind
		total += w[e]
	}
	pick := r.Float64() * total
	for _, e := range emotes {
		if pick -= w[e]; pick < 0 && w[e] > 0 {
			if e == "revenge" && target >= 0 {
				b.grudge[target].value *= grudgeKept
			}
			return e
		}
	}
	return ""
}

// startMoods erwartet, dass der Aufrufer lobby.Lock hält. Jeder Bot bekommt seine
// Laune, und vielleicht grüßt einer zum Start.
func (lobby *Lobby) startMoods(m *match) {
	m.moods = map[int]*botMood{}
	for seat, p := range m.players {
		for _, bot := range lobby.Bots {
			if p.IsBot && bot.ID == p.ID {
				m.moods[seat] = newBotMood(bot.Personality)
			}
		}
	}
	lobby.moodsReact(m, func(react func(seat int, m moment, target int)) {
		for seat := range m.players {
			react(seat, momentStart, -1)
		}
	})
}

// botEmotes erwartet, dass der Aufrufer lobby.Lock hält. Erst zählt der Groll, dann
// würfeln die Bots, die betroffen sind.
func (lobby *Lobby) botEmotes(events []game.Event) {
	m := lobby.match
	if m.moods == nil {
		return
	}
	now := time.Now()
	hurt := func(seat, by int, amount float64) {
		if b := m.moods[seat]; b != nil && seat != by {
			b.hurt(by, amount, now)
			lobby.maybeOutburst(m, seat, by, now)
		}
	}
	for _, e := range events {
		lobby.moodsReact(m, func(react func(seat int, m moment, target int)) {
			switch e.Type {
			case game.EventCaptured:
				hurt(e.Victim, e.Seat, grudgeCaptured)
				react(e.Seat, momentCapture, e.Victim)
				react(e.Victim, momentHit, -1)
			case game.EventTrapped:
				if e.Seat == e.Victim {
					react(e.Victim, momentHit, -1)
					return
				}
				hurt(e.Victim, e.Seat, grudgeTrapped)
				react(e.Seat, momentTrap, e.Victim)
				react(e.Victim, momentHit, -1)
			case game.EventBlocked:
				hurt(e.Seat, e.Victim, grudgeBlocked)
				react(e.Seat, momentBounced, -1)
				react(e.Victim, momentShieldHeld, -1)
			case game.EventTrapBroken:
				if e.Seat == e.Victim {
					react(e.Seat, momentShieldHeld, -1)
					return
				}
				hurt(e.Seat, e.Victim, grudgeBlocked)
				react(e.Seat, momentBounced, -1)
				react(e.Victim, momentShieldHeld, -1)
			case game.EventPlayed:
				if (e.As == game.Stop || e.As == "" && e.Card == game.Stop) && e.Victim != e.Seat {
					hurt(e.Victim, e.Seat, grudgeStopped)
					react(e.Seat, momentStop, e.Victim)
				}
			case game.EventGoal:
				react(e.Seat, momentGoal, -1)
			case game.EventWin:
				for seat := range m.players {
					if seat != e.Seat {
						react(seat, momentOtherWon, -1)
					}
				}
			}
		})
	}
}

// moodsReact sammelt die Reaktionen auf einen Moment. Wer zuerst etwas sagt, macht
// die anderen zurückhaltender, damit nicht alle gleichzeitig losplappern.
func (lobby *Lobby) moodsReact(m *match, each func(react func(seat int, m moment, target int))) {
	now := time.Now()
	said := false
	each(func(seat int, mo moment, target int) {
		b := m.moods[seat]
		if b == nil {
			return
		}
		if emote := b.react(moodRand, mo, target, said, now); emote != "" {
			said = true
			lobby.botEmoteLater(m, seat, emote, b.energy)
		}
	})
}

var moodRand = rand.New(rand.NewSource(time.Now().UnixNano())) // nur unter lobby.Lock benutzt

func (lobby *Lobby) botEmoteLater(m *match, seat int, emote string, energy float64) {
	// Lebhafte Bots tippen schneller
	delay := 500*time.Millisecond + time.Duration((1-energy)*1200+rand.Float64()*600)*time.Millisecond
	time.AfterFunc(delay, func() {
		lobby.Lock.Lock()
		defer lobby.Lock.Unlock()
		if lobby.match == m {
			lobby.emote(seat, emote)
		}
	})
}
