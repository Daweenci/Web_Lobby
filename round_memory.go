package main

import (
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// Nach jedem Spiel bleibt eine kurze Erinnerung in der Lobby: wer gewonnen hat, wer
// wen besonders oft erwischt hat, was Krasses passiert ist. Die Bots, die dabei
// waren, können später im Chat darauf zurückkommen. Wer erst danach in die Lobby kam,
// weiß nichts davon.
//
// Was erzählt wird, sammelt ein roundRecorder, den jedes Spiel selbst mitbringt
// (GameInfo.recorder). Neue Karten oder Regeln, etwa zur Halbzeit, erweitern nur ihn.
// Alles ist feste Logik, keine KI: Die Bots bekommen Fakten und machen daraus ihren Text.

const (
	maxMemories      = 5 // so viele Spiele merkt sich eine Lobby
	maxFactsPerRound = 8
)

// RoundMemory wird mit der Lobby gespeichert, daher exportiert.
type RoundMemory struct {
	Number    int
	Game      string // Anzeigename
	Started   time.Time
	Ended     time.Time
	Facts     []string
	Witnesses []string // IDs der Bots, die mitgespielt haben
}

// roundRecorder sieht alle Ereignisse eines Spiels und erzählt am Ende, was davon
// bleibt. finished: Es gibt einen Sieger, sonst wurde es abgebrochen.
type roundRecorder interface {
	observe(events []game.Event, now time.Time)
	facts(finished bool) []string
}

// remember erwartet, dass der Aufrufer lobby.Lock hält. Wird aufgerufen, bevor das
// Spiel aus der Lobby verschwindet.
func (lobby *Lobby) remember(m *match, started, now time.Time) {
	if m.recorder == nil {
		return
	}
	memory := RoundMemory{
		Number:  1,
		Game:    gameName(lobby.Game),
		Started: started,
		Ended:   now,
		Facts:   m.recorder.facts(m.rules.Over()),
	}
	if n := len(lobby.Memories); n > 0 {
		memory.Number = lobby.Memories[n-1].Number + 1
	}
	if len(memory.Facts) > maxFactsPerRound {
		memory.Facts = memory.Facts[:maxFactsPerRound]
	}
	for _, p := range m.players {
		if p.IsBot {
			memory.Witnesses = append(memory.Witnesses, p.ID)
		}
	}
	if len(memory.Witnesses) == 0 {
		return // es gibt niemanden, der sich erinnern könnte
	}
	lobby.Memories = append(lobby.Memories, memory)
	if extra := len(lobby.Memories) - maxMemories; extra > 0 {
		lobby.Memories = slices.Delete(lobby.Memories, 0, extra)
	}
	saveLobby(lobby)
}

// describeMemories erwartet, dass der Aufrufer lobby.Lock hält. Nur Spiele, an die
// sich einer der Bots in der Lobby erinnert.
func (lobby *Lobby) describeMemories(now time.Time) string {
	var sb strings.Builder
	for _, memory := range lobby.Memories {
		var who []string
		for _, bot := range lobby.Bots {
			if slices.Contains(memory.Witnesses, bot.ID) {
				who = append(who, bot.Name)
			}
		}
		if len(who) == 0 {
			continue
		}
		fmt.Fprintf(&sb, "\nGame %d, %s: ended %s ago and lasted %s. Remembered by %s.\n",
			memory.Number, memory.Game, roughly(now.Sub(memory.Ended)), roughly(memory.Ended.Sub(memory.Started)), strings.Join(who, ", "))
		for _, fact := range memory.Facts {
			fmt.Fprintf(&sb, "- %s\n", fact)
		}
	}
	if sb.Len() == 0 {
		return ""
	}
	return "Earlier games in this lobby. Only the bots named under a game played in it and remember it. " +
		"The other bots joined later and know nothing about it, unless someone tells them in the chat. " +
		"Bots bring an earlier game up only when it fits, like teasing a rival or wanting revenge, not all the time.\n" +
		sb.String()
}
