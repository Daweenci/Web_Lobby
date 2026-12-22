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
	on(r, RequestSetBarkConfig, setBarkConfigHandler)
}

// Was nur der Admin einer Lobby darf: Einstellungen ändern, Spieler kicken und
// die Rolle weitergeben.

const notAdminMessage = "Only the lobby admin can do this"

// checkLobbySettings prüft die Angaben beim Erstellen und beim Ändern. Das Ergebnis
// ist ein leerer codedText bei Erfolg. needsPassword ist false, wenn eine private Lobby
// ihr bisheriges Passwort behält.
func checkLobbySettings(name string, maxPlayers int, needsPassword bool, password string) codedText {
	switch {
	case name == "":
		return lobbySettingErr(CodeLobbyNameRequired, "Lobby name required", nil)
	case utf8.RuneCountInString(name) > maxLobbyNameLength:
		return lobbySettingErr(CodeLobbyNameTooLong, fmt.Sprintf("Lobby name can have at most %d characters", maxLobbyNameLength), MsgParams{"max": maxLobbyNameLength})
	case maxPlayers < minLobbyPlayers || maxPlayers > maxLobbyPlayers:
		return lobbySettingErr(CodePlayerCountRange, fmt.Sprintf("Player count must be between %d and %d", minLobbyPlayers, maxLobbyPlayers), MsgParams{"min": minLobbyPlayers, "max": maxLobbyPlayers})
	case needsPassword && utf8.RuneCountInString(password) < minLobbyPasswordLength:
		return lobbySettingErr(CodePasswordMinLength, fmt.Sprintf("Password must have at least %d characters", minLobbyPasswordLength), MsgParams{"min": minLobbyPasswordLength})
	}
	return codedText{}
}

func updateLobbyHandler(player *Player, msg UpdateLobbyRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	name := strings.TrimSpace(msg.LobbyName)
	newPassword := msg.IsPrivate && msg.Password != ""
	if failure := checkLobbySettings(name, msg.MaxPlayers, newPassword, msg.Password); failure.code != "" {
		sendCodedError(player, failure)
		return
	}
	passwordHash := ""
	if newPassword {
		hash, err := hashPassword(msg.Password) // vor dem Lock, weil absichtlich langsam
		if err != nil {
			sendCodeError(player, CodePasswordTooLong, "Password is too long", nil)
			return
		}
		passwordHash = hash
	}

	lobby.Lock.Lock()
	var failure codedText
	switch {
	case lobby.AdminID != player.ID:
		failure = codedText{code: CodeOnlyAdmin, text: notAdminMessage}
	case lobby.match != nil:
		failure = codedText{code: CodeNotWhilePlaying, text: frozenMessage}
	case msg.MaxPlayers < len(lobby.Players)+len(lobby.Bots):
		failure = codedText{code: CodeTooManyPlayers, text: "There are more players in the lobby than that"}
	case msg.IsPrivate && !newPassword && lobby.PasswordHash == "":
		failure = codedText{code: CodePrivateNeedsPass, text: "A private lobby needs a password"}
	}
	if failure.code != "" {
		lobby.Lock.Unlock()
		sendCodedError(player, failure)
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
		if frozen {
			sendCodeError(player, CodeNotWhilePlaying, frozenMessage, nil)
		} else {
			sendCodeError(player, CodeCannotKick, "This player can't be kicked", nil)
		}
		return
	}

	if target, ok := getActivePlayer(msg.TargetID); ok {
		sendLobbyList(target)
		sendResponse(target, LobbyLeftResponse{
			BaseResponse: newBaseResponse(ResponseLobbyLeft),
			Message:      player.Name + " kicked you from the lobby",
			Code:         CodeKickedByAdmin,
			Params:       MsgParams{"name": player.Name},
		})
	}
}

func transferAdminHandler(player *Player, msg LobbyMemberRequest) {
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
		failure = codedText{code: CodeNotWhilePlaying, text: frozenMessage}
	case !lobby.hasPlayer(msg.TargetID): // Bots stehen nicht in Players
		failure = codedText{code: CodePlayerNotInLobby, text: "This player is not in the lobby"}
	}
	if failure.code != "" {
		lobby.Lock.Unlock()
		sendCodedError(player, failure)
		return
	}
	lobby.setAdmin(msg.TargetID)
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
}

// botChangeFailure erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) botChangeFailure(playerID string) codedText {
	switch {
	case lobby.match != nil:
		return codedText{code: CodeNotWhilePlaying, text: frozenMessage}
	case lobby.BotsLocked && lobby.AdminID != playerID:
		return codedText{code: CodeOnlyAdminBots, text: "Only the lobby admin can manage bots"}
	}
	return codedText{}
}
