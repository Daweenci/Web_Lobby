package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

// Beide Tokens liegen in HttpOnly-Cookies, Scripte im Browser können sie nicht lesen:
//   - Access-Token (JWT, 15 Minuten): geht bei jeder Anfrage mit, auch beim WebSocket-Handshake
//   - Refresh-Token (Zufallswert, 14 Tage ab letzter Nutzung): geht nur an /auth/*
const (
	accessCookie      = "session"
	refreshCookie     = "refresh"
	refreshCookiePath = "/auth"
	refreshTokenTTL   = 14 * 24 * time.Hour

	// Ein gerade erst ersetztes Token gilt noch kurz weiter. Sonst würden zwei
	// gleichzeitig ladende Tabs oder eine verlorene Antwort als Diebstahl zählen.
	rotationGrace = 30 * time.Second
)

var errInvalidSession = errors.New("invalid or expired session")

// sameOrigin verhindert, dass fremde Seiten mit den Cookies des Nutzers
// Anfragen stellen oder WebSockets öffnen.
func sameOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true // kein Browser
	}
	u, err := url.Parse(origin)
	return err == nil && u.Host == r.Host
}

func requireSameOrigin(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !sameOrigin(r) {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}
		h(w, r)
	}
}

func setCookie(w http.ResponseWriter, r *http.Request, name, value, path string, ttl time.Duration) {
	maxAge := int(ttl.Seconds())
	if maxAge <= 0 {
		maxAge = -1 // löscht das Cookie
	}
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     path,
		MaxAge:   maxAge,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
		// Lokal läuft alles über http, hinter HTTPS wird das Cookie Secure
		Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https",
	})
}

func setSessionCookies(w http.ResponseWriter, r *http.Request, playerID, sessionID, refreshToken string) error {
	accessToken, err := generateJWT(playerID, sessionID)
	if err != nil {
		return err
	}
	setCookie(w, r, accessCookie, accessToken, "/", accessTokenTTL)
	setCookie(w, r, refreshCookie, refreshToken, refreshCookiePath, refreshTokenTTL)
	return nil
}

func clearSessionCookies(w http.ResponseWriter, r *http.Request) {
	setCookie(w, r, accessCookie, "", "/", 0)
	setCookie(w, r, refreshCookie, "", refreshCookiePath, 0)
}

// startSession legt nach Login oder Registrierung eine neue Sitzung an.
func startSession(w http.ResponseWriter, r *http.Request, playerID string) error {
	sessionID := uuid.New().String()
	refreshToken, err := insertRefreshToken(db, playerID, sessionID)
	if err != nil {
		return err
	}
	return setSessionCookies(w, r, playerID, sessionID, refreshToken)
}

// authenticateRequest prüft das Access-Token-Cookie einer Anfrage.
func authenticateRequest(r *http.Request) (*PlayerDB, string, error) {
	cookie, err := r.Cookie(accessCookie)
	if err != nil {
		return nil, "", err
	}
	claims, err := parseJWT(cookie.Value)
	if err != nil {
		return nil, "", err
	}
	// Nach dem Logout soll auch ein noch nicht abgelaufenes JWT nichts mehr nützen
	if !sessionActive(claims.SessionID) {
		return nil, "", errInvalidSession
	}
	player, err := getPlayerByID(claims.PlayerID)
	return player, claims.SessionID, err
}

