package main

import (
	"slices"
	"sync"
)

func broadcastLobbyUpdate(lobby *Lobby) {
	lobby.Lock.RLock()
	updatedLobby := lobby.toDTO()
	lobby.Lock.RUnlock()

	broadcastToLobbyPlayers(lobby, LobbyUpdatedResponse{
		BaseResponse: newBaseResponse(ResponseLobbyUpdated),
		Lobby:        updatedLobby,
	})
}

// lobbyListLock hält die Nachrichten zur Lobby-Liste in der richtigen Reihenfolge:
// Der Stand wird erst unter dem Lock gelesen, eine spätere Nachricht ist also nie
// älter als eine frühere. Nicht anfordern, während ein lobby.Lock gehalten wird.
var lobbyListLock sync.Mutex

// publishLobby schickt eine geänderte Lobby an alle im Hauptmenü. Wer in einer
// Lobby ist, sieht die Liste nicht und bekommt sie beim Verlassen neu.
func publishLobby(lobby *Lobby) {
	lobbyListLock.Lock()
	defer lobbyListLock.Unlock()

	lobby.Lock.RLock()
	closed := lobby.Closed
	dto := lobby.toDTO()
	lobby.Lock.RUnlock()

	if closed {
		broadcastToMenu(LobbyUnlistedResponse{
			BaseResponse: newBaseResponse(ResponseLobbyUnlisted),
			LobbyID:      lobby.ID,
		})
		return
	}
	broadcastToMenu(LobbyListedResponse{
		BaseResponse: newBaseResponse(ResponseLobbyListed),
		Lobby:        dto,
	})
}

func broadcastToMenu(response Response) {
	activePlayersLock.RLock()
	players := make([]*Player, 0, len(activePlayers))
	for _, p := range activePlayers {
		players = append(players, p)
	}
	activePlayersLock.RUnlock()

	lobbyOfPlayerLock.RLock()
	players = slices.DeleteFunc(players, func(p *Player) bool { return lobbyOfPlayer[p.ID] != nil })
	lobbyOfPlayerLock.RUnlock()

	sendToAll(players, response)
}

// sendLobbyList schickt die ganze Liste an einen Spieler, der ins Hauptmenü kommt.
func sendLobbyList(player *Player) {
	lobbyListLock.Lock()
	defer lobbyListLock.Unlock()
	sendResponse(player, LobbiesUpdateResponse{
		BaseResponse: newBaseResponse(ResponseLobbyList),
		Lobbies:      getLobbiesList(),
	})
}

func broadcastTyping(lobby *Lobby, playerID string, playerName string, isTyping bool, inGame bool) {
	lobby.Lock.RLock()
	playersCopy := make([]*Player, len(lobby.Players))
	copy(playersCopy, lobby.Players)
	lobby.Lock.RUnlock()

	response := PlayerTypingResponse{
		BaseResponse: newBaseResponse(ResponsePlayerTyping),
		PlayerID:     playerID,
		PlayerName:   playerName,
		IsTyping:     isTyping,
		InGame:       inGame,
	}

	for _, player := range playersCopy {
		// Don't send to the player who is typing
		if player.ID == playerID {
			continue
		}
		sendResponse(player, response)
	}
}

func broadcastBotJoined(lobby *Lobby, bot *Bot) {
	broadcastToLobbyPlayers(lobby, BotJoinedResponse{
		BaseResponse: newBaseResponse(ResponseBotJoined),
		Bot:          bot.toDTO(),
	})
}

func broadcastBotLeft(lobby *Lobby, botID string, botName string) {
	broadcastToLobbyPlayers(lobby, BotLeftResponse{
		BaseResponse: newBaseResponse(ResponseBotLeft),
		BotID:        botID,
		BotName:      botName,
	})
}

func broadcastLobbyChatMessage(lobby *Lobby, msg LobbyChatMessage) {
	broadcastToLobbyPlayers(lobby, LobbyChatMessageResponse{
		BaseResponse: newBaseResponse(ResponseLobbyChatMessage),
		LobbyID:      lobby.ID,
		SenderName:   msg.SenderName,
		SenderID:     msg.SenderID,
		Content:      msg.Content,
		IsBot:        msg.IsBot,
	})
}

func broadcastToLobbyPlayers(lobby *Lobby, response Response) {
	lobby.Lock.RLock()
	players := make([]*Player, len(lobby.Players))
	copy(players, lobby.Players)
	lobby.Lock.RUnlock()

	sendToAll(players, response)
}

func broadcastBotCreationFailed(lobby *Lobby, code MsgCode, message string) {
	broadcastToLobbyPlayers(lobby, BotCreationFailedResponse{
		BaseResponse: newBaseResponse(ResponseBotCreationFailed),
		Message:      message,
		Code:         code,
	})
}
