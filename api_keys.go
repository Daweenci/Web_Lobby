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

// geminiErrorText formuliert einen Fehler so, dass er dem Spieler weiterhilft.
func geminiErrorText(err error) string {
	if errors.Is(err, errBadScript) {
		return "Gemini sent an unreadable answer"
	}
	var apiErr *geminiError
	if !errors.As(err, &apiErr) {
		return "Gemini is not reachable"
	}
	switch apiErr.Status {
	case http.StatusBadRequest:
		if !strings.Contains(apiErr.Message, "API key") {
			return "Gemini did not accept the request"
		}
		return "Gemini rejected the API key"
	case http.StatusUnauthorized, http.StatusForbidden:
		return "Gemini rejected the API key"
	case http.StatusTooManyRequests:
		return "The Gemini quota of this API key is used up"
	default:
		return "Gemini is currently not available"
	}
}
