package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"errors"
	"log"
	"net/http"
	"strings"
)

// Jeder Spieler hinterlegt seinen eigenen Gemini-Key. Er liegt verschlüsselt in
// der Datenbank und wird nie wieder an einen Client geschickt.

// apiKeyCipher leitet den Schlüssel aus JWT_SECRET ab. Ändert sich das Secret,
// sind die gespeicherten Keys unlesbar und müssen neu eingetragen werden.
func apiKeyCipher() (cipher.AEAD, error) {
	secret, err := jwtSecret()
	if err != nil {
		return nil, err
	}
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte("gemini-api-key"))
	block, err := aes.NewCipher(mac.Sum(nil))
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}

func saveAPIKey(playerID, apiKey string) error {
	if apiKey == "" {
		_, err := db.Exec(`DELETE FROM api_keys WHERE player_id = $1`, playerID)
		return err
	}
	aead, err := apiKeyCipher()
	if err != nil {
		return err
	}
	// Die Spieler-ID wird mitgeprüft, ein Eintrag lässt sich also keinem anderen Konto unterschieben
	encrypted := aead.Seal(nil, nil, []byte(apiKey), []byte(playerID))
	_, err = db.Exec(
		`INSERT INTO api_keys (player_id, encrypted_key) VALUES ($1, $2)
		 ON CONFLICT (player_id) DO UPDATE SET encrypted_key = excluded.encrypted_key`,
		playerID, encrypted,
	)
	return err
}

// getAPIKey liefert "", wenn der Spieler keinen (lesbaren) Key hinterlegt hat.
func getAPIKey(playerID string) string {
	if db == nil || playerID == "" {
		return ""
	}
	var encrypted []byte
	err := db.QueryRow(`SELECT encrypted_key FROM api_keys WHERE player_id = $1`, playerID).Scan(&encrypted)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			log.Printf("getAPIKey: %v", err)
		}
		return ""
	}
	aead, err := apiKeyCipher()
	if err != nil {
		return ""
	}
	apiKey, err := aead.Open(nil, nil, encrypted, []byte(playerID))
	if err != nil {
		log.Printf("getAPIKey: stored key of player %s is unreadable, was JWT_SECRET changed?", playerID)
		return ""
	}
	return string(apiKey)
}

// botKeyFor bestimmt, wessen Key die Antwort auf eine Nachricht von senderID
// bezahlt: der des Admins, wenn er ihn freigegeben hat, sonst der des Absenders.
func botKeyFor(lobby *Lobby, senderID string) (ownerID, apiKey string) {
	lobby.Lock.RLock()
	adminID, shared, senderInLobby := lobby.AdminID, lobby.ShareAdminKey, lobby.hasPlayer(senderID)
	lobby.Lock.RUnlock()

	if shared {
		if key := getAPIKey(adminID); key != "" {
			return adminID, key
		}
	}
	if senderInLobby {
		return senderID, getAPIKey(senderID)
	}
	return "", ""
}

// gameBotKeyLocked liefert den Gemini-Key für Spielzüge und automatische
// Spiel-Reaktionen der Bots: immer der Key des aktuellen Lobby-Admins.
// Erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) gameBotKeyLocked() (ownerID, apiKey string) {
	if lobby.AdminID == "" || !lobby.hasPlayer(lobby.AdminID) {
		return "", ""
	}
	if key := getAPIKey(lobby.AdminID); key != "" {
		return lobby.AdminID, key
	}
	return "", ""
}

// matchBotKeyLocked liefert den Key für das laufende Match (immer der Lobby-Admin).
func (lobby *Lobby) matchBotKeyLocked(_ *match) (ownerID, apiKey string) {
	return lobby.gameBotKeyLocked()
}

// hasRequiredBotKey prüft, ob das gewählte Spiel mit der aktuellen Lobby-Besetzung
// starten darf. Erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) hasRequiredBotKey() bool {
	if len(lobby.Bots) == 0 || !gameInfo(lobby.Game).KeyRequiredForBots {
		return true
	}
	_, key := lobby.gameBotKeyLocked()
	return key != ""
}

