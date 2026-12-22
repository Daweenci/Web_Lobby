package main

import (
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/senses"
)

// Gespielt wird mit den Lobbys im Speicher, die Datenbank hält eine Kopie. Damit
// überstehen Lobbys einen Neustart. Geschrieben wird im Hintergrund: Keine Aktion
// wartet auf die Datenbank, und fällt sie kurz aus, wird später nachgeholt.

// savedLobby ist der gespeicherte Stand ohne Chat. Wer bereit ist, fehlt
// absichtlich: Nach einem Neustart ist zuerst niemand verbunden.
type savedLobby struct {
	ID            string
	Name          string
	MaxPlayers    int
	IsPrivate     bool
	PasswordHash  string
	Players       []PlayerDTO
	Bots          []savedBot
	AdminID       string
	ShareAdminKey bool
	BotsLocked    bool
	Game          string
	SensesConfig  senses.Config
	BarkConfig    barkboom.Config
	Memories      []RoundMemory
}

type savedBot struct {
	ID          string
	Name        string
	Avatar      string
	Personality BotPersonality
}

var (
	unsavedLobbies     = make(map[*Lobby]bool)
	unsavedLobbiesLock sync.Mutex
	saveRequested      = make(chan struct{}, 1)
	flushLock          sync.Mutex
)

// saveLobby merkt die Lobby zum Speichern vor. Geht auch, während lobby.Lock
// gehalten wird.
func saveLobby(lobby *Lobby) {
	unsavedLobbiesLock.Lock()
	unsavedLobbies[lobby] = true
	unsavedLobbiesLock.Unlock()
	select {
	case saveRequested <- struct{}{}:
	default:
	}
}

// saveLobbiesLoop speichert vorgemerkte Lobbys, sobald es welche gibt.
func saveLobbiesLoop() {
	for range saveRequested {
		if !flushLobbies() {
			time.Sleep(time.Second) // die Fehlversuche sind wieder vorgemerkt
		}
	}
}

// flushLobbies schreibt alle vorgemerkten Lobbys. Wegen flushLock wird eine Lobby
// nie zweimal gleichzeitig geschrieben, ein alter Stand überholt also keinen neuen.
func flushLobbies() bool {
	flushLock.Lock()
	defer flushLock.Unlock()

	unsavedLobbiesLock.Lock()
	batch := unsavedLobbies
	unsavedLobbies = make(map[*Lobby]bool)
	unsavedLobbiesLock.Unlock()

	ok := true
	for lobby := range batch {
		if err := writeLobby(lobby); err != nil {
			log.Printf("Saving lobby %s failed, will retry: %v", lobby.ID, err)
			saveLobby(lobby)
			ok = false
		}
	}
	return ok
}

func writeLobby(lobby *Lobby) error {
	lobby.Lock.Lock()
	closed := lobby.Closed
	state := lobby.toSaved()
	chat := lobby.unsavedChat
	lobby.unsavedChat = nil
	lobby.Lock.Unlock()

	if closed {
		_, err := db.Exec(`DELETE FROM lobbies WHERE id = $1`, lobby.ID) // Chat geht mit
		return err
	}

	err := writeLobbyState(state, chat)
	if err != nil {
		lobby.Lock.Lock()
		lobby.unsavedChat = trimChat(append(chat, lobby.unsavedChat...))
		lobby.Lock.Unlock()
	}
	return err
}

