package main

import (
	"slices"
	"sync"
	"time"
)

// Wer während eines Spiels was darf. Alle Spieler sind gleich, auch der Admin:
// Man kann das Spiel verlassen und zurückkommen, chatten und emoten. Die Lobby
// selbst ändert sich bis zum Ende nicht.
//
//   - Wer das Spiel verlässt, sieht wieder die Lobby, und der Computer spielt für
//     ihn. Er kann jederzeit zurück.
//   - Wer die Verbindung verliert, hat eine Minute, dann ist er aus der Lobby.
//   - Wer die Lobby verlässt, verliert seinen Platz im Spiel endgültig. Kommt er
//     zurück, schaut er nur noch zu.
//   - Spielt kein Mensch mehr mit, endet das Spiel sofort.
//   - Wer während des Spiels beitritt, schaut zu. Von außen kann man ebenfalls
//     zuschauen, ohne einen Platz in der Lobby zu belegen, sieht dann aber nur das
//     Spiel und die Emotes.

const frozenMessage = "Not while a game is running"

// Alle Methoden hier erwarten, dass der Aufrufer lobby.Lock hält und ein Spiel läuft.

// seatOf liefert den Platz eines Mitglieds oder -1, wenn es nur zuschaut.
func (m *match) seatOf(playerID string) int {
	if m.gone[playerID] {
		return -1
	}
	return m.rules.SeatOf(playerID)
}

// viewers sind alle, die gerade das Spiel sehen.
func (lobby *Lobby) viewers() []*Player {
	m := lobby.match
	var list []*Player
	for _, p := range lobby.Players {
		if !m.away[p.ID] {
			list = append(list, p)
		}
	}
	return append(list, m.watchers...)
}

// notify zeigt allen Mitgliedern und Zuschauern einen kurzen Hinweis, außer dem,
// um den es geht.
func (lobby *Lobby) notify(about string, code MsgCode, message string, params MsgParams) {
	var list []*Player
	for _, p := range append(slices.Clone(lobby.Players), lobby.match.watchers...) {
		if p.ID != about {
			list = append(list, p)
		}
	}
	sendToAll(list, GameNoticeResponse{
		BaseResponse: newBaseResponse(ResponseGameNotice),
		Message:      message,
		Code:         code,
		Params:       params,
	})
}

func (lobby *Lobby) spectatorCount() int {
	m := lobby.match
	n := len(m.watchers)
	for _, p := range lobby.Players {
		if !m.away[p.ID] && m.seatOf(p.ID) < 0 {
			n++
		}
	}
	return n
}

// sendSpectators schickt die Zahl der Zuschauer an alle, die das Spiel sehen.
func (lobby *Lobby) sendSpectators() {
	if lobby.match == nil {
		return
	}
	sendToAll(lobby.viewers(), GameSpectatorsResponse{
		BaseResponse: newBaseResponse(ResponseGameSpectators),
		Count:        lobby.spectatorCount(),
	})
}

// seated sind die Mitglieder, die noch einen Platz im Spiel haben.
func (lobby *Lobby) seated() []string {
	m := lobby.match
	if m == nil {
		return nil
	}
	var ids []string
	for _, p := range lobby.Players {
		if m.seatOf(p.ID) >= 0 {
			ids = append(ids, p.ID)
		}
	}
	return ids
}

// lastRealPlayer: Ohne ihn spielt kein Mensch mehr mit. Wer gerade nur die
// Verbindung verloren hat, zählt noch mit.
func (lobby *Lobby) lastRealPlayer(playerID string) bool {
	m := lobby.match
	for _, p := range lobby.Players {
		if p.ID != playerID && !m.away[p.ID] && !m.gone[p.ID] && m.seatOf(p.ID) >= 0 {
			return false
		}
	}
	return true
}

// endIfAbandoned beendet das Spiel, wenn kein Mensch mehr mitspielt. Nur gegen
// Bots weiterzuspielen hätte keinen Sinn, auch nicht für Zuschauer.
func (lobby *Lobby) endIfAbandoned() {
	if lobby.match == nil || !lobby.lastRealPlayer("") {
		return
	}
	viewers := lobby.viewers()
	lobby.endMatch()
	sendToAll(viewers, GameEndedResponse{
		BaseResponse: newBaseResponse(ResponseGameEnded),
		Message:      "The game ended because no real players are left in it",
		Code:         CodeGameEndedNoPlayers,
	})
}

