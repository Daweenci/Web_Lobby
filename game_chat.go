package main

import (
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// Während eines Spiels gibt es einen eigenen Chat. Er beginnt leer, wird nicht
// gespeichert und endet mit dem Spiel. Der Lobby-Chat läuft daneben weiter, für wer
// gerade in der Lobby statt im Spiel ist.
//
// Die Bots schreiben dann nur im Spiel-Chat. Sie bekommen dafür den Stand des Spiels
// und was zuletzt passiert ist, damit sie darüber reden können wie Mitspieler.

const maxMatchLog = 15 // so viele Ereignisse sehen die Bots

type logEntry struct {
	at   time.Time
	text string
}

// Alle folgenden Methoden erwarten, dass der Aufrufer lobby.Lock hält.

// botChat ist der Chat, in dem die Bots gerade schreiben.
func (lobby *Lobby) botChat() []LobbyChatMessage {
	if lobby.match != nil {
		return lobby.match.chat
	}
	return lobby.ChatHistory
}

// switchBotChat: Ein Spiel beginnt oder endet. Was die Bots im alten Chat noch sagen
// wollten, passt nicht mehr.
func (lobby *Lobby) switchBotChat() {
	lobby.outburst = nil
	lobby.wantedSeq = lobby.chatSeq
	lobby.plannedSeq = lobby.chatSeq
	if lobby.interrupt != nil {
		close(lobby.interrupt)
		lobby.interrupt = nil
	}
}

// gameChatters bekommen den Spiel-Chat: Mitglieder, die das Spiel sehen. Zuschauer
// von außen lesen ihn nicht.
func (lobby *Lobby) gameChatters() []*Player {
	if lobby.match == nil {
		return nil
	}
	return slices.DeleteFunc(slices.Clone(lobby.Players), func(p *Player) bool { return lobby.match.away[p.ID] })
}

// recordEvents schreibt die wichtigen Ereignisse in Worten mit, für die Bots.
func (m *match) recordEvents(events []game.Event, now time.Time) {
	if m.recorder != nil {
		m.recorder.observe(events, now)
	}
	name := func(seat int) string {
		if seat < 0 || seat >= len(m.players) {
			return "someone"
		}
		return m.players[seat].Name
	}
	for _, e := range events {
		var text string
		switch e.Type {
		case game.EventCaptured:
			text = fmt.Sprintf("%s landed on a figure of %s and sent it back into the house", name(e.Seat), name(e.Victim))
		case game.EventTrapped:
			if e.Seat == e.Victim {
				text = fmt.Sprintf("%s landed on their own trap and flew back", name(e.Victim))
			} else {
				text = fmt.Sprintf("%s landed on the trap of %s and flew 5 fields back", name(e.Victim), name(e.Seat))
			}
		case game.EventBlocked:
			text = fmt.Sprintf("%s tried to hit a figure of %s, but it had a shield", name(e.Seat), name(e.Victim))
		case game.EventTrapBroken:
			text = fmt.Sprintf("the shield of %s broke the trap of %s", name(e.Victim), name(e.Seat))
		case game.EventPlayed:
			if (e.As == game.Stop || e.As == "" && e.Card == game.Stop) && e.Victim != e.Seat {
				text = fmt.Sprintf("%s froze a figure of %s with a Stop card", name(e.Seat), name(e.Victim))
			}
		case game.EventGoal:
			text = fmt.Sprintf("%s brought a figure into the goal", name(e.Seat))
		case game.EventWin:
			text = fmt.Sprintf("%s won the game", name(e.Seat))
		}
		if text != "" {
			m.log = append(m.log, logEntry{now, text})
		}
	}
	if extra := len(m.log) - maxMatchLog; extra > 0 {
		m.log = slices.Delete(m.log, 0, extra)
	}
}

// describeMatch erzählt den Bots, wie das Spiel steht.
func (lobby *Lobby) describeMatch(now time.Time) string {
	m := lobby.match
	if m.bark != nil {
		return lobby.describeBarkBoom()
	}
	if m.blanked != nil {
		return lobby.describeBlanked(now)
	}
	if m.senses != nil {
		return lobby.describeSenses(now)
	}
	v := m.game.View(-1)
	var sb strings.Builder
	sb.WriteString("Everybody is playing a game of Card Ludo right now. ")
	sb.WriteString(fmt.Sprintf("It has been running for %s.\n\nHow it stands, figures out of 4:\n", roughly(now.Sub(time.UnixMilli(v.StartAt)))))
	for seat, s := range v.Seats {
		goal, house := 0, 0
		for _, f := range s.Figures {
			switch {
			case f.Pos >= v.Lap:
				goal++
			case f.Pos == game.Home:
				house++
			}
		}
		who := "player"
		if m.players[seat].IsBot {
			who = "bot"
		}
		state := ""
		switch {
		case m.gone[s.ID]:
			state = ", left the game, the computer plays for them"
		case m.offline[s.ID] || m.away[s.ID]:
			state = ", not watching right now, the computer plays for them"
		}
		fmt.Fprintf(&sb, "- %s (%s%s): %d in the goal, %d still in the house, knocked out %d figures so far\n",
			m.players[seat].Name, who, state, goal, house, s.Captures)
	}
	if len(m.log) > 0 {
		sb.WriteString("\nWhat happened lately, oldest first:\n")
		for _, entry := range m.log {
			fmt.Fprintf(&sb, "- %s ago: %s\n", roughly(now.Sub(entry.at)), entry.text)
		}
	}
	sb.WriteString("\nHow the bots feel right now:\n")
	for seat, p := range m.players {
		if b := m.moods[seat]; b != nil {
			fmt.Fprintf(&sb, "- %s: %s\n", p.Name, m.feeling(b, now))
		}
	}
	if n := lobby.spectatorCount(); n > 0 {
		fmt.Fprintf(&sb, "\n%d people are watching the game.\n", n)
	}
	return sb.String()
}

func (lobby *Lobby) describeBarkBoom() string {
	m := lobby.match
	v := m.bark.View(-1)
	var sb strings.Builder
	sb.WriteString("Everybody is playing Bark & Boom right now (a funny dog-themed Exploding Kittens card game — draw cards without hitting a Boom Pup, last survivor wins). ")
	fmt.Fprintf(&sb, "Draw pile: %d cards left (%d Boom Pups hiding inside). ", v.DeckCount, v.BombsLeft)
	if v.Turn >= 0 && v.Turn < len(m.players) {
		fmt.Fprintf(&sb, "Current turn: %s (%d turn(s) to take).\n", m.players[v.Turn].Name, v.TurnsLeft)
	}
	sb.WriteString("\nPlayers:\n")
	for seat, s := range v.Seats {
		status := fmt.Sprintf("alive, %d cards", s.Cards)
		if !s.Alive {
			status = "EXPLODED (eliminated)"
		}
		fmt.Fprintf(&sb, "- %s: %s (defuses used: %d)\n", m.players[seat].Name, status, s.DefusesUsed)
	}
	return sb.String()
}

// roughly rundet so, wie Menschen über Zeit reden.
func roughly(d time.Duration) string {
	switch {
	case d < 10*time.Second:
		return "a few seconds"
	case d < time.Minute:
		return fmt.Sprintf("%d seconds", int(d.Seconds())/5*5)
	case d < 2*time.Minute:
		return "about a minute"
	default:
		return fmt.Sprintf("about %d minutes", int(d.Minutes()))
	}
}

// feeling beschreibt die Laune eines Bots in Worten. Der Groll gilt immer einem
// bestimmten Mitspieler.
func (m *match) feeling(b *botMood, now time.Time) string {
	target, anger := m.angriest(b, now)
	var mood string
	switch {
	case anger < 0.15:
		mood = "calm"
	case anger < 0.4:
		mood = "a bit annoyed at " + m.players[target].Name
	case anger < 0.7:
		mood = "annoyed at " + m.players[target].Name
	default:
		mood = "really angry at " + m.players[target].Name + " and wants revenge"
	}
	switch {
	case b.tilt >= 0.75:
		mood += ", tilts easily"
	case b.tilt <= 0.25:
		mood += ", hard to tilt"
	}
	return mood
}

// angriest liefert den Platz, gegen den der Bot den größten Groll hat.
func (m *match) angriest(b *botMood, now time.Time) (seat int, anger float64) {
	seat = -1
	for s := range m.players {
		if _, known := b.grudge[s]; !known {
			continue
		}
		if v := b.against(s, now).value; v > anger {
			seat, anger = s, v
		}
	}
	return seat, anger
}

const (
	angerTalk      = 0.4         // so viel wahrscheinlicher redet ein Bot mit vollem Groll
	outburstMin    = 0.3         // ab so viel Groll kann ein Bot ungefragt loslegen
	outburstChance = 0.9         // mal Tilt mal Groll
	outburstGap    = time.Minute // höchstens so oft je Bot
)

// botAnger: wie sehr sich ein Bot im Spiel gerade ärgert, 0 bis 1. Wer leicht tiltet,
// zeigt es mehr.
func (lobby *Lobby) botAnger(bot *Bot) float64 {
	m := lobby.match
	if m == nil {
		return 0
	}
	seat := m.rules.SeatOf(bot.ID)
	b := m.moods[seat]
	if b == nil {
		return 0
	}
	_, anger := m.angriest(b, time.Now())
	return anger * (0.25 + 0.75*b.tilt)
}

// outburst: Ein Bot ärgert sich so, dass er ungefragt etwas schreibt (oder reagiert auf eine Auflösung).
type outburst struct {
	bot        *Bot
	what       string // was ihn ärgert
	payerID    string // der Mensch, der es ausgelöst hat
	customNote string // eigener Hinweis für den Regisseur, z. B. Blackout-Reveal
}

// maybeOutburst würfelt nach einem Ärgernis, ob der Bot im Chat etwas dazu sagt.
// Nur wer leicht tiltet, tut das überhaupt. Automatische Spiel-Reaktionen laufen
// immer über den Key des Lobby-Admins (entfallen, wenn der Admin Sparmodus an hat).
func (lobby *Lobby) maybeOutburst(m *match, seat, by int, now time.Time) {
	b := m.moods[seat]
	if b == nil || by < 0 || by >= len(m.players) || len(m.log) == 0 {
		return
	}
	if lobby.AdminID != "" && getKeySaver(lobby.AdminID) {
		return
	}
	anger := b.against(by, now).value
	if anger < outburstMin || now.Sub(m.outburstAt[seat]) < outburstGap || moodRand.Float64() >= outburstChance*b.tilt*anger {
		return
	}
	i := slices.IndexFunc(lobby.Bots, func(bot *Bot) bool { return bot.ID == m.players[seat].ID })
	if i < 0 {
		return
	}
	if m.outburstAt == nil {
		m.outburstAt = map[int]time.Time{}
	}
	m.outburstAt[seat] = now
	lobby.outburst = &outburst{bot: lobby.Bots[i], what: m.log[len(m.log)-1].text, payerID: lobby.AdminID}
	if !lobby.directing {
		lobby.directing = true
		go lobby.direct()
	}
}

// burstOut sorgt dafür, dass der verärgerte Bot schreibt. Ohne neue Nachrichten
// schreibt nur er, und höchstens einer legt nach.
func (round *botRound) burstOut(o outburst, alone bool) {
	if o.customNote != "" {
		if alone {
			round.extras = min(round.extras, 1)
		}
		round.note = o.customNote
		return
	}
	for i := range round.turns {
		if round.turns[i].bot == o.bot {
			round.turns[i].talkative = true
		} else if alone {
			round.turns[i].talkative = false
		}
	}
	if alone {
		round.extras = min(round.extras, 1)
	}
	round.note = fmt.Sprintf("Nobody asked, but %s is annoyed about what just happened (%s) and says something about it on its own, in its own style. ", o.bot.Name, o.what) +
		"The other bots only answer if they really want to."
}

const gameChatInstructions = `This chat is the in-game chat of the running game. It is separate from the lobby chat and starts empty with every game. The bots are playing in this game themselves.

In the game chat:
- Talk about the game: what just happened, who is ahead, bad luck, revenge, a close race. Banter, trash talk, cheering and complaining, the way people chat while they play.
- Keep it even shorter than in the lobby: people are busy playing. A few words are often enough.
- Use the state of the game and what happened lately below, but don't recite it. Mention only what a player would naturally notice or care about.
- A bot never tells which cards it holds or what it plans to do next.
- If a player asks about something else, the bots still answer, briefly and in character.

Mood:
- Below it says how each bot feels right now. The mood only colors how a bot reacts. Its personality stays exactly the same, a calm bot does not turn into a different person because it lost a figure.
- How much a bot shows it depends on how easily it tilts. A bot that is hard to tilt stays relaxed even when it is annoyed: a sigh, a joke, a shrug. A bot that tilts easily and is angry at someone gets salty: sarcasm, trash talk, cursing at its bad luck, announcing revenge on that player.
- Being calm again comes with time. A bot that just got its revenge is satisfied.
- Even an angry bot stays within what a decent person says in a heated game: it is about the game. No slurs, no threats, no telling anyone to hurt or kill themselves, nothing about someone's looks, origin, identity or real life.`

func broadcastGameChat(lobby *Lobby, msg LobbyChatMessage) {
	lobby.Lock.RLock()
	players := lobby.gameChatters()
	lobby.Lock.RUnlock()
	sendToAll(players, LobbyChatMessageResponse{
		BaseResponse: newBaseResponse(ResponseLobbyChatMessage),
		LobbyID:      lobby.ID,
		SenderName:   msg.SenderName,
		SenderID:     msg.SenderID,
		Content:      msg.Content,
		IsBot:        msg.IsBot,
		InGame:       true,
	})
}
