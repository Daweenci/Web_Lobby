package main

import (
	"log"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/senses"
	"github.com/google/uuid"
)

// Lobby: beitreten, verlassen, anlegen, bereit sein, Chat und Einladungen
func lobbyRoutes(r router) {
	on(r, RequestJoinLobby, joinLobbyHandler)
	on(r, RequestLeaveLobby, leaveLobbyHandler)
	on(r, RequestCreateLobby, createLobbyHandler)
	on(r, RequestStartGame, startGameHandler)
	on(r, RequestCancelGame, cancelGameHandler)
	on(r, RequestSendLobbyChatMessage, sendLobbyChatMessageHandler)
	on(r, RequestStartedTyping, typingHandler)
	on(r, RequestInviteToLobby, inviteToLobbyHandler)
	on(r, RequestDeclineInvite, declineInviteHandler)
}

func joinLobbyHandler(player *Player, msg JoinLobbyRequest) {
	const wrongPassword = "Incorrect password"
	fail := func(code MsgCode, message string) {
		sendResponse(player, LobbyJoinFailedResponse{
			BaseResponse:  newBaseResponse(ResponseJoinLobbyFailed),
			Message:       message,
			Code:          code,
			WrongPassword: code == CodeIncorrectPassword,
		})
	}

	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		removeInvite(player.ID, msg.LobbyID)
		fail(CodeLobbyNoLongerExist, "Lobby no longer exists")
		return
	}
	invited := hasInvite(player.ID, lobby.ID)

	// Vor dem Lock, weil der Vergleich absichtlich langsam ist
	lobby.Lock.RLock()
	passwordHash := lobby.PasswordHash
	lobby.Lock.RUnlock()
	passwordOK := passwordHash == "" || invited || verifyPassword(passwordHash, msg.Password)

	stopWatching(player)

	// Erst alles prüfen und beitreten, danach die alte Lobby verlassen.
	// Ein fehlgeschlagener Beitritt ändert so nichts an der aktuellen Lobby.
	lobby.Lock.Lock()
	var failure codedText
	switch {
	case lobby.hasPlayer(player.ID):
		lobby.Lock.Unlock()
		return
	case lobby.Closed:
		failure = codedText{code: CodeLobbyNoLongerExist, text: "Lobby no longer exists"}
	case !passwordOK, !invited && lobby.PasswordHash != passwordHash: // gerade geändert
		failure = codedText{code: CodeIncorrectPassword, text: wrongPassword}
	case lobby.isFull():
		failure = codedText{code: CodeLobbyFull, text: "Lobby is full"}
	}
	if failure.code != "" {
		lobby.Lock.Unlock()
		fail(failure.code, failure.text)
		return
	}
	lobby.Players = append(lobby.Players, player)
	lobby.updateBotVotes()
	previous := setLobbyOfPlayer(player.ID, lobby)
	lobbyResponse := lobby.toDTO()
	chatHistory := lobby.shownChat()
	lobby.Lock.Unlock()

	removeInvite(player.ID, lobby.ID)
	if previous != nil {
		previous.removePlayer(player.ID)
	}

	sendResponse(player, SuccessfulJoinLobbyResponse{
		BaseResponse: newBaseResponse(ResponseJoinLobbySuccessful),
		Lobby:        lobbyResponse,
		ChatHistory:  chatHistory,
	})
	// Wer mitten im Spiel dazukommt, schaut zu, auch wer vorher schon mitgespielt hat
	lobby.Lock.Lock()
	if lobby.hasPlayer(player.ID) {
		lobby.joinedDuringMatch(player)
	}
	lobby.Lock.Unlock()
	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
	publishLobby(lobby)
}

func leaveLobbyHandler(player *Player, msg LeaveLobbyRequest) {
	if lobby, ok := getLobby(msg.LobbyID); ok {
		lobby.removePlayer(player.ID)
	}

	sendLobbyList(player)
	sendResponse(player, LobbyLeftResponse{
		BaseResponse: newBaseResponse(ResponseLobbyLeft),
	})
}

