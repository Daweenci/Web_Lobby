package main

import (
	"errors"
	"log"
	"math/rand"
	"slices"
	"sync"
	"time"
)

// Jede Lobby hat einen Regisseur. Schreibt ein Spieler, sammelt er kurz weitere
// Nachrichten, würfelt, wie die Bots drauf sind (bot_mood.go), holt sich ein Skript von
// Gemini (bot_script.go) und spielt es ab. Gemini bestimmt, wer was sagt, das Tempo
// kommt von hier.
//
// Schreibt währenddessen wieder ein Spieler, hören die Bots auf, die noch am Anfang
// ihrer Nachricht sind. Was sie sagen wollten, geht mit in die nächste Anfrage.

const (
	quietTime        = time.Second     // so lange muss Ruhe sein, bis die Bots loslegen
	maxCollectTime   = 5 * time.Second // danach auch, wenn noch jemand schreibt
	maxPlansPerMin   = 10
	maxAttempts      = 3
	retryDelay       = time.Second // beim dritten Versuch doppelt so lang
	pollInterval     = 100 * time.Millisecond
	typingRefresh    = 2 * time.Second
	maxReadingTime   = 3500 * time.Millisecond
	maxFirstDelay    = 4 * time.Second // auf die erste Antwort soll niemand lange warten
	maxBotTypingTime = 8 * time.Second
)

// Mindestabstand zweier Anfragen. Variable, damit die Tests nicht so lange warten müssen
var planGap = 4 * time.Second

// callBots meldet dem Regisseur eine neue Nachricht eines Spielers, für den ein Key da ist.
func callBots(lobby *Lobby) {
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	lobby.wantedSeq = lobby.chatSeq
	lobby.lastCall = time.Now()
	if lobby.interrupt != nil {
		close(lobby.interrupt)
		lobby.interrupt = nil
	}
	if !lobby.directing {
		lobby.directing = true
		go lobby.direct()
	}
}

// direct läuft pro Lobby höchstens einmal, und zwar bis nichts mehr zu beantworten ist.
func (lobby *Lobby) direct() {
	var unsent []scriptLine
	for {
		lobby.collect()
		started := time.Now()
		lines, round, seq := lobby.plan(unsent)
		unsent = lobby.perform(lines, round, seq, started)

		lobby.Lock.Lock()
		if lobby.Closed || len(lobby.Bots) == 0 || lobby.wantedSeq <= seq && lobby.outburst == nil {
			lobby.directing = false
			lobby.Lock.Unlock()
			return
		}
		lobby.Lock.Unlock()
	}
}

// collect wartet, bis die Spieler ausgeredet haben und wieder eine Anfrage erlaubt ist.
func (lobby *Lobby) collect() {
	deadline := time.Now().Add(maxCollectTime)
	for {
		lobby.Lock.RLock()
		closed, quiet := lobby.Closed, time.Since(lobby.lastCall) >= quietTime
		lobby.Lock.RUnlock()
		ready := quiet && !isAnyoneTyping(lobby) || time.Now().After(deadline)
		if closed || ready && lobby.mayPlan() {
			return
		}
		time.Sleep(pollInterval)
	}
}

// mayPlan und plan benutzen planTimes ohne Lock, es gibt ja nur einen Regisseur.
func (lobby *Lobby) mayPlan() bool {
	lobby.planTimes = slices.DeleteFunc(lobby.planTimes, func(t time.Time) bool { return time.Since(t) > time.Minute })
	n := len(lobby.planTimes)
	return n == 0 || n < maxPlansPerMin && time.Since(lobby.planTimes[n-1]) >= planGap
}

