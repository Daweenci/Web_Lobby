package main

import (
	"fmt"
	"math/rand"
	"slices"
	"strings"
	"time"
)

// Vor jeder Anfrage wird gewürfelt, wie die Bots gerade drauf sind. Wer gemeint ist,
// entscheidet Gemini, und wer gemeint ist, antwortet auch ohne Lust. Nur bei Nachrichten
// an niemand Bestimmten zählt der Würfel. Gemini selbst kann nicht zufällig entscheiden,
// es macht dann fast immer dasselbe.

const (
	recentMessages = 8 // so weit zurück zählt, wer zuletzt viel geredet hat
	fairShare      = 2 // so viele davon darf ein Bot haben, ohne dass seine Lust sinkt

	sameMoment       = 500 * time.Millisecond // wer so kurz nacheinander hinschaut, tippt gleichzeitig
	firstExtraChance = 0.3                    // dass nach den Antworten noch jemand etwas nachlegt
	nextExtraChance  = 0.1
	splitChance      = 0.15 // zwei kurze Nachrichten statt einer
)

type botTurn struct {
	bot       *Bot
	lookAfter time.Duration // so spät schaut er in den Chat
	group     int           // Bots derselben Gruppe kennen die Antwort des anderen nicht
	talkative bool
	splits    bool
}

type botRound struct {
	turns  []botTurn // in der Reihenfolge, in der sie schreiben
	extras int
	note   string // was Gemini sonst noch wissen muss, zum Beispiel ein Wutausbruch
}

// rollRound erwartet, dass der Aufrufer lobby.Lock hält.
func rollRound(lobby *Lobby) botRound {
	var round botRound
	closest, closestGap := -1, 0.0
	anyTalkative := false
	for i, bot := range lobby.Bots {
		// Wer sich im Spiel gerade ärgert, redet eher
		gap := rand.Float64() - talkChance(bot, lobby.botChat()) - angerTalk*lobby.botAnger(bot)
		if closest < 0 || gap < closestGap {
			closest, closestGap = i, gap
		}
		anyTalkative = anyTalkative || gap < 0
		round.turns = append(round.turns, botTurn{
			bot:       bot,
			lookAfter: lookDelay(bot.Personality.EnergyLevel),
			talkative: gap < 0,
			splits:    rand.Float64() < splitChance,
		})
	}
	if !anyTalkative && closest >= 0 {
		round.turns[closest].talkative = true // einer antwortet immer
	}

	slices.SortStableFunc(round.turns, func(a, b botTurn) int { return int(a.lookAfter - b.lookAfter) })
	for i := 1; i < len(round.turns); i++ {
		round.turns[i].group = round.turns[i-1].group
		if round.turns[i].lookAfter-round.turns[i-1].lookAfter >= sameMoment {
			round.turns[i].group++
		}
	}

	if rand.Float64() < firstExtraChance {
		round.extras = 1
		if rand.Float64() < nextExtraChance {
			round.extras = 2
		}
	}
	return round
}

func talkChance(bot *Bot, history []LobbyChatMessage) float64 {
	chance := 0.35 + 0.1*float64(bot.Personality.EnergyLevel)
	recent := history[max(0, len(history)-recentMessages):]
	own := 0
	for _, m := range recent {
		if m.SenderID == bot.ID {
			own++
		}
	}
	if own > fairShare {
		chance -= 0.15 * float64(own-fairShare)
	} else if own == 0 && len(recent) == recentMessages {
		chance += 0.2
	}
	return min(max(chance, 0.1), 0.95)
}

// lookDelay: Meistens schaut ein Bot gleich hin, manchmal ist er gerade woanders.
// Variable, damit die Tests nicht so lange warten müssen.
var lookDelay = rollLookDelay

func rollLookDelay(energy int) time.Duration {
	if rand.Float64() < 0.45-0.07*float64(energy) {
		return between(6*time.Second, 12*time.Second)
	}
	return between(time.Second, 4*time.Second)
}

func between(from, to time.Duration) time.Duration {
	return from + time.Duration(rand.Int63n(int64(to-from)))
}

func (round botRound) turnOf(bot *Bot) (botTurn, bool) {
	i := slices.IndexFunc(round.turns, func(t botTurn) bool { return t.bot == bot })
	if i < 0 {
		return botTurn{}, false
	}
	return round.turns[i], true
}

func (round botRound) maxLines() int {
	n := len(round.turns) + round.extras
	for _, turn := range round.turns {
		if turn.splits {
			n++
		}
	}
	return n
}

// describe ist der Teil der Anfrage, der sich jede Runde ändert.
func (round botRound) describe() string {
	var sb strings.Builder
	sb.WriteString("This round, in the order in which the bots look at the chat:\n")
	for i, turn := range round.turns {
		mood := "does not feel like talking"
		if turn.talkative {
			mood = "feels like talking"
		}
		fmt.Fprintf(&sb, "%d. %s: %s", i+1, turn.bot.Name, mood)
		var together []string
		for _, earlier := range round.turns[:i] {
			if earlier.group == turn.group {
				together = append(together, earlier.bot.Name)
			}
		}
		if len(together) > 0 {
			fmt.Fprintf(&sb, ". Types at the same moment as %s and has not seen that message yet", strings.Join(together, " and "))
		}
		if turn.splits {
			sb.WriteString(". If it answers, it sends two very short messages in a row instead of one")
		}
		sb.WriteString("\n")
	}
	if round.note != "" {
		sb.WriteString(round.note + "\n")
	}
	switch round.extras {
	case 0:
		sb.WriteString("Extra messages after the answers: none.\n")
	case 1:
		sb.WriteString("Extra messages after the answers: one.\n")
	default:
		fmt.Fprintf(&sb, "Extra messages after the answers: up to %d.\n", round.extras)
	}
	return sb.String()
}