// endIfNoBotKey beendet ein laufendes KI-abhängiges Spiel mit Bots sauber, wenn der
// zahlende Spieler die Lobby verlässt oder seinen Key entfernt und kein Ersatz-Key da ist.
func (lobby *Lobby) endIfNoBotKey() {
	m := lobby.match
	if m == nil || len(lobby.Bots) == 0 || !gameInfo(lobby.Game).KeyRequiredForBots {
		return
	}
	if _, key := lobby.matchBotKeyLocked(m); key != "" {
		return
	}
	viewers := lobby.viewers()
	lobby.endMatch()
	sendToAll(viewers, GameEndedResponse{
		BaseResponse: newBaseResponse(ResponseGameEnded),
		Message:      "The game ended because the Gemini API key is no longer available",
		Code:         CodeGameEndedNoKey,
	})
}

// leaveSeat: Ein Mitglied verlässt die Lobby. Sein Platz gehört ab jetzt dem Computer.
func (lobby *Lobby) leaveSeat(player *Player) {
	m := lobby.match
	if m == nil || m.seatOf(player.ID) < 0 {
		return
	}
	// War er der letzte Mensch, endet das Spiel gleich (endIfAbandoned)
	if !m.away[player.ID] && !m.offline[player.ID] && !lobby.lastRealPlayer(player.ID) {
		lobby.notify(player.ID, CodeLeftGameBot, player.Name+" left the game, a bot takes over", MsgParams{"name": player.Name})
	}
	m.gone[player.ID] = true
}

// welcomeBack schickt einer neuen Verbindung das Spiel, wenn das Mitglied es
// nicht vorher verlassen hat.
func (lobby *Lobby) welcomeBack(player *Player) {
	m := lobby.match
	if m == nil {
		return
	}
	wasOffline := m.offline[player.ID]
	delete(m.offline, player.ID)
	if m.away[player.ID] {
		return
	}
	if m.seatOf(player.ID) >= 0 {
		lobby.setAutoplay(player.ID, false)
		if wasOffline {
			lobby.notify(player.ID, CodeBackTakesOver, player.Name+" is back and takes over again", MsgParams{"name": player.Name})
		}
	}
	lobby.sendMatch(player)
	lobby.sendSpectators()
}

// lostConnection: Der Computer spielt, bis der Spieler zurück ist.
func (lobby *Lobby) lostConnection(player *Player) {
	m := lobby.match
	if m == nil || m.offline[player.ID] {
		return
	}
	m.offline[player.ID] = true
	if !m.away[player.ID] && m.seatOf(player.ID) >= 0 {
		lobby.notify(player.ID, CodeLostConnBot, player.Name+" lost connection, a bot takes over", MsgParams{"name": player.Name})
	}
}

// joinedDuringMatch: Wer mitten im Spiel beitritt, schaut zu.
func (lobby *Lobby) joinedDuringMatch(player *Player) {
	m := lobby.match
	if m == nil {
		return
	}
	delete(m.away, player.ID)
	delete(m.offline, player.ID)
	lobby.sendMatch(player)
	lobby.notify(player.ID, CodeIsWatching, player.Name+" is watching", MsgParams{"name": player.Name})
	lobby.sendSpectators()
}

// leaveGameHandler bringt einen Spieler zurück in die Lobby. Das Spiel läuft weiter.
func leaveGameHandler(player *Player, msg GameRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	m := lobby.match
	if m == nil || !lobby.hasPlayer(player.ID) || m.away[player.ID] {
		lobby.Lock.Unlock()
		return
	}
	m.away[player.ID] = true
	sendResponse(player, BaseResponse{Type: ResponseGameLeft})
	if m.seatOf(player.ID) >= 0 {
		lobby.setAutoplay(player.ID, true)
		if !lobby.lastRealPlayer(player.ID) {
			lobby.notify(player.ID, CodeLeftGameBot, player.Name+" left the game, a bot takes over", MsgParams{"name": player.Name})
		}
		lobby.endIfAbandoned()
	}
	lobby.sendSpectators()
	lobby.Lock.Unlock()
}