// plan holt das nächste Skript. seq ist die letzte Nachricht, die es berücksichtigt.
func (lobby *Lobby) plan(unsent []scriptLine) (lines []scriptLine, round botRound, seq int) {
	lobby.Lock.Lock()
	seq = lobby.chatSeq
	if lobby.Closed || len(lobby.Bots) == 0 {
		lobby.Lock.Unlock()
		return nil, round, seq
	}
	newMessages := min(seq-lobby.plannedSeq, len(lobby.botChat()))
	lobby.plannedSeq = seq
	if lobby.botRoom != lobby.match {
		lobby.botRoom = lobby.match // ins Spiel oder zurück in die Lobby
		unsent = nil
	}
	unsent = slices.DeleteFunc(unsent, func(line scriptLine) bool { return !slices.Contains(lobby.Bots, line.bot) })
	round = rollRound(lobby)
	o := lobby.outburst
	lobby.outburst = nil
	if o != nil {
		round.burstOut(*o, newMessages == 0)
	}
	request := newScriptRequest(lobby, round, newMessages, unsent)
	senders := lobby.sendersOfLast(newMessages)
	lobby.Lock.Unlock()

	// Es zahlt der Letzte mit Key oder der Admin, wenn er seinen freigegeben hat.
	// Seit der Nachricht kann der Key entfernt worden oder der Spieler gegangen sein
	var keyOwnerID, apiKey string
	for _, sender := range senders {
		// Wer selbst "Save API quota" an hat, schreibt nur für die anderen Menschen
		if getKeySaver(sender) {
			continue
		}
		if keyOwnerID, apiKey = botKeyFor(lobby, sender); apiKey != "" {
			break
		}
	}
	if apiKey == "" && o != nil {
		// Automatische Spiel-Reaktionen (Card-Ludo-Outburst & Blackout-Reveal) laufen immer über den Admin
		lobby.Lock.RLock()
		keyOwnerID, apiKey = lobby.gameBotKeyLocked()
		lobby.Lock.RUnlock()
		if apiKey == "" || getKeySaver(keyOwnerID) {
			return nil, round, seq
		}
	}
	if apiKey == "" {
		return nil, round, seq
	}

	var err error
	for attempt := range maxAttempts {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt) * retryDelay)
		}
		lobby.planTimes = append(lobby.planTimes, time.Now())
		if lines, err = requestScript(apiKey, request); !isTemporary(err) {
			break
		}
	}
	if err != nil {
		log.Printf("bots of lobby %s: %v", lobby.ID, err)
		if keyOwner, ok := getActivePlayer(keyOwnerID); ok {
			code, msg := geminiErrorCode(err)
			sendCodeError(keyOwner, CodeBotsCantAnswer, "The bots can't answer: "+msg, MsgParams{"reasonCode": string(code)})
		}
	}
	return lines, round, seq
}

// isTemporary: Gemini ist überlastet oder hat etwas Unlesbares geschickt.
func isTemporary(err error) bool {
	var apiErr *geminiError
	return errors.Is(err, errBadScript) || errors.As(err, &apiErr) && apiErr.Status >= 500
}

// sendersOfLast liefert die Spieler unter den letzten n Nachrichten, den neuesten zuerst.
// Erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) sendersOfLast(n int) []string {
	var senders []string
	chat := lobby.botChat()
	for _, msg := range slices.Backward(chat[len(chat)-n:]) {
		if !msg.IsBot && !slices.Contains(senders, msg.SenderID) {
			senders = append(senders, msg.SenderID)
		}
	}
	return senders
}

// perform spielt ein Skript ab und liefert die Zeilen, zu denen es nicht mehr kam.
// Jede Zeile wartet auf die davor, nur Bots derselben Gruppe tippen gleichzeitig. Die
// erste kommt immer, sonst könnte ein Spieler die Bots mit Spam zum Schweigen bringen.
func (lobby *Lobby) perform(lines []scriptLine, round botRound, seq int, started time.Time) (unsent []scriptLine) {
	if len(lines) == 0 {
		return nil
	}

	interrupt := make(chan struct{})
	lobby.Lock.Lock()
	if lobby.wantedSeq > seq {
		close(interrupt)
	} else {
		lobby.interrupt = interrupt
	}
	question := ""
	if chat := lobby.botChat(); len(chat) > 0 {
		question = chat[len(chat)-1].Content
	}
	inGame := lobby.botRoom != nil
	lobby.Lock.Unlock()

	// Antwortet als Erster jemand, der spät hinschaut, rücken alle entsprechend vor
	firstTurn, _ := round.turnOf(lines[0].bot)
	tooLate := max(firstTurn.lookAfter-maxFirstDelay, 0)

	var wg sync.WaitGroup
	sent := make([]bool, len(lines))
	done := make([]chan struct{}, len(lines))
	for i := range lines {
		done[i] = make(chan struct{})
	}
	for i, line := range lines {
		wg.Add(1)
		go func() {
			defer wg.Done()
			defer close(done[i])

			turn, _ := round.turnOf(line.bot)
			wroteBefore := false // in dieser Runde
			previous := -1       // letzte Zeile, die er gesehen hat
			for j, earlier := range lines[:i] {
				if earlier.bot == line.bot {
					wroteBefore = true
				} else if other, _ := round.turnOf(earlier.bot); !wroteBefore && other.group == turn.group {
					continue
				}
				if <-done[j]; !sent[j] {
					return
				}
				previous = j
			}

			var pause time.Duration
			switch {
			case previous >= 0 && lines[previous].bot == line.bot:
				pause = between(300*time.Millisecond, 1200*time.Millisecond)
			case wroteBefore:
				pause = readingTime(lines[previous].text) + between(0, 3*time.Second)
			default:
				// Gelesen haben sie, während Gemini geschrieben hat
				look := max(turn.lookAfter-tooLate, readingTime(question))
				pause = max(look-time.Since(started), 0)
				if previous >= 0 {
					pause = max(pause, readingTime(lines[previous].text))
				}
			}
			stop := interrupt
			if i == 0 {
				stop = nil
			}
			sent[i] = line.bot.write(lobby, line.text, inGame, pause, stop)
		}()
	}
	wg.Wait()

	lobby.Lock.Lock()
	if lobby.interrupt == interrupt {
		lobby.interrupt = nil
	}
	lobby.Lock.Unlock()

	for i, line := range lines {
		if !sent[i] {
			unsent = append(unsent, line)
		}
	}
	return unsent
}