func writeLobbyState(state savedLobby, chat []LobbyChatMessage) error {
	raw, err := json.Marshal(state)
	if err != nil {
		return err
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(
		`INSERT INTO lobbies (id, state) VALUES ($1, $2)
		 ON CONFLICT (id) DO UPDATE SET state = excluded.state, updated_at = now()`,
		state.ID, string(raw),
	); err != nil {
		return err
	}
	for _, msg := range chat {
		if _, err := tx.Exec(
			`INSERT INTO lobby_messages (lobby_id, sender_id, sender_name, is_bot, content) VALUES ($1, $2, $3, $4, $5)`,
			state.ID, msg.SenderID, msg.SenderName, msg.IsBot, msg.Content,
		); err != nil {
			return err
		}
	}
	if len(chat) > 0 {
		if _, err := tx.Exec(
			`DELETE FROM lobby_messages WHERE lobby_id = $1 AND id NOT IN
			 (SELECT id FROM lobby_messages WHERE lobby_id = $1 ORDER BY id DESC LIMIT $2)`,
			state.ID, maxChatHistory,
		); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// toSaved erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) toSaved() savedLobby {
	saved := savedLobby{
		ID:            lobby.ID,
		Name:          lobby.Name,
		MaxPlayers:    lobby.MaxPlayers,
		IsPrivate:     lobby.IsPrivate,
		PasswordHash:  lobby.PasswordHash,
		AdminID:       lobby.AdminID,
		ShareAdminKey: lobby.ShareAdminKey,
		BotsLocked:    lobby.BotsLocked,
		Game:          lobby.Game,
		SensesConfig:  lobby.SensesConfig.Normalize(),
		BarkConfig:    lobby.BarkConfig.Normalize(),
		Memories:      lobby.Memories,
	}
	for _, p := range lobby.Players {
		saved.Players = append(saved.Players, p.toDTO())
	}
	for _, b := range lobby.Bots {
		saved.Bots = append(saved.Bots, savedBot{ID: b.ID, Name: b.Name, Avatar: b.Avatar, Personality: b.Personality})
	}
	return saved
}

// loadLobbies stellt beim Start alle gespeicherten Lobbys wieder her.
func loadLobbies() error {
	saved, err := readLobbies()
	if err != nil {
		return fmt.Errorf("failed to read lobbies: %w", err)
	}
	for _, s := range saved {
		chat, err := readLobbyChat(s.ID)
		if err != nil {
			return fmt.Errorf("failed to read chat of lobby %s: %w", s.ID, err)
		}
		restoreLobby(s, chat)
	}
	if len(saved) > 0 {
		log.Printf("Restored %d lobbies", len(saved))
	}
	return nil
}

func readLobbies() ([]savedLobby, error) {
	rows, err := db.Query(`SELECT state FROM lobbies ORDER BY updated_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var saved []savedLobby
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return nil, err
		}
		var s savedLobby
		if err := json.Unmarshal(raw, &s); err != nil {
			return nil, err
		}
		saved = append(saved, s)
	}
	return saved, rows.Err()
}

func readLobbyChat(lobbyID string) ([]LobbyChatMessage, error) {
	rows, err := db.Query(
		`SELECT sender_id, sender_name, is_bot, content FROM lobby_messages WHERE lobby_id = $1 ORDER BY id`,
		lobbyID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var chat []LobbyChatMessage
	for rows.Next() {
		var msg LobbyChatMessage
		if err := rows.Scan(&msg.SenderID, &msg.SenderName, &msg.IsBot, &msg.Content); err != nil {
			return nil, err
		}
		chat = append(chat, msg)
	}
	return chat, rows.Err()
}

// restoreLobby baut eine Lobby wieder auf. Ihre Spieler gelten als getrennt und
// haben wie nach einem Verbindungsabbruch Zeit, sich zurückzumelden.
func restoreLobby(s savedLobby, chat []LobbyChatMessage) {
	lobby := &Lobby{
		ID:            s.ID,
		Name:          s.Name,
		MaxPlayers:    s.MaxPlayers,
		IsPrivate:     s.IsPrivate,
		PasswordHash:  s.PasswordHash,
		AdminID:       s.AdminID,
		ShareAdminKey: s.ShareAdminKey,
		BotsLocked:    s.BotsLocked,
		Game:          gameOrDefault(s.Game), // ältere Lobbys kennen noch keine Auswahl
		SensesConfig:  s.SensesConfig.Normalize(),
		BarkConfig:    s.BarkConfig.Normalize(),
		ChatHistory:   chat,
		Memories:      s.Memories,
	}
	for _, p := range s.Players {
		lobby.Players = append(lobby.Players, newDisconnectedPlayer(p))
	}
	for _, b := range s.Bots {
		bot := newBot(b.Name, b.Personality)
		bot.ID = b.ID
		bot.Avatar = b.Avatar
		if bot.Avatar == "" { // gespeichert, bevor Bots feste Farben hatten
			bot.Avatar = freeBotAvatar(lobby.Bots)
		}
		lobby.Bots = append(lobby.Bots, bot)
	}
	players := append([]*Player{}, lobby.Players...)

	lobbiesLock.Lock()
	lobbies[lobby.ID] = lobby
	lobbiesLock.Unlock()

	for _, p := range players {
		// Nach einem Absturz mitten im Wechsel kann ein Spieler in zwei Lobbys
		// stehen, dann gilt die zuletzt gespeicherte
		if previous := setLobbyOfPlayer(p.ID, lobby); previous != nil {
			previous.removePlayer(p.ID)
		}
		time.AfterFunc(reconnectGrace, func() { dropFromLobby(p) })
	}
}