// returnToGameHandler: zurück auf den eigenen Platz oder, ohne Platz, zum Zuschauen.
func returnToGameHandler(player *Player, msg GameRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	m := lobby.match
	if m == nil || !lobby.hasPlayer(player.ID) || !m.away[player.ID] {
		return
	}
	delete(m.away, player.ID)
	if m.seatOf(player.ID) >= 0 {
		lobby.setAutoplay(player.ID, false)
		lobby.notify(player.ID, CodeBackTakesOver, player.Name+" is back and takes over again", MsgParams{"name": player.Name})
	}
	lobby.sendMatch(player)
	lobby.sendSpectators()
}

// Zuschauer von außen. watching merkt sich, wo jemand zuschaut, damit er beim
// Trennen der Verbindung wieder verschwindet. Nicht anfordern, während das Lock
// verlangt wird, nur umgekehrt.
var (
	watching     = make(map[*Player]*Lobby)
	watchingLock sync.Mutex
)

func watchGameHandler(player *Player, msg WatchGameRequest) {
	const wrongPassword = "Incorrect password"
	fail := func(code MsgCode, message string) {
		sendResponse(player, LobbyJoinFailedResponse{
			BaseResponse:  newBaseResponse(ResponseJoinLobbyFailed),
			Message:       message,
			Code:          code,
			WrongPassword: code == CodeIncorrectPassword,
		})
	}
	if getLobbyOfPlayer(player.ID) != nil {
		fail(CodeLeaveLobbyFirst, "Leave your lobby first")
		return
	}
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		fail(CodeLobbyNoLongerExist, "Lobby no longer exists")
		return
	}
	lobby.Lock.RLock()
	passwordHash := lobby.PasswordHash
	lobby.Lock.RUnlock()
	// Vor dem Lock, weil der Vergleich absichtlich langsam ist
	if passwordHash != "" && !hasInvite(player.ID, lobby.ID) && !verifyPassword(passwordHash, msg.Password) {
		fail(CodeIncorrectPassword, wrongPassword)
		return
	}
	stopWatching(player)

	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	m := lobby.match
	switch {
	case m == nil:
		fail(CodeBlankedGameOver, "The game is already over")
		return
	case lobby.PasswordHash != passwordHash: // gerade geändert
		fail(CodeIncorrectPassword, wrongPassword)
		return
	}
	m.watchers = append(m.watchers, player)
	watchingLock.Lock()
	watching[player] = lobby
	watchingLock.Unlock()
	lobby.sendMatch(player)
	lobby.sendSpectators()
}

func stopWatchingHandler(player *Player) {
	stopWatching(player)
	sendLobbyList(player)
}

// stopWatching beendet das Zuschauen von außen, falls es eines gibt.
func stopWatching(player *Player) {
	watchingLock.Lock()
	lobby := watching[player]
	delete(watching, player)
	watchingLock.Unlock()
	if lobby == nil {
		return
	}
	lobby.Lock.Lock()
	defer lobby.Lock.Unlock()
	if m := lobby.match; m != nil {
		m.watchers = slices.DeleteFunc(m.watchers, func(p *Player) bool { return p == player })
		lobby.sendSpectators()
	}
}

// forgetWatchers: Das Spiel ist vorbei, die Zuschauer von außen gehören nirgends mehr hin.
func (m *match) forgetWatchers() {
	watchingLock.Lock()
	for _, p := range m.watchers {
		delete(watching, p)
	}
	watchingLock.Unlock()
}

// spectatorEmote zeigt das Emote eines Zuschauers allen mit seinem Namen.
func (lobby *Lobby) spectatorEmote(player *Player, emote string) {
	m := lobby.match
	if !slices.Contains(emotes, emote) {
		return
	}
	now := time.Now()
	if now.Sub(m.watcherEmoted[player.ID]) < emoteCooldown {
		return
	}
	m.watcherEmoted[player.ID] = now
	sendToAll(lobby.viewers(), EmoteResponse{
		BaseResponse: newBaseResponse(ResponseGameEmote), Seat: -1, Emote: emote, Name: player.Name,
	})
}