// write liest, tippt und schickt eine Nachricht ab. Wird stop geschlossen, bevor der
// Bot die Hälfte getippt hat, hört er auf.
// inGame: im Spiel-Chat. Ist das Spiel inzwischen vorbei oder hat eines begonnen,
// passt die Nachricht nicht mehr.
func (bot *Bot) write(lobby *Lobby, text string, inGame bool, pause time.Duration, stop <-chan struct{}) bool {
	if !bot.wait(pause, stop) {
		return false
	}
	hideTyping := bot.showTyping(lobby, inGame)
	typing := bot.typingTime(text)
	if !bot.wait(typing/2, stop) {
		hideTyping()
		return false
	}
	finished := bot.wait(typing/2, nil)
	hideTyping()
	if !finished {
		return false
	}

	// Prüfen und Anhängen unter demselben Lock, damit ein gerade entfernter
	// Bot nichts mehr schreibt
	msg := LobbyChatMessage{SenderID: bot.ID, SenderName: bot.Name, IsBot: true, Content: text, InGame: inGame}
	lobby.Lock.Lock()
	if lobby.Closed || !slices.Contains(lobby.Bots, bot) || lobby.match != lobby.botRoom {
		lobby.Lock.Unlock()
		return false
	}
	lobby.addChatMessage(msg)
	lobby.Lock.Unlock()

	if inGame {
		broadcastGameChat(lobby, msg)
	} else {
		broadcastLobbyChatMessage(lobby, msg)
	}
	return true
}

func readingTime(text string) time.Duration {
	reading := 500*time.Millisecond + time.Duration(len(text))*25*time.Millisecond
	return jitter(min(reading, maxReadingTime))
}

// typingTime hängt von der Länge und der Energy ab: rund 11 Zeichen pro Sekunde bei
// Energy 1, 16 bei Energy 5.
func (bot *Bot) typingTime(text string) time.Duration {
	perChar := time.Duration(96-7*bot.Personality.EnergyLevel) * time.Millisecond
	typing := 400*time.Millisecond + time.Duration(len([]rune(text)))*perChar
	return jitter(min(typing, maxBotTypingTime))
}

func jitter(d time.Duration) time.Duration {
	return time.Duration(float64(d) * (0.85 + 0.3*rand.Float64()))
}

// showTyping zeigt die Tipp-Anzeige, bis die zurückgegebene Funktion sie beendet.
func (bot *Bot) showTyping(lobby *Lobby, inGame bool) (hide func()) {
	stop, stopped := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(stopped)
		for {
			broadcastTyping(lobby, bot.ID, bot.Name, true, inGame)
			select {
			case <-stop:
				return
			case <-time.After(typingRefresh):
			}
		}
	}()
	return func() {
		close(stop)
		<-stopped
		broadcastTyping(lobby, bot.ID, bot.Name, false, inGame)
	}
}
