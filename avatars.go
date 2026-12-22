package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	_ "image/png"
	"log"
	"net/http"
	"slices"
	"sync"

	"github.com/google/uuid"
)

// Ein Profilbild ist entweder der Name eines mitgelieferten Bildes aus
// client/public/avatars oder der Pfad eines hochgeladenen Bildes. Leer heißt, der
// Spieler hat noch nichts gewählt, der Client nimmt dann eines nach der Spieler-ID.
var avatarPresets = []string{
	"alien", "astronaut", "cat", "dice", "fire", "gamepad",
	"ghost", "knight", "ninja", "oni", "skull", "wizard",
}

// Reihenfolge, in der die Bots einer Lobby ihre Farbe bekommen
var botAvatars = []string{"bot-green", "bot-blue", "bot-yellow", "bot-pink"}

// freeBotAvatar liefert die erste Farbe, die noch kein anderer Bot der Lobby hat.
func freeBotAvatar(bots []*Bot) string {
	for _, avatar := range botAvatars {
		if !slices.ContainsFunc(bots, func(b *Bot) bool { return b.Avatar == avatar }) {
			return avatar
		}
	}
	return botAvatars[0]
}

const (
	picturePath        = "/pictures/"
	maxPictureBytes    = 1 << 20
	maxPictureSide     = 512 // der Client verkleinert vorher auf 256
	pictureJPEGQuality = 88
)

var errNoPicture = errors.New("no uploaded picture")

// avatarLock sorgt dafür, dass Datenbank und Speicher dieselbe letzte Änderung sehen.
var avatarLock sync.Mutex

// getOwnPicture liefert den Pfad des hochgeladenen Bildes oder "".
func getOwnPicture(playerID string) string {
	var id string
	err := db.QueryRow(`SELECT id FROM player_pictures WHERE player_id = $1`, playerID).Scan(&id)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			log.Printf("getOwnPicture: %v", err)
		}
		return ""
	}
	return picturePath + id
}

func setAvatarHandler(player *Player, msg SetAvatarRequest) {
	avatarLock.Lock()
	defer avatarLock.Unlock()

	if !slices.Contains(avatarPresets, msg.Avatar) && (msg.Avatar == "" || msg.Avatar != getOwnPicture(player.ID)) {
		sendCodeError(player, CodeUnknownAvatar, "Unknown profile picture", nil)
		return
	}
	if _, err := db.Exec(`UPDATE players SET avatar = $1 WHERE id = $2`, msg.Avatar, player.ID); err != nil {
		log.Printf("setAvatarHandler: %v", err)
		sendCodeError(player, CodeSaveAvatarFailed, "Could not save the profile picture", nil)
		return
	}
	publishAvatar(player.ID, msg.Avatar)
}

// handleUploadPicture nimmt ein eigenes Bild an. Es ersetzt das vorige und ist
// sofort das aktuelle Profilbild.
func handleUploadPicture(w http.ResponseWriter, r *http.Request) {
	fail := func(status int, code MsgCode, text string) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		json.NewEncoder(w).Encode(map[string]any{"message": text, "code": code})
	}

	player, _, err := authenticateRequest(r)
	if err != nil {
		fail(http.StatusUnauthorized, CodeUnauthorized, "Unauthorized")
		return
	}

	var raw bytes.Buffer
	if _, err := raw.ReadFrom(http.MaxBytesReader(w, r.Body, maxPictureBytes)); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			fail(http.StatusRequestEntityTooLarge, CodePictureTooLarge, "This picture is too large")
		} else {
			fail(http.StatusBadRequest, CodeUploadFailed, "Upload failed")
		}
		return
	}
	picture, err := reencodePicture(raw.Bytes())
	if err != nil {
		fail(http.StatusBadRequest, CodePictureNotUsable, "This file is not a usable picture")
		return
	}

	avatarLock.Lock()
	defer avatarLock.Unlock()
	avatar, err := savePicture(player.ID, picture)
	if err != nil {
		log.Printf("handleUploadPicture: %v", err)
		fail(http.StatusInternalServerError, CodeSavePictureFailed, "Could not save the picture")
		return
	}
	publishAvatar(player.ID, avatar)
	w.WriteHeader(http.StatusNoContent)
}

// reencodePicture liest das Bild und schreibt es neu. So kommt nur an, was wirklich
// ein Bild ist, und versteckte Daten wie der Aufnahmeort fallen weg.
func reencodePicture(raw []byte) ([]byte, error) {
	// Erst die Maße lesen: Eine kleine Datei kann ein riesiges Bild enthalten
	config, _, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	if config.Width > maxPictureSide || config.Height > maxPictureSide {
		return nil, errors.New("picture has too many pixels")
	}
	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	if err := jpeg.Encode(&out, img, &jpeg.Options{Quality: pictureJPEGQuality}); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

func savePicture(playerID string, picture []byte) (avatar string, err error) {
	tx, err := db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()

	// Jedes Bild bekommt eine neue ID, deshalb dürfen Browser es unbegrenzt behalten
	id := uuid.New().String()
	if _, err := tx.Exec(
		`INSERT INTO player_pictures (player_id, id, image) VALUES ($1, $2, $3)
		 ON CONFLICT (player_id) DO UPDATE SET id = excluded.id, image = excluded.image`,
		playerID, id, picture,
	); err != nil {
		return "", err
	}
	avatar = picturePath + id
	if _, err := tx.Exec(`UPDATE players SET avatar = $1 WHERE id = $2`, avatar, playerID); err != nil {
		return "", err
	}
	return avatar, tx.Commit()
}

// servePicture braucht keine Anmeldung: Die ID ist nicht zu erraten.
func servePicture(w http.ResponseWriter, r *http.Request) {
	var picture []byte
	err := db.QueryRow(`SELECT image FROM player_pictures WHERE id = $1`, r.PathValue("id")).Scan(&picture)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			log.Printf("servePicture: %v", err)
		}
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	w.Write(picture)
}

// publishAvatar zeigt das neue Bild allen, die den Spieler gerade sehen: ihm selbst,
// seinen Freunden, seiner Lobby und dem Hauptmenü.
func publishAvatar(playerID, avatar string) {
	receivers := []string{playerID}
	for _, friend := range getFriendsList(playerID) {
		receivers = append(receivers, friend.ID)
	}
	online := make([]*Player, 0, len(receivers))
	activePlayersLock.RLock()
	for _, id := range receivers {
		if p, ok := activePlayers[id]; ok {
			online = append(online, p)
		}
	}
	if p, ok := activePlayers[playerID]; ok {
		p.avatar.Store(avatar)
	}
	activePlayersLock.RUnlock()
	sendToAll(online, AvatarChangedResponse{
		BaseResponse: newBaseResponse(ResponseAvatarChanged),
		PlayerID:     playerID,
		Avatar:       avatar,
	})

	lobby := getLobbyOfPlayer(playerID)
	if lobby == nil {
		return
	}
	lobby.Lock.RLock()
	for _, p := range lobby.Players {
		if p.ID == playerID {
			p.avatar.Store(avatar)
		}
	}
	lobby.Lock.RUnlock()
	saveLobby(lobby)
	broadcastLobbyUpdate(lobby)
	publishLobby(lobby)
}
