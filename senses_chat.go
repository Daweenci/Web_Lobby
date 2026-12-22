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
	desc := map[senses.Category]string{
		senses.Colors: "colors (recreate a color from memory with sliders)",
		senses.Tones:  "tones (find a pitch again with a slider)",
		senses.Rhythm: "rhythm (tap a played rhythm back)",
		senses.Shape:  "shapes (move and resize a shape on an X/Y cross from memory)",
		senses.Time:   "time (hold a button for the same duration as a soft tone)",
	}
	var parts []string
	for _, c := range v.Categories {
		parts = append(parts, desc[c])
	}
	fmt.Fprintf(&sb, "Everybody is playing Sense Check right now, a test of the senses with up to 100 points per round. "+
		"This match has %d round(s) per category in this order: %s. ",
		v.PerCategory, strings.Join(parts, ", then "))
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
