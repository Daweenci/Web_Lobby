package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/gorilla/websocket"
)

// Die Tests laufen über echte HTTP- und WebSocket-Verbindungen gegen eine
// eigene, leere Postgres-Datenbank, die danach wieder gelöscht wird.

var testServer *httptest.Server

func TestMain(m *testing.M) {
	os.Exit(runTests(m))
}

func runTests(m *testing.M) int {
	os.Setenv("JWT_SECRET", "test-secret")

	dropDB := createTestDB()
	defer dropDB()
	if err := initDB(); err != nil {
		log.Fatal(err)
	}
	defer closeDB()
	go saveLobbiesLoop()

	reconnectGrace = time.Second
	maxChatHistory = 120
	lookDelay = func(int) time.Duration { return time.Second }
	planGap = 0
	startDelay = 100 * time.Millisecond
	minMatchPlayers = 99 // die Tests zum Spiel schalten es selbst ein
	botVoteDelay = func() time.Duration { return 100 * time.Millisecond }
	testServer = httptest.NewServer(newMux())
	defer testServer.Close()

	gemini := httptest.NewServer(http.HandlerFunc(fakeGemini))
	defer gemini.Close()
	geminiBaseURL = gemini.URL

	return m.Run()
}

// createTestDB legt eine leere Datenbank an und setzt DATABASE_URL darauf.
func createTestDB() (drop func()) {
	base := os.Getenv("TEST_DATABASE_URL")
	if base == "" {
		base = "postgres://weblobby:weblobby@localhost:5432/postgres?sslmode=disable"
	}
	admin, err := sql.Open("pgx", base)
	if err != nil {
		log.Fatal(err)
	}
	name := fmt.Sprintf("weblobby_test_%d", time.Now().UnixNano())
	if _, err := admin.Exec("CREATE DATABASE " + name); err != nil {
		log.Fatalf("Tests need a Postgres, start it with \"docker compose up -d\": %v", err)
	}
	u, err := url.Parse(base)
	if err != nil {
		log.Fatal(err)
	}
	u.Path = "/" + name
	os.Setenv("DATABASE_URL", u.String())
	return func() {
		if _, err := admin.Exec("DROP DATABASE " + name + " WITH (FORCE)"); err != nil {
			log.Print(err)
		}
		admin.Close()
	}
}

type message map[string]any

type client struct {
	t    *testing.T
	id   string
	name string
	conn *websocket.Conn
	jar  cookies
	in   chan message // wird geschlossen, sobald die Verbindung weg ist
	code atomic.Int64 // Close-Code der Verbindung
}

var userCounter atomic.Int64

// cookies sind die Cookies, die der Server gesetzt hat.
type cookies map[string]*http.Cookie

func readCookies(resp *http.Response) cookies {
	jar := cookies{}
	for _, c := range resp.Cookies() {
		jar[c.Name] = c
	}
	return jar
}

func post(t *testing.T, path, name, password string) (int, AuthResponse, cookies) {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"name": name, "password": password})
	resp, err := http.Post(testServer.URL+path, "application/json", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var res AuthResponse
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		t.Fatal(err)
	}
	return resp.StatusCode, res, readCookies(resp)
}

func handshake(token string, header http.Header) (*websocket.Conn, int) {
	if header == nil {
		header = http.Header{}
	}
	if token != "" {
		header.Set("Cookie", accessCookie+"="+token)
	}
	conn, resp, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(testServer.URL, "http")+"/ws", header)
	if err != nil && resp == nil {
		return nil, 0
	}
	return conn, resp.StatusCode
}

func dial(t *testing.T, jar cookies) *client {
	t.Helper()
	conn, status := handshake(jar[accessCookie].Value, nil)
	if conn == nil {
		t.Fatalf("handshake failed with status %d", status)
	}
	c := &client{t: t, jar: jar, conn: conn, in: make(chan message, 1000)}
	t.Cleanup(func() { conn.Close() })
	go func() {
		defer close(c.in)
		for {
			var m message
			if err := conn.ReadJSON(&m); err != nil {
				if ce, ok := err.(*websocket.CloseError); ok {
					c.code.Store(int64(ce.Code))
				}
				return
			}
			c.in <- m
		}
	}()
	return c
}

