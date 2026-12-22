package main

import (
	"slices"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/blanked"
	"github.com/Daweenci/Web_Lobby/senses"
)

const (
	senseCheck   = "sense-check"
	blankedGame  = "blanked"
	barkBoomGame = "bark-boom"
)

// GameInfo beschreibt ein Spiel, das der Admin in der Lobby auswählen kann. Name,
// Beschreibung und Bild kennt der Client (client/src/games.ts), der Server nur die ID.
type GameInfo struct {
	ID                 string
	Name               string // für die Bots, der Client hat seinen eigenen
	MinPlayers         int
	MaxPlayers         int
	KeyRequiredForBots bool // braucht einen Gemini-Key, sobald Bots mitspielen
	recorder           func(m *match) roundRecorder // was nach dem Spiel in Erinnerung bleibt (round_memory.go)
}

// games sind alle Spiele, das erste ist die Vorauswahl einer neuen Lobby.
var games = []GameInfo{
	{ID: "card-ludo", Name: "Card Ludo", MinPlayers: 2, MaxPlayers: 4, recorder: newLudoRecorder},
	{ID: senseCheck, Name: "Sense Check", MinPlayers: senses.MinSeats, MaxPlayers: senses.MaxSeats},
	{ID: blankedGame, Name: "Blackout", MinPlayers: blanked.MinSeats, MaxPlayers: blanked.MaxSeats, KeyRequiredForBots: true},
	{ID: barkBoomGame, Name: "Bark & Boom", MinPlayers: barkboom.MinSeats, MaxPlayers: barkboom.MaxSeats},
}

func knownGame(id string) bool {
	return slices.ContainsFunc(games, func(g GameInfo) bool { return g.ID == id })
}

func gameInfo(id string) GameInfo {
	if i := slices.IndexFunc(games, func(g GameInfo) bool { return g.ID == id }); i >= 0 {
		return games[i]
	}
	return games[0]
}

func gameName(id string) string { return gameInfo(id).Name }

// gameOrDefault macht aus einem unbekannten Spiel, etwa aus einer alten Lobby, das erste.
func gameOrDefault(id string) string {
	if knownGame(id) {
		return id
	}
	return games[0].ID
}

type SelectGameRequest struct {
	Type    MessageType `json:"type"`
	LobbyID string      `json:"lobbyID"`
	Game    string      `json:"game"`
}

// selectGameHandler wechselt das Spiel der Lobby. Wer schon bereit war, war das für
// das alte Spiel, deshalb fängt der Start dann von vorn an.
func selectGameHandler(player *Player, msg SelectGameRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}

	lobby.Lock.Lock()
	var failure codedText
	switch {
	case lobby.AdminID != player.ID:
		failure = codedText{code: CodeOnlyAdmin, text: notAdminMessage}
	case !knownGame(msg.Game):
		failure = codedText{code: CodeUnknownGame, text: "This game does not exist"}
	case lobby.match != nil:
		failure = codedText{code: CodeWaitGameOver, text: "Wait until the current game is over"}
	}
	if failure.code != "" {
		lobby.Lock.Unlock()
		sendCodedError(player, failure)
		return
	}
	if lobby.Game == msg.Game {
		lobby.Lock.Unlock()
		return
	}
	lobby.Game = msg.Game
	lobby.GameStart = nil
	lobby.updateCountdown()
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
}

type SetSensesConfigRequest struct {
	Type    MessageType   `json:"type"`
	LobbyID string        `json:"lobbyID"`
	Config  senses.Config `json:"config"`
}

// setSensesConfigHandler ändert die Sense-Check-Einstellungen der Lobby (Kategorien
// in fester interner Reihenfolge und 1 bis 5 Runden je Kategorie).
func setSensesConfigHandler(player *Player, msg SetSensesConfigRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}

	var validCats []senses.Category
	for _, known := range senses.Categories {
		if slices.Contains(msg.Config.Categories, known) {
			validCats = append(validCats, known)
		}
	}

	lobby.Lock.Lock()
	var failure codedText
	switch {
	case lobby.AdminID != player.ID:
		failure = codedText{code: CodeOnlyAdmin, text: notAdminMessage}
	case lobby.match != nil:
		failure = codedText{code: CodeWaitGameOver, text: "Wait until the current game is over"}
	case len(validCats) == 0:
		failure = codedText{code: CodePickOneCategory, text: "Pick at least one category"}
	case msg.Config.PerCategory < senses.MinPerCategory || msg.Config.PerCategory > senses.MaxPerCategory:
		failure = codedText{code: CodeRoundsRange, text: "Rounds per category must be between 1 and 5"}
	}
	if failure.code != "" {
		lobby.Lock.Unlock()
		sendCodedError(player, failure)
		return
	}
	next := senses.Config{Categories: validCats, PerCategory: msg.Config.PerCategory}
	prev := lobby.SensesConfig.Normalize()
	if prev.PerCategory == next.PerCategory && slices.Equal(prev.Categories, next.Categories) {
		lobby.Lock.Unlock()
		return
	}
	lobby.SensesConfig = next
	lobby.GameStart = nil
	lobby.updateCountdown()
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
}

type SetBarkConfigRequest struct {
	Type    MessageType     `json:"type"`
	LobbyID string          `json:"lobbyID"`
	Config  barkboom.Config `json:"config"`
}

// setBarkConfigHandler ändert die Bark-&-Boom-Einstellungen der Lobby (1 bis 4 Bomben
// und ob nach dem Entschärfen die Stelle gewählt oder das Deck gemischt wird).
func setBarkConfigHandler(player *Player, msg SetBarkConfigRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}

	lobby.Lock.Lock()
	var failure codedText
	switch {
	case lobby.AdminID != player.ID:
		failure = codedText{code: CodeOnlyAdmin, text: notAdminMessage}
	case lobby.match != nil:
		failure = codedText{code: CodeWaitGameOver, text: "Wait until the current game is over"}
	case msg.Config.Bombs < barkboom.MinBombs || msg.Config.Bombs > barkboom.MaxBombs:
		failure = codedText{code: CodeBombsRange, text: "Boom Pups must be between 1 and 4"}
	case msg.Config.InsertMode != barkboom.InsertChoose && msg.Config.InsertMode != barkboom.InsertShuffle:
		failure = codedText{code: CodeInvalidInsertMode, text: "Invalid defuse rule"}
	}
	if failure.code != "" {
		lobby.Lock.Unlock()
		sendCodedError(player, failure)
		return
	}
	next := msg.Config.Normalize()
	prev := lobby.BarkConfig.Normalize()
	if prev == next {
		lobby.Lock.Unlock()
		return
	}
	lobby.BarkConfig = next
	lobby.GameStart = nil
	lobby.updateCountdown()
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
}
