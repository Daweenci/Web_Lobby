package main

import (
	"bytes"
	"fmt"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

var geminiCalls = make(chan string, 100) // Keys, mit denen Antworten erzeugt wurden

var busyLeft atomic.Int32 // so oft ist Gemini für "key-busy" noch überlastet

// fakeGemini kennt nur Keys, die mit "key-" beginnen. "key-empty" hat kein Guthaben.
func fakeGemini(w http.ResponseWriter, r *http.Request) {
	key := r.Header.Get("x-goog-api-key")
	generate := strings.HasSuffix(r.URL.Path, ":generateContent")
	switch {
	case !strings.HasPrefix(key, "key-"):
		w.WriteHeader(http.StatusBadRequest)
		fmt.Fprint(w, `{"error":{"message":"API key not valid"}}`)
	case generate && key == "key-empty":
		w.WriteHeader(http.StatusTooManyRequests)
		fmt.Fprint(w, `{"error":{"message":"quota exceeded"}}`)
	case generate && key == "key-busy" && busyLeft.Add(-1) >= 0:
		w.WriteHeader(http.StatusServiceUnavailable)
		fmt.Fprint(w, `{"error":{"message":"high demand"}}`)
	case generate:
		geminiCalls <- key
		fmt.Fprint(w, fakeScript(r, key))
	default:
		fmt.Fprint(w, `{"models":[]}`)
	}
}

func (c *client) setKey(key string) {
	c.t.Helper()
	c.send("set_api_key", message{"apiKey": key})
	if got := c.expect("api_key_status")["hasApiKey"]; got != (key != "") {
		c.t.Fatalf("hasApiKey = %v", got)
	}
}

func (c *client) addBot(lobbyID string) {
	c.t.Helper()
	c.send("add_bot_to_lobby", message{"lobbyID": lobbyID})
	c.expect("bot_joined")
}

func (c *client) share(lobbyID string, enabled bool) {
	c.t.Helper()
	c.send("share_api_key", message{"lobbyID": lobbyID, "enabled": enabled})
}

// expectPayer schreibt eine Nachricht und prüft, wessen Key die Antwort bezahlt.
func (c *client) expectPayer(lobbyID, key string) {
	c.t.Helper()
	c.send("send_lobby_chat_message", message{"lobbyID": lobbyID, "content": "hi"})
	select {
	case got := <-geminiCalls:
		if got != key {
			c.t.Errorf("answer was paid with %q, want %q", got, key)
		}
	case <-time.After(3 * time.Second):
		c.t.Errorf("no answer, want one paid with %q", key)
		return
	}
	for {
		if c.expect("lobby_chat_message")["isBot"] == true {
			return
		}
	}
}

// expectNoKey schreibt eine Nachricht, auf die mangels Key kein Bot antworten darf.
func (c *client) expectNoKey(lobbyID string) {
	c.t.Helper()
	c.send("send_lobby_chat_message", message{"lobbyID": lobbyID, "content": "hi"})
	c.expect("bot_key_missing")
	select {
	case key := <-geminiCalls:
		c.t.Errorf("bot answered with key %q", key)
	case <-time.After(1500 * time.Millisecond):
	}
}

func TestAPIKeyIsCheckedAndEncrypted(t *testing.T) {
	a := newUser(t)
	a.send("set_api_key", message{"apiKey": "falsch"})
	if msg := a.expect("api_key_status")["error"].(string); !strings.Contains(msg, "rejected") {
		t.Errorf("got %q", msg)
	}
	if getAPIKey(a.id) != "" {
		t.Error("invalid key was saved")
	}

	a.setKey("key-a")
	if got := getAPIKey(a.id); got != "key-a" {
		t.Errorf("got key %q", got)
	}
	var stored []byte
	db.QueryRow(`SELECT encrypted_key FROM api_keys WHERE player_id = $1`, a.id).Scan(&stored)
	if len(stored) == 0 || bytes.Contains(stored, []byte("key-a")) {
		t.Error("key is not stored encrypted")
	}

	// Der Eintrag eines anderen Kontos darf nicht lesbar sein
	b := newUser(t)
	db.Exec(`INSERT INTO api_keys (player_id, encrypted_key) VALUES ($1, $2)`, b.id, stored)
	if getAPIKey(b.id) != "" {
		t.Error("copied key is usable by another player")
	}

	a.setKey("key-neu")
	if got := getAPIKey(a.id); got != "key-neu" {
		t.Errorf("got key %q after replacing it", got)
	}
	a.send("set_api_key", message{"apiKey": "falsch"})
	a.expect("api_key_status")
	if got := getAPIKey(a.id); got != "key-neu" {
		t.Errorf("rejected key replaced the working one, got %q", got)
	}

	a.setKey("")
	if getAPIKey(a.id) != "" {
		t.Error("key was not removed")
	}
}

func TestSenderPaysUnlessAdminShares(t *testing.T) {
	admin, guest := newUser(t), newUser(t)
	id := admin.createLobby(3, "")
	guest.join(id, "")
	admin.addBot(id)

	admin.share(id, true)
	admin.expect("error") // noch kein Key hinterlegt
	admin.expectNoKey(id)

	admin.setKey("key-admin")
	admin.expectPayer(id, "key-admin")
	guest.expectNoKey(id)

	guest.share(id, true)
	guest.expect("error")
	guest.setKey("key-guest")
	guest.expectPayer(id, "key-guest")

	admin.share(id, true)
	time.Sleep(200 * time.Millisecond)
	guest.expectPayer(id, "key-admin")

	admin.share(id, false)
	time.Sleep(200 * time.Millisecond)
	guest.expectPayer(id, "key-guest")
}

func TestNewAdminDoesNotInheritSharing(t *testing.T) {
	admin, guest, third := newUser(t), newUser(t), newUser(t)
	id := admin.createLobby(4, "")
	guest.join(id, "")
	third.join(id, "")
	admin.addBot(id)
	admin.setKey("key-admin")
	guest.setKey("key-guest")
	admin.share(id, true)
	admin.send("leave_lobby", message{"lobbyID": id})
	admin.expect("lobby_left")

	s := lobbyState(t, id)
	if s["adminID"] != guest.id || s["shareAdminKey"] != false {
		t.Errorf("admin=%v share=%v", s["adminID"], s["shareAdminKey"])
	}
	third.expectNoKey(id)
}

func TestKeyOwnerSeesQuotaError(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	a.addBot(id)
	a.setKey("key-empty")
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "hi"})
	if msg := a.expect("error")["error"].(string); !strings.Contains(msg, "quota") {
		t.Errorf("got %q", msg)
	}
}
