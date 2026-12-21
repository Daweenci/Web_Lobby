package main

import (
	"fmt"
	"strings"
	"time"

	"github.com/Daweenci/Web_Lobby/senses"
)

// describeSenses erzählt den Bots, wie Sense Check steht.
func (lobby *Lobby) describeSenses(now time.Time) string {
	m := lobby.match
	v := m.senses.View(-1)
	var sb strings.Builder
	sb.WriteString("Everybody is playing Sense Check right now, a test of the senses with up to 100 points per round. " +
		"Rounds 1 to 2 are colors: a color is shown for 5 seconds, then everyone recreates it from memory with sliders " +
		"for hue, saturation and brightness. Rounds 3 to 4 are tones: a tone plays for 5 seconds, then everyone " +
		"finds its pitch again with a slider. Rounds 5 to 6 are rhythm: a short rhythm of sounds plays, " +
		"then everyone taps it back as exactly as they can. Rounds 7 to 8 are shapes: a shape appears on an X/Y cross " +
		"at a random position and size, then everyone moves it back and resizes it from memory. Rounds 9 to 10 are time: " +
		"a soft tone plays for a random duration, then everyone holds a button for the same length of time. ")
	thing := map[senses.Category]string{
		senses.Colors: "color", senses.Tones: "tone", senses.Rhythm: "rhythm",
		senses.Shape: "shape", senses.Time: "time",
	}[v.Category]
	fmt.Fprintf(&sb, "It is round %d of %d, a %s round. ", v.Round+1, v.Rounds, thing)
	switch v.Phase {
	case "ready", "show":
		fmt.Fprintf(&sb, "The %s is about to be shown or played, or is playing.\n", thing)
	case "guess":
		fmt.Fprintf(&sb, "Everyone is recreating the %s right now.\n", thing)
	default:
		sb.WriteString("The results of the round are on screen.\n")
	}
	sb.WriteString("\nScores so far:\n")
	for seat, s := range v.Seats {
		total := 0
		for _, p := range s.Points {
			total += p
		}
		who := "player"
		if m.players[seat].IsBot {
			who = "bot"
		}
		fmt.Fprintf(&sb, "- %s (%s): %d points, per round %v\n", m.players[seat].Name, who, total, s.Points)
	}
	sb.WriteString("\nHow the bots feel right now:\n")
	for seat, p := range m.players {
		if b := m.moods[seat]; b != nil {
			fmt.Fprintf(&sb, "- %s: %s\n", p.Name, m.feeling(b, now))
		}
	}
	return sb.String()
}
