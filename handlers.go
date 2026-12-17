package main

import (
	"errors"
	"log"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
)

func joinLobbyHandler(msg JoinLobbyRequest) {
	player, ok := getActivePlayer(msg.PlayerID)
	if !ok {
		log.Println("joinLobbyHandler: Player not found")
		return
	}

	const wrongPassword = "Incorrect password"
	fail := func(message string) {
		sendResponse(player, LobbyJoinFailedResponse{
			BaseResponse:  newBaseResponse(ResponseJoinLobbyFailed),
			Message:       message,
			WrongPassword: message == wrongPassword,
		})
	}

	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		removeInvite(player.ID, msg.LobbyID)
		fail("Lobby no longer exists")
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
	failure := ""
	switch {
	case lobby.hasPlayer(player.ID):
		lobby.Lock.Unlock()
		return
	case lobby.Closed:
		failure = "Lobby no longer exists"
	case !passwordOK, !invited && lobby.PasswordHash != passwordHash: // gerade geändert
		failure = wrongPassword
	case lobby.isFull():
		failure = "Lobby is full"
	}
	if failure != "" {
		lobby.Lock.Unlock()
		fail(failure)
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

func leaveLobbyHandler(msg LeaveLobbyRequest) {
	player, ok := getActivePlayer(msg.PlayerID)
	if !ok {
		log.Println("leaveLobbyHandler: Player not found")
		return
	}

	if lobby, ok := getLobby(msg.LobbyID); ok {
		lobby.removePlayer(player.ID)
	}

	sendLobbyList(player)
	sendResponse(player, LobbyLeftResponse{
		BaseResponse: newBaseResponse(ResponseLobbyLeft),
	})
}

func createLobbyHandler(msg CreateLobbyRequest) {
	player, ok := getActivePlayer(msg.PlayerID)
	if !ok {
		log.Println("createLobbyHandler: Player not found")
		return
	}

	name := strings.TrimSpace(msg.LobbyName)
	if failure := checkLobbySettings(name, msg.MaxPlayers, msg.IsPrivate, msg.Password); failure != "" {
		sendErrorToPlayer(player, failure)
		return
	}
	passwordHash := ""
	if msg.IsPrivate {
		hash, err := hashPassword(msg.Password)
		if err != nil {
			sendErrorToPlayer(player, "Password is too long")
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

func startGameHandler(msg StartGame) {
	setReady(msg.PlayerID, msg.LobbyID, true)
}

func cancelGameHandler(msg CancelGame) {
	setReady(msg.PlayerID, msg.LobbyID, false)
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
		lobby.setReady(playerID, ready)
		lobby.updateBotVotes()
	}
	lobby.Lock.Unlock()

	broadcastLobbyUpdate(lobby)
}

func sendFriendRequestHandler(msg AddFriendRequest) {
	player, playerOK := getActivePlayer(msg.PlayerID)
	if !playerOK {
		log.Println("sendFriendRequestHandler: Player not found")
		return
	}

	friendID, friendOK := getPlayerIdByName(msg.FriendName)
	if !friendOK {
		sendFriendRequestResult(player, false, "Player not found")
		return
	}

	if msg.PlayerID == friendID {
		sendFriendRequestResult(player, false, "You cannot add yourself")
		return
	}

	if areFriends(msg.PlayerID, friendID) {
		sendFriendRequestResult(player, false, "You are already friends")
		return
	}

	// Hat die andere Person schon angefragt, gilt die Gegenanfrage als Annahme
	if friendRequestExists(friendID, msg.PlayerID) {
		acceptFriendRequestHandler(AcceptFriendRequestRequest{
			FriendID:      friendID,
			PlayerID:      msg.PlayerID,
			AcceptRequest: true,
		})
		return
	}

	err := createFriendRequest(msg.PlayerID, friendID)
	if err != nil {
		if errors.Is(err, ErrFriendRequestExists) {
			sendFriendRequestResult(player, false, "Friend request already sent")
			return
		}

		log.Printf("sendFriendRequestHandler: %v", err)
		sendFriendRequestResult(player, false, "Error creating friend request")
		return
	}

	sendFriendRequestResult(player, true, "Friend request sent")

	activePlayersLock.RLock()
	friend, ok := activePlayers[friendID]
	activePlayersLock.RUnlock()
	if !ok {
		log.Println("sendFriendRequestHandler: Friend not online")
		return
	}

	sendResponse(friend, FriendRequestReceivedResponse{
		BaseResponse: newBaseResponse(ResponseFriendRequestReceived),
		Player:       player.toDTO(),
	})
}

func sendFriendRequestResult(player *Player, success bool, message string) {
	sendResponse(player, FriendRequestSentResponse{
		BaseResponse: newBaseResponse(ResponseFriendRequestSent),
		Success:      success,
		Message:      message,
	})
}

func acceptFriendRequestHandler(msg AcceptFriendRequestRequest) {
	friendID := msg.FriendID
	playerID := msg.PlayerID
	acceptRequest := msg.AcceptRequest
	err := handleFriendRequest(friendID, playerID, acceptRequest)

	if err != nil {
		activePlayersLock.RLock()
		player, ok := activePlayers[playerID]
		activePlayersLock.RUnlock()

		if ok {
			sendErrorToPlayer(player, "Error handling friend request")
		}

		log.Printf("acceptFriendRequestHandler: %v", err)
		return
	}

	activePlayersLock.RLock()
	player, playerOk := activePlayers[msg.PlayerID]
	friend, friendOk := activePlayers[friendID]
	activePlayersLock.RUnlock()
	if !playerOk {
		log.Println("acceptFriendRequestHandler: Player not found")
		return
	}
	pendingFriendRequestsPlayer := getPendingFriendRequests(playerID)
	pendingFriendRequestsResponsePlayer := PendingFriendRequestsResponse{
		BaseResponse:          newBaseResponse(ResponsePendingFriendRequests),
		PendingFriendRequests: pendingFriendRequestsPlayer,
	}
	sendResponse(player, pendingFriendRequestsResponsePlayer)
	if acceptRequest {
		friendsListResponse := FriendsListResponse{
			BaseResponse: newBaseResponse(ResponseFriendsList),
			FriendsList:  getFriendsWithOnlineStatus(playerID),
		}
		sendResponse(player, friendsListResponse)
	}

	if !friendOk {
		log.Println("acceptFriendRequestHandler: Friend not online")
		return
	}
	pendingFriendRequestsFriend := getPendingFriendRequests(friendID)
	pendingFriendRequestsResponseFriend := PendingFriendRequestsResponse{
		BaseResponse:          newBaseResponse(ResponsePendingFriendRequests),
		PendingFriendRequests: pendingFriendRequestsFriend,
	}
	sendResponse(friend, pendingFriendRequestsResponseFriend)

	if acceptRequest && friendOk {
		friendRequestAcceptedResponse := FriendRequestAcceptedResponse{
			BaseResponse: newBaseResponse(ResponseFriendRequestAccepted),
			Friend:       FriendDTO{PlayerDTO: player.toDTO(), IsOnline: true},
		}
		sendResponse(friend, friendRequestAcceptedResponse)
	}
}

func pingAllFriendsOnlineStatusHandler(playerID string, isOnline bool) {
	player, err := getPlayerByID(playerID)
	if err != nil {
		log.Printf("pingAllFriendsHandler: Error getting player by ID: %v", err)
		return
	}
	friendsList := getFriendsWithOnlineStatus(playerID)
	friendCameOnline := FriendOnlineStatusResponse{
		BaseResponse: newBaseResponse(ResponseFriendOnlineStatus),
		Friend:       FriendDTO{PlayerDTO: PlayerDTO{ID: player.ID, Name: player.Username, Avatar: player.Avatar}, IsOnline: isOnline},
	}

	for _, friend := range friendsList {
		activePlayersLock.RLock()
		friend, ok := activePlayers[friend.ID]
		activePlayersLock.RUnlock()
		if ok {
			sendResponse(friend, friendCameOnline)
		}
	}
}

func getFriendsWithOnlineStatus(playerID string) []FriendDTO {
	friendsList := getFriendsList(playerID)
	friendsListWithOnlineStatus := make([]FriendDTO, len(friendsList))
	for i, f := range friendsList {
		activePlayersLock.RLock()
		_, isOnline := activePlayers[f.ID]
		activePlayersLock.RUnlock()
		friendsListWithOnlineStatus[i] = FriendDTO{PlayerDTO: f, IsOnline: isOnline}
	}
	return friendsListWithOnlineStatus
}

func sendLobbyChatMessageHandler(msg SendLobbyChatMessageRequest) {
	lobbiesLock.RLock()
	lobby, ok := lobbies[msg.LobbyID]
	lobbiesLock.RUnlock()
	if !ok {
		log.Println("sendLobbyChatMessageHandler: Lobby not found")
		return
	}

	activePlayersLock.RLock()
	player, ok := activePlayers[msg.PlayerID]
	activePlayersLock.RUnlock()
	if !ok {
		log.Println("sendLobbyChatMessageHandler: Player not found")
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
		sendErrorToPlayer(player, "You are not in this lobby")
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

func typingHandler(msg TypingRequest) {
	lobby, ok := getOwnLobby(msg.PlayerID, msg.LobbyID)
	if !ok {
		return
	}

	player, ok := getActivePlayer(msg.PlayerID)
	if !ok {
		return
	}

	if !msg.IsTyping {
		stopTyping(msg.PlayerID, lobby)
		return
	}

	broadcastTyping(lobby, msg.PlayerID, player.Name, true, msg.InGame)

	typingTimersLock.Lock()
	if timer, exists := typingTimers[msg.PlayerID]; exists {
		timer.Stop()
	}
	typingTimers[msg.PlayerID] = time.AfterFunc(5*time.Second, func() { //Fallback falls Frontend nicht selbst ein Signal zum Stoppen schickt
		stopTyping(msg.PlayerID, lobby)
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

func addBotToLobbyHandler(msg AddBotToLobbyRequest) {
	lobby, ok := getOwnLobby(msg.PlayerID, msg.LobbyID)
	if !ok {
		log.Println("addBotToLobbyHandler: Lobby not found or player not in it")
		return
	}

	addBot(lobby, msg.PlayerID, pickArchetype(lobby).vary())
}

func addBot(lobby *Lobby, playerID string, personality BotPersonality) {
	lobby.Lock.Lock()
	if failure := lobby.botChangeFailure(playerID); failure != "" {
		lobby.Lock.Unlock()
		sendErrorToID(playerID, failure)
		return
	}
	if lobby.Closed || lobby.isFull() {
		lobby.Lock.Unlock()
		broadcastBotCreationFailed(lobby, "Lobby is full")
		return
	}
	bot := newBot(generateBotName(lobby.memberNames()), personality)
	bot.Avatar = freeBotAvatar(lobby.Bots)
	lobby.Bots = append(lobby.Bots, bot)
	lobby.updateBotVotes()
	lobby.Lock.Unlock()

	broadcastBotJoined(lobby, bot)
	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
	publishLobby(lobby)

	log.Printf("Bot created: %s (%s)", bot.Name, personality.ArchetypeID)
}

func removeBotFromLobbyHandler(msg RemoveBotFromLobbyRequest) {
	lobby, ok := getOwnLobby(msg.PlayerID, msg.LobbyID)
	if !ok {
		log.Println("removeBotFromLobbyHandler: Lobby not found or player not in it")
		return
	}

	lobby.Lock.Lock()
	if failure := lobby.botChangeFailure(msg.PlayerID); failure != "" {
		lobby.Lock.Unlock()
		sendErrorToID(msg.PlayerID, failure)
		return
	}
	i := slices.IndexFunc(lobby.Bots, func(b *Bot) bool { return b.ID == msg.BotID })
	if i < 0 {
		lobby.Lock.Unlock()
		log.Println("removeBotFromLobbyHandler: Bot not found")
		return
	}
	bot := lobby.Bots[i]
	bot.stop()
	lobby.Bots = slices.Delete(lobby.Bots, i, i+1)
	lobby.setReady(bot.ID, false)
	lobby.Lock.Unlock()

	broadcastBotLeft(lobby, bot.ID, bot.Name)
	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
	publishLobby(lobby)
}

func declineInviteHandler(msg DeclineInviteRequest) {
	removeInvite(msg.PlayerID, msg.LobbyID)

	player, ok := getActivePlayer(msg.PlayerID)
	if !ok {
		return
	}

	sendResponse(player, InviteDeclinedResponse{
		BaseResponse: newBaseResponse(ResponseInviteDeclined),
		LobbyID:      msg.LobbyID,
	})
}

func inviteToLobbyHandler(msg InviteToLobbyRequest) {
	player, ok := getActivePlayer(msg.PlayerID)
	if !ok {
		log.Println("inviteToLobbyHandler: Player not found")
		return
	}

	result := func(success bool, message string) {
		sendResponse(player, InviteSentResponse{
			BaseResponse: newBaseResponse(ResponseInviteSent),
			Success:      success,
			Message:      message,
		})
	}

	// Einladungen umgehen das Lobby-Passwort, deshalb dürfen nur Mitglieder
	// einladen und nur ihre Freunde.
	lobby, inLobby := getOwnLobby(player.ID, msg.LobbyID)
	if !inLobby {
		result(false, "You are not in this lobby")
		return
	}
	if !areFriends(player.ID, msg.FriendID) {
		result(false, "You can only invite friends")
		return
	}
	friend, friendOnline := getActivePlayer(msg.FriendID)
	if !friendOnline {
		result(false, "Player is not online")
		return
	}

	lobby.Lock.RLock()
	lobbyName := lobby.Name
	isFull := lobby.isFull()
	alreadyInLobby := lobby.hasPlayer(friend.ID)
	lobby.Lock.RUnlock()
	if alreadyInLobby {
		result(false, "Player is already in this lobby")
		return
	}
	if isFull {
		result(false, "Lobby is full")
		return
	}
	if !addInvite(friend.ID, lobby.ID) {
		result(false, "Invite already sent")
		return
	}

	result(true, "Invite sent")
	sendResponse(friend, InviteReceivedResponse{
		BaseResponse: newBaseResponse(ResponseInviteReceived),
		LobbyID:      lobby.ID,
		LobbyName:    lobbyName,
		InviterID:    player.ID,
		InviterName:  player.Name,
	})
}

func createCustomBotHandler(msg CreateCustomBotRequest) {
	lobby, ok := getOwnLobby(msg.PlayerID, msg.LobbyID)
	if !ok {
		log.Println("createCustomBotHandler: Lobby not found or player not in it")
		return
	}

	if !slices.ContainsFunc(botArchetypes, func(a BotArchetype) bool { return a.ID == msg.ArchetypeID }) {
		broadcastBotCreationFailed(lobby, "Invalid archetype")
		return
	}

	addBot(lobby, msg.PlayerID, BotPersonality{
		ArchetypeID: msg.ArchetypeID,

		EnergyLevel: msg.EnergyLevel,
		TiltLevel:   msg.TiltLevel,
		ChaosLevel:  msg.ChaosLevel,
		HumorLevel:  msg.HumorLevel,

		UsesEmojis:      msg.UsesEmojis,
		UsesGamingSlang: msg.UsesGamingSlang,
		UsesMemes:       msg.UsesMemes,
		AsksQuestions:   msg.AsksQuestions,
	})
}

func removeFriendHandler(msg RemoveFriendRequest) {
	err := removeFriend(msg.PlayerID, msg.FriendID)
	player, playerOnline := getActivePlayer(msg.PlayerID)
	if err != nil {
		log.Printf("removeFriendHandler: %v", err)
		if playerOnline {
			sendErrorToPlayer(player, "Error removing friend")
		}
		return
	}
	if playerOnline {
		sendResponse(player, FriendRemovedResponse{
			BaseResponse: newBaseResponse(ResponseFriendRemoved),
			FriendID:     msg.FriendID,
		})
	}
	if friend, friendOnline := getActivePlayer(msg.FriendID); friendOnline {
		sendResponse(friend, FriendsListResponse{
			BaseResponse: newBaseResponse(ResponseFriendsList),
			FriendsList:  getFriendsWithOnlineStatus(msg.FriendID),
		})
	}
}
