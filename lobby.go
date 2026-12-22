package main

import (
	"slices"
	"sync"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// So lange bleibt der Platz in der Lobby nach einem Verbindungsabbruch frei
var reconnectGrace = time.Minute

// Die Bots kennen den ganzen Chat, die Spieler bekommen beim Beitreten nur das Ende.
// maxChatHistory ist eine Variable, damit die Tests nicht so viel schreiben müssen
var maxChatHistory = 5000

const maxShownChat = 100

const (
	minLobbyPlayers        = 2
	maxLobbyPlayers        = game.MaxSeats
	minLobbyPasswordLength = 4
	maxLobbyNameLength     = 40
)

func getLobby(lobbyID string) (*Lobby, bool) {
	lobbiesLock.RLock()
	defer lobbiesLock.RUnlock()
	lobby, ok := lobbies[lobbyID]
	return lobby, ok
}

// lobbyOfPlayer merkt sich zu jedem Spieler seine Lobby. Geändert wird der Eintrag
// nur zusammen mit lobby.Players, also unter dem Lock der Lobby.
var (
	lobbyOfPlayer     = make(map[string]*Lobby)
	lobbyOfPlayerLock sync.RWMutex
)

func getLobbyOfPlayer(playerID string) *Lobby {
	lobbyOfPlayerLock.RLock()
	defer lobbyOfPlayerLock.RUnlock()
	return lobbyOfPlayer[playerID]
}

// setLobbyOfPlayer liefert die vorige Lobby, die der Spieler noch verlassen muss.
func setLobbyOfPlayer(playerID string, lobby *Lobby) (previous *Lobby) {
	lobbyOfPlayerLock.Lock()
	defer lobbyOfPlayerLock.Unlock()
	previous = lobbyOfPlayer[playerID]
	lobbyOfPlayer[playerID] = lobby
	return previous
}

// clearLobbyOfPlayer ändert nichts, wenn der Spieler schon in einer anderen Lobby ist.
func clearLobbyOfPlayer(playerID string, lobby *Lobby) {
	lobbyOfPlayerLock.Lock()
	defer lobbyOfPlayerLock.Unlock()
	if lobbyOfPlayer[playerID] == lobby {
		delete(lobbyOfPlayer, playerID)
	}
}

func (lobby *Lobby) memberNames() []string {
	var names []string
	for _, p := range lobby.Players {
		names = append(names, p.Name)
	}
	for _, b := range lobby.Bots {
		names = append(names, b.Name)
	}
	return names
}

// addChatMessage erwartet, dass der Aufrufer lobby.Lock hält. Nur die letzten
// Nachrichten bleiben, sonst wächst eine lange offene Lobby unbegrenzt.
// Der Spiel-Chat lebt nur so lange wie das Spiel und wird nicht gespeichert.
func (lobby *Lobby) addChatMessage(msg LobbyChatMessage) {
	if msg.InGame {
		if lobby.match == nil {
			return
		}
		lobby.match.chat = append(lobby.match.chat, msg)
		if extra := len(lobby.match.chat) - maxShownChat; extra > 0 {
			lobby.match.chat = slices.Delete(lobby.match.chat, 0, extra)
		}
	} else {
		lobby.ChatHistory = trimChat(append(lobby.ChatHistory, msg))
		lobby.unsavedChat = trimChat(append(lobby.unsavedChat, msg))
		saveLobby(lobby)
	}
	// Die Bots zählen nur den Chat, in dem sie gerade schreiben (game_chat.go)
	if msg.InGame == (lobby.match != nil) {
		lobby.chatSeq++
	}
}

func trimChat(chat []LobbyChatMessage) []LobbyChatMessage {
	if extra := len(chat) - maxChatHistory; extra > 0 {
		return slices.Delete(chat, 0, extra)
	}
	return chat
}

// shownChat erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) shownChat() []LobbyChatMessage {
	return append([]LobbyChatMessage{}, lobby.ChatHistory[max(0, len(lobby.ChatHistory)-maxShownChat):]...)
}