func newUser(t *testing.T) *client {
	t.Helper()
	name := fmt.Sprintf("user%d", userCounter.Add(1))
	_, _, jar := post(t, "/register", name, "testpw")
	c := dial(t, jar)
	c.id = c.expect("welcome")["player"].(map[string]any)["id"].(string)
	c.name = name
	return c
}

func (c *client) send(msgType string, fields message) {
	c.t.Helper()
	m := message{"type": msgType}
	for k, v := range fields {
		m[k] = v
	}
	if err := c.conn.WriteJSON(m); err != nil {
		c.t.Fatalf("%s: send %s: %v", c.name, msgType, err)
	}
}

// find liefert die nächste Nachricht des Typs oder nil nach Ablauf der Zeit.
func (c *client) find(msgType string, timeout time.Duration) message {
	deadline := time.After(timeout)
	for {
		select {
		case m, ok := <-c.in:
			if !ok {
				return nil
			}
			if m["type"] == msgType {
				return m
			}
		case <-deadline:
			return nil
		}
	}
}

func (c *client) expect(msgType string) message {
	c.t.Helper()
	m := c.find(msgType, 3*time.Second)
	if m == nil {
		c.t.Fatalf("%s: no %q message received", c.name, msgType)
	}
	return m
}

func (c *client) expectNone(msgType string) {
	c.t.Helper()
	if m := c.find(msgType, 300*time.Millisecond); m != nil {
		c.t.Fatalf("%s: unexpected message %v", c.name, m)
	}
}

// expectAlive prüft, dass der Server die Verbindung noch bedient.
func (c *client) expectAlive() {
	c.t.Helper()
	c.send("ping_unknown_type", nil)
	if c.find("error", 3*time.Second) == nil {
		c.t.Fatalf("%s: connection is dead", c.name)
	}
}

func (c *client) createLobby(maxPlayers int, password string) string {
	c.t.Helper()
	c.send("create_lobby", message{
		"lobbyName": "lobby of " + c.name, "maxPlayers": maxPlayers,
		"isPrivate": password != "", "password": password,
	})
	return c.expect("lobby_created")["lobby"].(map[string]any)["id"].(string)
}

func (c *client) join(lobbyID, password string) {
	c.t.Helper()
	c.send("join_lobby", message{"lobbyID": lobbyID, "password": password})
	c.expect("join_lobby_successful")
}

func befriend(a, b *client) {
	a.t.Helper()
	a.send("add_friend", message{"friendName": b.name})
	b.expect("friend_request_received")
	b.send("accept_friend_request", message{"friendID": a.id, "acceptRequest": true})
	a.expect("friend_request_accepted")
	b.expect("friends_list")
}

// lobbyState fragt den Zustand so ab, wie ihn ein neuer Client sehen würde.
func lobbyState(t *testing.T, lobbyID string) map[string]any {
	t.Helper()
	time.Sleep(200 * time.Millisecond)
	for _, l := range getLobbiesList() {
		if l.ID == lobbyID {
			raw, _ := json.Marshal(l)
			var m map[string]any
			json.Unmarshal(raw, &m)
			return m
		}
	}
	return nil
}

func count(v any) int {
	list, _ := v.([]any)
	return len(list)
}

func TestMaxPlayersIsValidated(t *testing.T) {
	for _, n := range []int{-5, 0, 1, 5, 9999} {
		a := newUser(t)
		a.send("create_lobby", message{"lobbyName": "x", "maxPlayers": n})
		if m := a.find("lobby_created", 300*time.Millisecond); m != nil {
			t.Errorf("maxPlayers=%d accepted, server stored %v", n, m["lobby"].(map[string]any)["maxPlayers"])
		}
	}
	for _, n := range []int{2, 3, 4} {
		newUser(t).createLobby(n, "")
	}
}

func TestPrivateLobbyNeedsPassword(t *testing.T) {
	a := newUser(t)
	a.send("create_lobby", message{"lobbyName": "x", "maxPlayers": 2, "isPrivate": true, "password": ""})
	a.expectNone("lobby_created")
}