func saveKeySaver(playerID string, enabled bool) error {
	_, err := db.Exec(`UPDATE players SET save_api_key = $1 WHERE id = $2`, enabled, playerID)
	return err
}

func getKeySaver(playerID string) bool {
	if db == nil || playerID == "" {
		return false
	}
	var enabled bool
	err := db.QueryRow(`SELECT save_api_key FROM players WHERE id = $1`, playerID).Scan(&enabled)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			log.Printf("getKeySaver: %v", err)
		}
		return false
	}
	return enabled
}

func setKeySaverHandler(player *Player, msg SetKeySaverRequest) {
	if err := saveKeySaver(player.ID, msg.Enabled); err != nil {
		log.Printf("setKeySaverHandler: %v", err)
		sendErrorToPlayer(player, "Could not save setting")
		return
	}
	sendResponse(player, KeySaverResponse{
		BaseResponse: newBaseResponse(ResponseKeySaver),
		Enabled:      msg.Enabled,
	})
}

func setAPIKeyHandler(player *Player, msg SetAPIKeyRequest) {
	apiKey := strings.TrimSpace(msg.APIKey)
	fail := func(message string) {
		sendResponse(player, APIKeyStatusResponse{
			BaseResponse: newBaseResponse(ResponseAPIKeyStatus),
			HasAPIKey:    getAPIKey(player.ID) != "",
			Error:        message,
		})
	}
	if apiKey != "" {
		if err := checkGeminiKey(apiKey); err != nil {
			log.Printf("setAPIKeyHandler: %v", err)
			fail(geminiErrorText(err))
			return
		}
	}
	if err := saveAPIKey(player.ID, apiKey); err != nil {
		log.Printf("setAPIKeyHandler: %v", err)
		fail("Could not save the API key")
		return
	}
	sendResponse(player, APIKeyStatusResponse{
		BaseResponse: newBaseResponse(ResponseAPIKeyStatus),
		HasAPIKey:    apiKey != "",
	})
	if lobby := getLobbyOfPlayer(player.ID); lobby != nil {
		lobby.Lock.Lock()
		lobby.endIfNoBotKey()
		lobby.updateBotVotes()
		lobby.Lock.Unlock()
		broadcastLobbyUpdate(lobby)
	}
}

func shareAPIKeyHandler(player *Player, msg ShareAPIKeyRequest) {
	lobby, ok := getLobby(msg.LobbyID)
	if !ok {
		return
	}
	if msg.Enabled && getAPIKey(player.ID) == "" {
		sendErrorToPlayer(player, "Add your Gemini API key in the settings first")
		return
	}

	lobby.Lock.Lock()
	isAdmin := lobby.AdminID == player.ID
	frozen := lobby.match != nil
	if isAdmin && !frozen {
		lobby.ShareAdminKey = msg.Enabled
		lobby.updateBotVotes()
	}
	lobby.Lock.Unlock()

	if !isAdmin {
		sendErrorToPlayer(player, "Only the lobby admin can change this")
		return
	}
	if frozen {
		sendErrorToPlayer(player, frozenMessage)
		return
	}
	saveLobby(lobby)
	broadcastLobbyUpdate(lobby)
}

// geminiError ist eine Fehlerantwort der Gemini-API.
type geminiError struct {
	Status  int
	Message string
}

func (e *geminiError) Error() string { return "gemini API error: " + e.Message }

// geminiErrorText formuliert einen Fehler so, dass klar ist, dass Google Gemini (nicht wir) das Problem hat.
func geminiErrorText(err error) string {
	if errors.Is(err, errBadScript) {
		return "Google Gemini sent an unreadable response"
	}
	var apiErr *geminiError
	if !errors.As(err, &apiErr) {
		return "Google Gemini timed out or is unreachable right now"
	}
	switch apiErr.Status {
	case http.StatusBadRequest:
		if !strings.Contains(apiErr.Message, "API key") {
			return "Google Gemini did not accept the request"
		}
		return "Google Gemini rejected the API key"
	case http.StatusUnauthorized, http.StatusForbidden:
		return "Google Gemini rejected the API key"
	case http.StatusTooManyRequests:
		return "Google Gemini quota for this API key is used up"
	default:
		return "Google Gemini is currently overloaded or down"
	}
}