func getActivePlayer(playerID string) (*Player, bool) {
	activePlayersLock.RLock()
	defer activePlayersLock.RUnlock()
	player, ok := activePlayers[playerID]
	return player, ok
}

// getOwnLobby liefert die Lobby nur, wenn der Spieler auch Mitglied ist.
func getOwnLobby(playerID, lobbyID string) (*Lobby, bool) {
	lobby, ok := getLobby(lobbyID)
	if !ok {
		return nil, false
	}
	lobby.Lock.RLock()
	defer lobby.Lock.RUnlock()
	return lobby, lobby.hasPlayer(playerID)
}

// hasPlayer erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) hasPlayer(playerID string) bool {
	return slices.ContainsFunc(lobby.Players, func(p *Player) bool { return p.ID == playerID })
}

// isFull erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) isFull() bool {
	return len(lobby.Players)+len(lobby.Bots) >= lobby.MaxPlayers
}

// toDTO erwartet, dass der Aufrufer lobby.Lock hält. Alle Listen sind Kopien und nie nil.
func (lobby *Lobby) toDTO() LobbyDTO {
	var startsIn int64
	if lobby.startTimer != nil {
		startsIn = max(1, time.Until(lobby.startAt).Milliseconds())
	}
	dto := LobbyDTO{
		ID:         lobby.ID,
		Name:       lobby.Name,
		MaxPlayers: lobby.MaxPlayers,
		IsPrivate:  lobby.IsPrivate,
		Players:    toLobbyPlayers(lobby.Players),
		Bots:       toBotResponses(lobby.Bots),
		GameStart:  append([]PlayerStarted{}, lobby.GameStart...),

		Game:          lobby.Game,
		SensesConfig:  lobby.SensesConfig.Normalize(),
		BarkConfig:    lobby.BarkConfig.Normalize(),
		AdminID:       lobby.AdminID,
		ShareAdminKey: lobby.ShareAdminKey,
		BotKeyReady:   lobby.hasRequiredBotKey(),
		BotsLocked:    lobby.BotsLocked,
		Playing:       lobby.match != nil,
		StartsIn:      startsIn,
	}
	if m := lobby.match; m != nil {
		dto.MatchPlayers = slices.Clone(m.players)
		dto.Seated = lobby.seated()
	}
	return dto
}

// removePlayer entfernt den Spieler samt Bereit-Status. Eine leere Lobby wird
// gelöscht und ihre Bots werden gestoppt. removeMember liefert false, wenn
// niemand passt.
func (lobby *Lobby) removePlayer(playerID string) {
	lobby.removeMember(func(p *Player) bool { return p.ID == playerID })
}

func (lobby *Lobby) removeMember(match func(*Player) bool) bool {
	lobby.Lock.Lock()
	i := slices.IndexFunc(lobby.Players, match)
	if i < 0 {
		lobby.Lock.Unlock()
		return false
	}
	playerID := lobby.Players[i].ID
	if lobby.match != nil {
		lobby.leaveSeat(lobby.Players[i])
	}
	lobby.Players = slices.Delete(lobby.Players, i, i+1)
	lobby.setReady(playerID, false)
	lobby.setAutoplay(playerID, true)
	clearLobbyOfPlayer(playerID, lobby)
	empty := len(lobby.Players) == 0
	if empty {
		lobby.Closed = true
		lobby.endIfAbandoned() // die Zuschauer von außen erfahren es so
		for _, bot := range lobby.Bots {
			bot.stop()
		}
	} else if lobby.AdminID == playerID {
		lobby.setAdmin(lobby.Players[0].ID)
	}
	if !empty {
		lobby.updateBotVotes()
		if lobby.match != nil {
			lobby.endIfAbandoned()
			lobby.endIfNoBotKey()
			lobby.sendSpectators()
		}
	}
	lobby.Lock.Unlock()

	if empty {
		lobbiesLock.Lock()
		delete(lobbies, lobby.ID)
		lobbiesLock.Unlock()
	} else {
		broadcastLobbyUpdate(lobby)
	}
	saveLobby(lobby)
	publishLobby(lobby)
	return true
}