func createLobbyHandler(player *Player, msg CreateLobbyRequest) {
	name := strings.TrimSpace(msg.LobbyName)
	if failure := checkLobbySettings(name, msg.MaxPlayers, msg.IsPrivate, msg.Password); failure.code != "" {
		sendCodedError(player, failure)
		return
	}
	passwordHash := ""
	if msg.IsPrivate {
		hash, err := hashPassword(msg.Password)
		if err != nil {
			sendCodeError(player, CodePasswordTooLong, "Password is too long", nil)
			return
		}
		passwordHash = hash
	}

	newLobby := &Lobby{
		ID:           uuid.New().String(),
		Name:         name,
		MaxPlayers:   msg.MaxPlayers,
		IsPrivate:    msg.IsPrivate,
		PasswordHash: passwordHash,
		Players:      []*Player{player},
		AdminID:      player.ID,
		Game:         games[0].ID,
		SensesConfig: senses.DefaultConfig(),
		BarkConfig:   barkboom.DefaultConfig(),
		BotsLocked:   true,
	}
	newLobbyResponse := newLobby.toDTO()

	lobbiesLock.Lock()
	lobbies[newLobby.ID] = newLobby
	lobbiesLock.Unlock()

	if previous := setLobbyOfPlayer(player.ID, newLobby); previous != nil {
		previous.removePlayer(player.ID)
	}

	sendResponse(player, CreateLobbyResponse{
		BaseResponse: newBaseResponse(ResponseLobbyCreated),
		Lobby:        newLobbyResponse,
	})
	saveLobby(newLobby)
	publishLobby(newLobby)
}

func startGameHandler(player *Player, msg ReadyRequest) {
	setReady(player.ID, msg.LobbyID, true)
}

func cancelGameHandler(player *Player, msg ReadyRequest) {
	setReady(player.ID, msg.LobbyID, false)
}

func setReady(playerID, lobbyID string, ready bool) {
	lobby, ok := getLobby(lobbyID)
	if !ok {
		log.Println("setReady: Lobby not found")
		return
	}

	lobby.Lock.Lock()
	if !lobby.hasPlayer(playerID) {
		lobby.Lock.Unlock()
		log.Println("setReady: Player is not in this lobby")
		return
	}
	if lobby.match == nil {
		if ready && !lobby.hasRequiredBotKey() {
			lobby.Lock.Unlock()
			sendCodeErrorToID(playerID, CodeAdminNeedsBotKey, "The lobby admin needs a Gemini API key in Settings to start this game with bots.", nil)
			return
		}
		lobby.setReady(playerID, ready)
		lobby.updateBotVotes()
	}
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
}

func sendLobbyChatMessageHandler(player *Player, msg SendLobbyChatMessageRequest) {
	lobbiesLock.RLock()
	lobby, ok := lobbies[msg.LobbyID]
	lobbiesLock.RUnlock()
	if !ok {
		log.Println("sendLobbyChatMessageHandler: Lobby not found")
		return
	}

	chatMsg := LobbyChatMessage{
		SenderID:   player.ID,
		SenderName: player.Name,
		IsBot:      false,
		Content:    msg.Content,
		InGame:     msg.InGame,
	}
	lobby.Lock.Lock()
	if !lobby.hasPlayer(player.ID) {
		lobby.Lock.Unlock()
		sendCodeError(player, CodeNotInThisLobby, "You are not in this lobby", nil)
		return
	}
	// In den Spiel-Chat schreibt nur, wer das Spiel gerade sieht. Das Spiel kann
	// auch gerade zu Ende gegangen sein
	if msg.InGame && (lobby.match == nil || lobby.match.away[player.ID]) {
		lobby.Lock.Unlock()
		return
	}
	lobby.addChatMessage(chatMsg)
	// Während eines Spiels antworten die Bots nur im Spiel-Chat
	botsAnswer := len(lobby.Bots) > 0 && msg.InGame == (lobby.match != nil)
	lobby.Lock.Unlock()

	if msg.InGame {
		broadcastGameChat(lobby, chatMsg)
	} else {
		broadcastLobbyChatMessage(lobby, chatMsg)
	}

	stopTyping(player.ID, lobby)

	if !botsAnswer {
		return
	}
	// Wer selbst "Save API quota" aktiviert hat, bekommt keine Bot-Antworten auf eigene Chat-Nachrichten
	if getKeySaver(player.ID) {
		return
	}
	if _, apiKey := botKeyFor(lobby, player.ID); apiKey == "" {
		sendResponse(player, BotKeyMissingResponse{BaseResponse: newBaseResponse(ResponseBotKeyMissing)})
		return
	}
	callBots(lobby)
}

