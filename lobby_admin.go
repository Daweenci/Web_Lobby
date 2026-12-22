package main

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

// Was nur der Admin einer Lobby darf
func lobbyAdminRoutes(r router) {
	on(r, RequestUpdateLobby, updateLobbyHandler)
	on(r, RequestKickPlayer, kickPlayerHandler)
	on(r, RequestTransferAdmin, transferAdminHandler)
	on(r, RequestSelectGame, selectGameHandler)
	on(r, RequestSetSensesConfig, setSensesConfigHandler)
}

// Was nur der Admin einer Lobby darf: Einstellungen ändern, Spieler kicken und
// die Rolle weitergeben.

const notAdminMessage = "Only the lobby admin can do this"

// checkLobbySettings prüft die Angaben beim Erstellen und beim Ändern. Das Ergebnis
// ist eine Fehlermeldung oder leer. needsPassword ist false, wenn eine private Lobby
// ihr bisheriges Passwort behält.
func checkLobbySettings(name string, maxPlayers int, needsPassword bool, password string) string {
	switch {
	case name == "":
		return "Lobby name required"
	case utf8.RuneCountInString(name) > maxLobbyNameLength:
		return fmt.Sprintf("Lobby name can have at most %d characters", maxLobbyNameLength)
	case maxPlayers < minLobbyPlayers || maxPlayers > maxLobbyPlayers:
		return fmt.Sprintf("Player count must be between %d and %d", minLobbyPlayers, maxLobbyPlayers)
	case needsPassword && utf8.RuneCountInString(password) < minLobbyPasswordLength:
		return fmt.Sprintf("Password must have at least %d characters", minLobbyPasswordLength)
	}
	return ""
}

func updateLobbyHandler(player *Player, msg UpdateLobbyRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	name := strings.TrimSpace(msg.LobbyName)
	newPassword := msg.IsPrivate && msg.Password != ""
	if failure := checkLobbySettings(name, msg.MaxPlayers, newPassword, msg.Password); failure != "" {
		sendErrorToPlayer(player, failure)
		return
	}
	passwordHash := ""
	if newPassword {
		hash, err := hashPassword(msg.Password) // vor dem Lock, weil absichtlich langsam
		if err != nil {
			sendErrorToPlayer(player, "Password is too long")
			return
		}
		passwordHash = hash
	}

	lobby.Lock.Lock()
	failure := ""
	switch {
	case lobby.AdminID != player.ID:
		failure = notAdminMessage
	case lobby.match != nil:
		failure = frozenMessage
	case msg.MaxPlayers < len(lobby.Players)+len(lobby.Bots):
		failure = "There are more players in the lobby than that"
	case msg.IsPrivate && !newPassword && lobby.PasswordHash == "":
		failure = "A private lobby needs a password"
	}
	if failure != "" {
		lobby.Lock.Unlock()
		sendErrorToPlayer(player, failure)
		return
	}
	lobby.Name = name
	lobby.MaxPlayers = msg.MaxPlayers
	lobby.IsPrivate = msg.IsPrivate
	lobby.BotsLocked = msg.BotsLocked
	if newPassword || !msg.IsPrivate {
		lobby.PasswordHash = passwordHash
	}
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
	publishLobby(lobby)
}

func kickPlayerHandler(player *Player, msg LobbyMemberRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok || msg.TargetID == player.ID {
		return
	}
	// Die Bedingung läuft unter dem Lock der Lobby
	frozen := false
	kicked := lobby.removeMember(func(p *Player) bool {
		frozen = lobby.match != nil
		return lobby.AdminID == player.ID && p.ID == msg.TargetID && !frozen
	})
	if !kicked {
		message := "This player can't be kicked"
		if frozen {
			message = frozenMessage
		}
		sendErrorToPlayer(player, message)
		return
	}

	if target, ok := getActivePlayer(msg.TargetID); ok {
		sendLobbyList(target)
		sendResponse(target, LobbyLeftResponse{
			BaseResponse: newBaseResponse(ResponseLobbyLeft),
			Message:      player.Name + " kicked you from the lobby",
		})
	}
}

func transferAdminHandler(player *Player, msg LobbyMemberRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}

	lobby.Lock.Lock()
	failure := ""
	switch {
	case lobby.AdminID != player.ID:
		failure = notAdminMessage
	case lobby.match != nil:
		failure = frozenMessage
	case !lobby.hasPlayer(msg.TargetID): // Bots stehen nicht in Players
		failure = "This player is not in the lobby"
	}
	if failure != "" {
		lobby.Lock.Unlock()
		sendErrorToPlayer(player, failure)
		return
	}
	lobby.setAdmin(msg.TargetID)
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
}

// botChangeFailure erwartet, dass der Aufrufer lobby.Lock hält. Das Ergebnis ist
// eine Fehlermeldung oder leer.
func (lobby *Lobby) botChangeFailure(playerID string) string {
	switch {
	case lobby.match != nil:
		return frozenMessage
	case lobby.BotsLocked && lobby.AdminID != playerID:
		return "Only the lobby admin can manage bots"
	}
	return ""
}

func sendErrorToID(playerID, message string) {
	if player, ok := getActivePlayer(playerID); ok {
		sendErrorToPlayer(player, message)
	}
}