// setAdmin erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) setAdmin(playerID string) {
	if lobby.AdminID == playerID {
		return
	}
	lobby.AdminID = playerID
	lobby.ShareAdminKey = false // der neue Admin muss seinen Key selbst freigeben
}

// ownSeat liefert die Lobby, in der genau diese Verbindung Mitglied ist. Hat eine
// neue Verbindung den Platz übernommen, ist das Ergebnis nil.
func ownSeat(player *Player) *Lobby {
	lobby := getLobbyOfPlayer(player.ID)
	if lobby == nil {
		return nil
	}
	lobby.Lock.RLock()
	defer lobby.Lock.RUnlock()
	if !slices.Contains(lobby.Players, player) {
		return nil
	}
	return lobby
}

// markDisconnected zeigt den anderen, dass der Spieler gerade weg ist. Bereit ist
// er damit nicht mehr.
func markDisconnected(player *Player) {
	lobby := ownSeat(player)
	if lobby == nil {
		return
	}
	lobby.Lock.Lock()
	lobby.setReady(player.ID, false)
	lobby.setAutoplay(player.ID, true)
	if lobby.match != nil {
		lobby.lostConnection(player)
	}
	lobby.updateBotVotes()
	lobby.Lock.Unlock()
	broadcastLobbyUpdate(lobby)
}

// dropFromLobby entfernt einen Spieler, der nicht zurückgekommen ist.
func dropFromLobby(player *Player) {
	if lobby := ownSeat(player); lobby != nil {
		lobby.removeMember(func(p *Player) bool { return p == player })
	}
}

// welcomePlayer setzt die neue Verbindung auf den Platz der alten und verschickt
// die Begrüßung, entweder mit dem Stand der Lobby oder mit der Lobby-Liste. Das
// passiert jeweils unter dem Lock, damit dazwischen keine Änderung verloren geht.
func welcomePlayer(player *Player, welcome WelcomeResponse) {
	if lobby := getLobbyOfPlayer(player.ID); lobby != nil {
		lobby.Lock.Lock()
		i := slices.IndexFunc(lobby.Players, func(p *Player) bool { return p.ID == player.ID })
		if i >= 0 {
			lobby.Players[i] = player
			dto := lobby.toDTO()
			welcome.Lobby = &dto
			welcome.ChatHistory = lobby.shownChat()
			sendResponse(player, welcome)
			lobby.welcomeBack(player)
			lobby.Lock.Unlock()

			broadcastLobbyUpdate(lobby)
			return
		}
		lobby.Lock.Unlock()
	}

	lobbyListLock.Lock()
	defer lobbyListLock.Unlock()
	welcome.Lobbies = getLobbiesList()
	sendResponse(player, welcome)
}

func hasInvite(playerID, lobbyID string) bool {
	pendingInvitesLock.RLock()
	defer pendingInvitesLock.RUnlock()
	return slices.Contains(pendingInvites[playerID], lobbyID)
}

// addInvite liefert false, wenn die Einladung bereits besteht.
func addInvite(playerID, lobbyID string) bool {
	pendingInvitesLock.Lock()
	defer pendingInvitesLock.Unlock()
	if slices.Contains(pendingInvites[playerID], lobbyID) {
		return false
	}
	pendingInvites[playerID] = append(pendingInvites[playerID], lobbyID)
	return true
}

func removeInvite(playerID, lobbyID string) {
	pendingInvitesLock.Lock()
	defer pendingInvitesLock.Unlock()
	invites := slices.DeleteFunc(pendingInvites[playerID], func(id string) bool { return id == lobbyID })
	if len(invites) == 0 {
		delete(pendingInvites, playerID)
	} else {
		pendingInvites[playerID] = invites
	}
}
