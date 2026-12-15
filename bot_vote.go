package main

import (
	"math/rand"
	"slices"
	"time"
)

// Bots richten sich nach den Spielern: Sind alle bereit, stimmen sie nacheinander
// auch für den Start, und mit der letzten Stimme beginnt der Countdown (match.go).
// Zieht ein Spieler zurück, ziehen sie ebenfalls zurück.

// Variable, damit die Tests nicht so lange warten müssen
var botVoteDelay = func() time.Duration {
	return time.Second + time.Duration(rand.Int63n(int64(3*time.Second)))
}

// Alle Methoden hier außer vote erwarten, dass der Aufrufer lobby.Lock hält.

func (lobby *Lobby) isReady(id string) bool {
	return slices.Contains(lobby.GameStart, PlayerStarted{ID: id})
}

func (lobby *Lobby) setReady(id string, ready bool) {
	lobby.GameStart = slices.DeleteFunc(lobby.GameStart, func(p PlayerStarted) bool { return p.ID == id })
	if ready {
		lobby.GameStart = append(lobby.GameStart, PlayerStarted{ID: id})
	}
}

func (lobby *Lobby) allPlayersReady() bool {
	return !slices.ContainsFunc(lobby.Players, func(p *Player) bool { return !lobby.isReady(p.ID) })
}

// updateBotVotes gehört hinter jede Änderung an Spielern, Bots oder Stimmen. Während
// eines Spiels wird nicht abgestimmt.
func (lobby *Lobby) updateBotVotes() {
	lobby.updateCountdown()
	if lobby.match != nil {
		return
	}
	want := lobby.allPlayersReady()
	for _, bot := range lobby.Bots {
		if bot.voting || lobby.isReady(bot.ID) == want {
			continue
		}
		bot.voting = true
		go bot.vote(lobby)
	}
}

// vote entscheidet erst nach der Wartezeit, weil sich die Spieler bis dahin
// umentschieden haben können.
func (bot *Bot) vote(lobby *Lobby) {
	if !bot.wait(botVoteDelay(), nil) {
		return
	}

	lobby.Lock.Lock()
	bot.voting = false
	want := lobby.allPlayersReady()
	changed := lobby.match == nil && slices.Contains(lobby.Bots, bot) && lobby.isReady(bot.ID) != want
	if changed {
		lobby.setReady(bot.ID, want)
		lobby.updateCountdown()
	}
	lobby.Lock.Unlock()

	if changed {
		broadcastLobbyUpdate(lobby)
	}
}