func TestCreatedLobbyHasEmptyListsNotNull(t *testing.T) {
	a := newUser(t)
	a.send("create_lobby", message{"lobbyName": "x", "maxPlayers": 2})
	lobby := a.expect("lobby_created")["lobby"].(map[string]any)
	if lobby["bots"] == nil || lobby["gameStart"] == nil {
		t.Errorf("client spreads these lists, got bots=%v gameStart=%v", lobby["bots"], lobby["gameStart"])
	}
}

func TestRemovingBotsAfterChatDoesNotCrash(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(4, "")
	var bots []string
	for range 2 {
		a.send("add_bot_to_lobby", message{"lobbyID": id})
		bots = append(bots, a.expect("bot_joined")["bot"].(map[string]any)["id"].(string))
	}
	a.send("send_lobby_chat_message", message{"lobbyID": id, "content": "hi"})
	a.expect("lobby_chat_message")
	for _, b := range bots {
		a.send("remove_bot_from_lobby", message{"lobbyID": id, "botID": b})
		a.expect("bot_left")
	}
	time.Sleep(3 * time.Second)
	a.expectAlive()
}

func TestRemoveOfflineFriend(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	b.conn.Close()
	a.expect("friend_online_status")
	a.send("remove_friend", message{"friendID": b.id})
	a.expect("friend_removed")
	a.expectAlive()
}

func TestRemoveOnlineFriend(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	a.send("remove_friend", message{"friendID": b.id})
	a.expect("friend_removed")
	if n := count(b.expect("friends_list")["friendsList"]); n != 0 {
		t.Errorf("b still has %d friends", n)
	}
}

func TestSelfInviteDoesNotBypassPassword(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(3, "geheim")
	b.send("invite_to_lobby", message{"lobbyID": id, "friendID": b.id})
	b.send("join_lobby", message{"lobbyID": id, "password": ""})
	b.expectNone("join_lobby_successful")
}

func TestOutsiderCannotInviteFriend(t *testing.T) {
	a, b, c := newUser(t), newUser(t), newUser(t)
	befriend(b, c)
	id := a.createLobby(3, "geheim")
	b.send("invite_to_lobby", message{"lobbyID": id, "friendID": c.id})
	c.expectNone("invite_received")
}

func TestInvitedFriendJoinsWithoutPassword(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	id := a.createLobby(3, "geheim")
	a.send("invite_to_lobby", message{"lobbyID": id, "friendID": b.id})
	b.expect("invite_received")
	b.join(id, "")
}

func TestJoinWithPassword(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "geheim")
	b.send("join_lobby", message{"lobbyID": id, "password": "falsch"})
	b.expect("join_lobby_failed")
	b.join(id, "geheim")
}

func TestOutsiderCannotControlLobby(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(4, "")
	a.send("add_bot_to_lobby", message{"lobbyID": id})
	bot := a.expect("bot_joined")["bot"].(map[string]any)["id"]

	b.send("start_game", message{"lobbyID": id})
	b.send("add_bot_to_lobby", message{"lobbyID": id})
	b.send("create_custom_bot", message{"lobbyId": id, "archetypeId": "chill"})
	if s := lobbyState(t, id); count(s["gameStart"]) != 0 || count(s["bots"]) != 1 {
		t.Errorf("outsider changed the lobby: ready=%d bots=%d", count(s["gameStart"]), count(s["bots"]))
	}
	b.send("remove_bot_from_lobby", message{"lobbyID": id, "botID": bot})
	if s := lobbyState(t, id); count(s["bots"]) == 0 {
		t.Error("outsider removed a bot")
	}
}

func TestCustomBot(t *testing.T) {
	a := newUser(t)
	id := a.createLobby(2, "")
	a.send("create_custom_bot", message{"lobbyId": id, "archetypeId": "gibtsnicht"})
	a.expect("bot_creation_failed")
	a.send("create_custom_bot", message{"lobbyId": id, "archetypeId": "chill", "energy": 3})
	a.expect("bot_joined")
	a.send("create_custom_bot", message{"lobbyId": id, "archetypeId": "chill", "energy": 3})
	if msg := a.expect("bot_creation_failed")["message"]; msg != "Lobby is full" {
		t.Errorf("got %q", msg)
	}
}