var (
	typingTimers     = make(map[string]*time.Timer) // playerID -> timer
	typingTimersLock sync.Mutex
)

func typingHandler(player *Player, msg TypingRequest) {
	lobby, ok := getOwnLobby(player.ID, msg.LobbyID)
	if !ok {
		return
	}

	if !msg.IsTyping {
		stopTyping(player.ID, lobby)
		return
	}

	broadcastTyping(lobby, player.ID, player.Name, true, msg.InGame)

	typingTimersLock.Lock()
	if timer, exists := typingTimers[player.ID]; exists {
		timer.Stop()
	}
	// Falls der Client das Ende nicht selbst meldet
	typingTimers[player.ID] = time.AfterFunc(5*time.Second, func() {
		stopTyping(player.ID, lobby)
	})
	typingTimersLock.Unlock()
}

func isAnyoneTyping(lobby *Lobby) bool {
	lobby.Lock.RLock()
	defer lobby.Lock.RUnlock()
	typingTimersLock.Lock()
	defer typingTimersLock.Unlock()
	return slices.ContainsFunc(lobby.Players, func(p *Player) bool { return typingTimers[p.ID] != nil })
}

func stopTyping(playerID string, lobby *Lobby) {
	typingTimersLock.Lock()
	if timer, exists := typingTimers[playerID]; exists {
		timer.Stop()
		delete(typingTimers, playerID)
	}
	typingTimersLock.Unlock()

	// Auch senden, wenn der Spieler schon weg ist, sonst bleibt die Anzeige stehen
	broadcastTyping(lobby, playerID, "", false, false)
}

func declineInviteHandler(player *Player, msg DeclineInviteRequest) {
	removeInvite(player.ID, msg.LobbyID)

	sendResponse(player, InviteDeclinedResponse{
		BaseResponse: newBaseResponse(ResponseInviteDeclined),
		LobbyID:      msg.LobbyID,
	})
}

func inviteToLobbyHandler(player *Player, msg InviteToLobbyRequest) {
	result := func(success bool, code MsgCode, message string) {
		sendResponse(player, InviteSentResponse{
			BaseResponse: newBaseResponse(ResponseInviteSent),
			Success:      success,
			Message:      message,
			Code:         code,
		})
	}

	// Einladungen umgehen das Lobby-Passwort, deshalb dürfen nur Mitglieder
	// einladen und nur ihre Freunde.
	lobby, inLobby := getOwnLobby(player.ID, msg.LobbyID)
	if !inLobby {
		result(false, CodeNotInThisLobby, "You are not in this lobby")
		return
	}
	if !areFriends(player.ID, msg.FriendID) {
		result(false, CodeOnlyInviteFriends, "You can only invite friends")
		return
	}
	friend, friendOnline := getActivePlayer(msg.FriendID)
	if !friendOnline {
		result(false, CodePlayerNotOnline, "Player is not online")
		return
	}

	lobby.Lock.RLock()
	lobbyName := lobby.Name
	isFull := lobby.isFull()
	alreadyInLobby := lobby.hasPlayer(friend.ID)
	lobby.Lock.RUnlock()
	if alreadyInLobby {
		result(false, CodePlayerAlreadyHere, "Player is already in this lobby")
		return
	}
	if isFull {
		result(false, CodeLobbyFull, "Lobby is full")
		return
	}
	if !addInvite(friend.ID, lobby.ID) {
		result(false, CodeInviteAlreadySent, "Invite already sent")
		return
	}

	result(true, CodeInviteSent, "Invite sent")
	sendResponse(friend, InviteReceivedResponse{
		BaseResponse: newBaseResponse(ResponseInviteReceived),
		LobbyID:      lobby.ID,
		LobbyName:    lobbyName,
		InviterID:    player.ID,
		InviterName:  player.Name,
	})
}
