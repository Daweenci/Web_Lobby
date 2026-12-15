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
	Seat  int    `json:"seat"`
	Emote string `json:"emote"`
}

func emoteHandler(player *Player, msg EmoteRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	if lobby.match == nil || !lobby.hasPlayer(player.ID) {
		return
	}
	lobby.emote(lobby.match.game.SeatOf(player.ID), msg.Emote)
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
	for _, p := range lobby.Players {
		sendResponse(p, EmoteResponse{BaseResponse: newBaseResponse(ResponseGameEmote), Seat: seat, Emote: emote})
	}
}

// botEmotes erwartet, dass der Aufrufer lobby.Lock hält. Bots reagieren ab und zu
// auf das, was gerade passiert ist, mit kurzer Verzögerung wie ein Mensch.
func (lobby *Lobby) botEmotes(events []game.Event) {
	m := lobby.match
	isBot := func(seat int) bool { return seat >= 0 && seat < len(m.players) && m.players[seat].IsBot }
	for _, e := range events {
		switch {
		case e.Type == game.EventCaptured && isBot(e.Victim) && rand.Float64() < 0.5:
			lobby.botEmoteLater(m, e.Victim, "revenge")
		case e.Type == game.EventCaptured && isBot(e.Seat) && rand.Float64() < 0.3:
			lobby.botEmoteLater(m, e.Seat, "oops")
		case e.Type == game.EventWin:
			for seat := range m.players {
				if isBot(seat) && seat != e.Seat && rand.Float64() < 0.6 {
					lobby.botEmoteLater(m, seat, "well-played")
				}
			}
		}
	}
}

func (lobby *Lobby) botEmoteLater(m *match, seat int, emote string) {
	time.AfterFunc(700*time.Millisecond+time.Duration(rand.Intn(900))*time.Millisecond, func() {
		lobby.Lock.Lock()
		defer lobby.Lock.Unlock()
		if lobby.match == m {
			lobby.emote(seat, emote)
		}
	})
}