func TestFailedJoinKeepsCurrentLobby(t *testing.T) {
	a, b := newUser(t), newUser(t)
	locked := a.createLobby(2, "geheim")
	own := b.createLobby(2, "")
	b.send("join_lobby", message{"lobbyID": locked, "password": "falsch"})
	b.expect("join_lobby_failed")
	if lobbyState(t, own) == nil {
		t.Error("failed join removed the player from the current lobby")
	}
}

func TestPlayerIsOnlyInOneLobby(t *testing.T) {
	a, b := newUser(t), newUser(t)
	first := a.createLobby(2, "")
	second := b.createLobby(2, "")
	a.join(second, "")
	if lobbyState(t, first) != nil {
		t.Error("empty lobby still exists after joining another one")
	}
	a.createLobby(2, "")
	if s := lobbyState(t, second); count(s["players"]) != 1 {
		t.Errorf("player still in old lobby after creating a new one: %d players", count(s["players"]))
	}
}

func TestDisconnectClearsReadyState(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "")
	b.join(id, "")
	b.send("start_game", message{"lobbyID": id})
	time.Sleep(100 * time.Millisecond)
	b.conn.Close()
	s := lobbyState(t, id)
	if count(s["players"]) != 2 || count(s["gameStart"]) != 0 {
		t.Fatalf("players=%d ready=%d, want 2 and 0", count(s["players"]), count(s["gameStart"]))
	}
	if s["players"].([]any)[1].(map[string]any)["connected"] != false {
		t.Error("disconnected player is still shown as connected")
	}
}

func TestMutualFriendRequests(t *testing.T) {
	a, b := newUser(t), newUser(t)
	a.send("add_friend", message{"friendName": b.name})
	b.expect("friend_request_received")
	b.send("add_friend", message{"friendName": a.name})
	time.Sleep(200 * time.Millisecond)
	b.send("accept_friend_request", message{"friendID": a.id, "acceptRequest": true})
	time.Sleep(200 * time.Millisecond)
	if !areFriends(a.id, b.id) {
		t.Error("not friends")
	}
	if n := len(getPendingFriendRequests(a.id)) + len(getPendingFriendRequests(b.id)); n != 0 {
		t.Errorf("%d requests still pending between friends", n)
	}
}

func TestDuplicateUsernameMessage(t *testing.T) {
	a := newUser(t)
	status, res, _ := post(t, "/register", a.name, "x")
	if status < 400 || strings.Contains(res.Message, "constraint") {
		t.Errorf("status %d, raw database error shown to user: %q", status, res.Message)
	}
}

func TestEmptyJWTSecretIsRejected(t *testing.T) {
	t.Setenv("JWT_SECRET", "")
	forged, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"playerID": "victim", "sessionID": "x", "exp": time.Now().Add(time.Hour).Unix(),
	}).SignedString([]byte(""))
	if err != nil {
		t.Fatal(err)
	}
	if claims, err := parseJWT(forged); err == nil {
		t.Errorf("forged token accepted for player %q", claims.PlayerID)
	}
}

func TestSecondLoginReplacesFirst(t *testing.T) {
	a := newUser(t)
	a.createLobby(2, "")
	_, _, jar := post(t, "/login", a.name, "testpw")
	second := dial(t, jar)
	second.expect("welcome")
	a.find("-", time.Second) // liest bis zum Verbindungsende
	if code := a.code.Load(); code != 1008 {
		t.Errorf("first connection close code %d, want 1008", code)
	}
	second.createLobby(2, "")
	second.expectAlive()
}

func TestLeaveLobby(t *testing.T) {
	a, b := newUser(t), newUser(t)
	id := a.createLobby(2, "")
	b.join(id, "")
	a.send("leave_lobby", message{"lobbyID": id})
	a.expect("lobby_left")
	if s := lobbyState(t, id); count(s["players"]) != 1 {
		t.Errorf("%d players, want 1", count(s["players"]))
	}
	b.send("leave_lobby", message{"lobbyID": id})
	b.expect("lobby_left")
	if lobbyState(t, id) != nil {
		t.Error("empty lobby was not deleted")
	}
}