func handleRefresh(w http.ResponseWriter, r *http.Request) {
	fail := func() {
		clearSessionCookies(w, r)
		http.Error(w, "Session expired", http.StatusUnauthorized)
	}

	cookie, err := r.Cookie(refreshCookie)
	if err != nil {
		fail()
		return
	}
	playerID, sessionID, newToken, err := rotateRefreshToken(cookie.Value)
	if errors.Is(err, errInvalidSession) {
		fail()
		return
	}
	if err == nil {
		err = setSessionCookies(w, r, playerID, sessionID, newToken)
	}
	if err != nil {
		log.Printf("handleRefresh: %v", err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func handleLogout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(refreshCookie); err == nil {
		var sessionID string
		err := db.QueryRow(`SELECT session_id FROM refresh_tokens WHERE token_hash = $1`, hashToken(cookie.Value)).Scan(&sessionID)
		if err == nil {
			err = endSession(sessionID)
		}
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			log.Printf("handleLogout: %v", err)
			http.Error(w, "Internal server error", http.StatusInternalServerError)
			return
		}
		closeSessionConnection(sessionID)
	}
	clearSessionCookies(w, r)
	w.WriteHeader(http.StatusNoContent)
}

// closeSessionConnection trennt die WebSocket-Verbindung einer beendeten Sitzung.
func closeSessionConnection(sessionID string) {
	activePlayersLock.RLock()
	var player *Player
	for _, p := range activePlayers {
		if p.SessionID == sessionID {
			player = p
			break
		}
	}
	activePlayersLock.RUnlock()
	if player == nil {
		return
	}
	player.Conn.WriteControl(
		websocket.CloseMessage,
		websocket.FormatCloseMessage(closeSessionEnded, "Session ended"),
		time.Now().Add(time.Second),
	)
	if lobby := getLobbyOfPlayer(player.ID); lobby != nil {
		lobby.removePlayer(player.ID) // wer sich abmeldet, kommt nicht gleich zurück
	}
	player.Conn.Close() // die Leseschleife in handleWebSocket räumt auf
}

// ---- Refresh-Tokens in der Datenbank, gespeichert wird nur der SHA-256-Hash ----

// execer erlaubt dieselben Abfragen mit und ohne Transaktion.
type execer interface {
	Exec(query string, args ...any) (sql.Result, error)
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func insertRefreshToken(e execer, playerID, sessionID string) (string, error) {
	token := rand.Text() + rand.Text()
	_, err := e.Exec(
		`INSERT INTO refresh_tokens (token_hash, player_id, session_id, expires_at) VALUES ($1, $2, $3, $4)`,
		hashToken(token), playerID, sessionID, time.Now().Add(refreshTokenTTL).Unix(),
	)
	if err != nil {
		return "", fmt.Errorf("failed to store refresh token: %w", err)
	}
	return token, nil
}

// endSession beendet eine Sitzung. Der Lock verhindert, dass ein gleichzeitiges
// Erneuern danach noch ein gültiges Token anlegt.
func endSession(sessionID string) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := lockInTx(tx, sessionID); err != nil {
		return err
	}
	if err := revokeSession(tx, sessionID, "logout"); err != nil {
		return err
	}
	return tx.Commit()
}

func revokeSession(e execer, sessionID, reason string) error {
	// Auch schon rotierte Tokens überschreiben, damit die Schonfrist nicht weiter gilt
	_, err := e.Exec(
		`UPDATE refresh_tokens SET revoked_at = $1, revoke_reason = $2 WHERE session_id = $3`,
		time.Now().Unix(), reason, sessionID,
	)
	return err
}

func sessionActive(sessionID string) bool {
	var active bool
	err := db.QueryRow(
		`SELECT EXISTS (SELECT 1 FROM refresh_tokens WHERE session_id = $1 AND revoked_at IS NULL AND expires_at > $2)`,
		sessionID, time.Now().Unix(),
	).Scan(&active)
	if err != nil {
		log.Printf("sessionActive: %v", err)
	}
	return active
}

// rotateRefreshToken tauscht ein Refresh-Token gegen ein neues derselben Sitzung.
func rotateRefreshToken(token string) (playerID, sessionID, newToken string, err error) {
	tx, err := db.Begin()
	if err != nil {
		return "", "", "", err
	}
	defer tx.Rollback()

	err = tx.QueryRow(`SELECT session_id FROM refresh_tokens WHERE token_hash = $1`, hashToken(token)).Scan(&sessionID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", "", errInvalidSession
	}
	if err != nil {
		return "", "", "", err
	}
	// Erst sperren, dann den Stand lesen
	if err := lockInTx(tx, sessionID); err != nil {
		return "", "", "", err
	}

	var expiresAt int64
	var revokedAt sql.NullInt64
	var reason sql.NullString
	err = tx.QueryRow(
		`SELECT player_id, session_id, expires_at, revoked_at, revoke_reason FROM refresh_tokens WHERE token_hash = $1`,
		hashToken(token),
	).Scan(&playerID, &sessionID, &expiresAt, &revokedAt, &reason)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", "", errInvalidSession
	}
	if err != nil {
		return "", "", "", err
	}

	now := time.Now()
	if expiresAt <= now.Unix() {
		return "", "", "", errInvalidSession
	}
	if revokedAt.Valid {
		if reason.String != "rotated" {
			return "", "", "", errInvalidSession
		}
		if now.Sub(time.Unix(revokedAt.Int64, 0)) > rotationGrace {
			// Ein längst ersetztes Token taucht wieder auf: Jemand hat eine Kopie.
			// Die Sitzung endet für alle, der echte Nutzer meldet sich neu an.
			log.Printf("Refresh token reuse detected for player %s, revoking session", playerID)
			if err := revokeSession(tx, sessionID, "reuse"); err != nil {
				return "", "", "", err
			}
			if err := tx.Commit(); err != nil {
				return "", "", "", err
			}
			closeSessionConnection(sessionID)
			return "", "", "", errInvalidSession
		}
	} else if _, err := tx.Exec(
		`UPDATE refresh_tokens SET revoked_at = $1, revoke_reason = 'rotated' WHERE token_hash = $2`,
		now.Unix(), hashToken(token),
	); err != nil {
		return "", "", "", err
	}

	newToken, err = insertRefreshToken(tx, playerID, sessionID)
	if err != nil {
		return "", "", "", err
	}
	return playerID, sessionID, newToken, tx.Commit()
}

// cleanUpRefreshTokens löscht abgelaufene Tokens, sofort und danach stündlich.
func cleanUpRefreshTokens() {
	for {
		if _, err := db.Exec(`DELETE FROM refresh_tokens WHERE expires_at <= $1`, time.Now().Unix()); err != nil {
			log.Printf("cleanUpRefreshTokens: %v", err)
		}
		time.Sleep(time.Hour)
	}
}
