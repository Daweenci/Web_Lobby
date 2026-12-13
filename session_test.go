package main

import (
	"net/http"
	"strings"
	"testing"
	"time"
)

// authPost ruft /auth/* mit dem Refresh-Cookie auf.
func authPost(t *testing.T, path string, refresh *http.Cookie) (int, cookies) {
	t.Helper()
	req, _ := http.NewRequest("POST", testServer.URL+path, nil)
	if refresh != nil {
		req.AddCookie(refresh)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	return resp.StatusCode, readCookies(resp)
}

// endGrace lässt die Schonfrist aller ersetzten Tokens ablaufen.
func endGrace(t *testing.T) {
	t.Helper()
	if _, err := db.Exec(`UPDATE refresh_tokens SET revoked_at = revoked_at - 60 WHERE revoke_reason = 'rotated'`); err != nil {
		t.Fatal(err)
	}
}

func TestSessionCookiesAreProtected(t *testing.T) {
	a := newUser(t)
	for name, path := range map[string]string{accessCookie: "/", refreshCookie: "/auth"} {
		c := a.jar[name]
		if c == nil {
			t.Fatalf("cookie %q missing", name)
		}
		if !c.HttpOnly || c.SameSite != http.SameSiteStrictMode || c.Path != path {
			t.Errorf("cookie %q is not protected: %v", name, c)
		}
	}
	var stored int
	db.QueryRow(`SELECT COUNT(*) FROM refresh_tokens WHERE token_hash = $1`, a.jar[refreshCookie].Value).Scan(&stored)
	if stored != 0 {
		t.Error("refresh token is stored in plain text")
	}
}

func TestHandshakeNeedsValidToken(t *testing.T) {
	a := newUser(t)
	defer func(ttl time.Duration) { accessTokenTTL = ttl }(accessTokenTTL)
	accessTokenTTL = -time.Second
	expired, _ := generateJWT(a.id, "x")
	for name, token := range map[string]string{"missing": "", "garbage": "kaputt", "expired": expired} {
		if _, status := handshake(token, nil); status != http.StatusUnauthorized {
			t.Errorf("%s token: status %d, want 401", name, status)
		}
	}
}

func TestForeignOriginIsRejected(t *testing.T) {
	a := newUser(t)
	foreign := http.Header{"Origin": {"https://evil.example"}}
	if _, status := handshake(a.jar[accessCookie].Value, foreign); status != http.StatusForbidden {
		t.Errorf("websocket from foreign origin: status %d, want 403", status)
	}
	own := http.Header{"Origin": {testServer.URL}}
	if conn, status := handshake(a.jar[accessCookie].Value, own); conn == nil {
		t.Errorf("websocket from own origin rejected with %d", status)
	} else {
		conn.Close()
	}
	req, _ := http.NewRequest("POST", testServer.URL+"/login", strings.NewReader("{}"))
	req.Header.Set("Origin", "https://evil.example")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusForbidden {
		t.Errorf("login from foreign origin: status %d, want 403", resp.StatusCode)
	}
}

func TestRefreshRotatesToken(t *testing.T) {
	a := newUser(t)
	status, jar := authPost(t, "/auth/refresh", a.jar[refreshCookie])
	if status != http.StatusNoContent || jar[refreshCookie].Value == a.jar[refreshCookie].Value {
		t.Fatalf("status %d, token was not replaced", status)
	}
	c := dial(t, jar)
	c.expect("welcome")

	// Zweiter Tab mit dem gerade ersetzten Token
	status, second := authPost(t, "/auth/refresh", a.jar[refreshCookie])
	if status != http.StatusNoContent {
		t.Fatalf("parallel refresh: status %d", status)
	}
	if status, _ := authPost(t, "/auth/refresh", second[refreshCookie]); status != http.StatusNoContent {
		t.Errorf("token of the second tab does not work: status %d", status)
	}
}

func TestStolenRefreshTokenEndsSession(t *testing.T) {
	a := newUser(t)
	_, jar := authPost(t, "/auth/refresh", a.jar[refreshCookie])
	endGrace(t)
	if status, _ := authPost(t, "/auth/refresh", a.jar[refreshCookie]); status != http.StatusUnauthorized {
		t.Errorf("old token accepted: status %d", status)
	}
	if status, _ := authPost(t, "/auth/refresh", jar[refreshCookie]); status != http.StatusUnauthorized {
		t.Errorf("session still alive after token reuse: status %d", status)
	}
	if _, status := handshake(jar[accessCookie].Value, nil); status != http.StatusUnauthorized {
		t.Errorf("access token still works after token reuse: status %d", status)
	}
	a.find("-", time.Second) // liest bis zum Verbindungsende
	if code := a.code.Load(); code != closeSessionEnded {
		t.Errorf("close code %d, want %d", code, closeSessionEnded)
	}
}

func TestExpiredRefreshToken(t *testing.T) {
	a := newUser(t)
	db.Exec(`UPDATE refresh_tokens SET expires_at = 1 WHERE player_id = $1`, a.id)
	if status, _ := authPost(t, "/auth/refresh", a.jar[refreshCookie]); status != http.StatusUnauthorized {
		t.Errorf("status %d, want 401", status)
	}
}

func TestLogoutEndsSession(t *testing.T) {
	a := newUser(t)
	_, _, other := post(t, "/login", a.name, "testpw")
	_, rotated := authPost(t, "/auth/refresh", a.jar[refreshCookie])

	status, cleared := authPost(t, "/auth/logout", rotated[refreshCookie])
	if status != http.StatusNoContent || cleared[accessCookie].MaxAge >= 0 || cleared[refreshCookie].MaxAge >= 0 {
		t.Errorf("status %d, cookies not cleared: %v", status, cleared)
	}
	a.find("-", time.Second)
	if code := a.code.Load(); code != closeSessionEnded {
		t.Errorf("close code %d, want %d", code, closeSessionEnded)
	}
	if _, status := handshake(a.jar[accessCookie].Value, nil); status != http.StatusUnauthorized {
		t.Errorf("access token works after logout: status %d", status)
	}
	for _, jar := range []cookies{a.jar, rotated} {
		if status, _ := authPost(t, "/auth/refresh", jar[refreshCookie]); status != http.StatusUnauthorized {
			t.Errorf("refresh works after logout: status %d", status)
		}
	}
	dial(t, other).expect("welcome") // andere Logins bleiben bestehen
}
