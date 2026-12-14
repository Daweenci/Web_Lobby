package main

import (
	"bytes"
	"image"
	"image/jpeg"
	"image/png"
	"net/http"
	"os"
	"slices"
	"strings"
	"testing"
)

func pngOf(t *testing.T, width, height int) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, width, height))); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func (c *client) upload(body []byte) int {
	c.t.Helper()
	req, _ := http.NewRequest("POST", testServer.URL+"/pictures", bytes.NewReader(body))
	if c.jar != nil {
		req.AddCookie(c.jar[accessCookie])
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	resp.Body.Close()
	return resp.StatusCode
}

func getPicture(t *testing.T, path string) *http.Response {
	t.Helper()
	resp, err := http.Get(testServer.URL + path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { resp.Body.Close() })
	return resp
}

func firstAvatar(list any) any {
	return list.([]any)[0].(map[string]any)["avatar"]
}

// Server und Client müssen dieselben Bilder kennen.
func TestPresetsMatchClientFiles(t *testing.T) {
	entries, err := os.ReadDir("client/public/avatars")
	if err != nil {
		t.Fatal(err)
	}
	var files []string
	for _, e := range entries {
		name := strings.TrimSuffix(e.Name(), ".svg")
		if !strings.HasPrefix(name, "bot-") {
			files = append(files, name)
		}
	}
	if !slices.Equal(files, avatarPresets) {
		t.Fatalf("files %v, server knows %v", files, avatarPresets)
	}
}

func TestChosenAvatarIsShownToOthers(t *testing.T) {
	a, friend, menu := newUser(t), newUser(t), newUser(t)
	befriend(a, friend)
	lobbyID := a.createLobby(2, "")
	menu.listed("lobby_listed", lobbyID)

	a.send("set_avatar", message{"avatar": "ninja"})
	for _, c := range []*client{a, friend} {
		if m := c.expect("avatar_changed"); m["playerID"] != a.id || m["avatar"] != "ninja" {
			t.Fatalf("unexpected message %v", m)
		}
	}
	if m := a.expect("lobby_updated")["lobby"].(map[string]any); firstAvatar(m["players"]) != "ninja" {
		t.Fatalf("lobby still shows %v", m["players"])
	}
	if m := menu.listed("lobby_listed", lobbyID); firstAvatar(m["players"]) != "ninja" {
		t.Fatalf("menu still shows %v", m["players"])
	}

	if _, welcome := friend.reconnect(); firstAvatar(welcome["friendsList"]) != "ninja" {
		t.Fatalf("friends list shows %v", welcome["friendsList"])
	}
	restart(t, lobbyID, a)
	if got := firstAvatar(lobbyState(t, lobbyID)["players"]); got != "ninja" {
		t.Fatalf("avatar after restart is %v", got)
	}
}

func TestUnknownAvatarIsRejected(t *testing.T) {
	a, b := newUser(t), newUser(t)
	if status := b.upload(pngOf(t, 8, 8)); status != http.StatusNoContent {
		t.Fatalf("upload: status %d", status)
	}
	foreign := b.expect("avatar_changed")["avatar"]
	for _, avatar := range []any{"", "../x", "https://example.com/a.png", foreign} {
		a.send("set_avatar", message{"avatar": avatar})
		a.expect("error")
	}
}

func TestUploadReplacesPicture(t *testing.T) {
	a := newUser(t)
	a.upload(pngOf(t, 256, 256))
	first := a.expect("avatar_changed")["avatar"].(string)

	resp := getPicture(t, first)
	if resp.StatusCode != http.StatusOK || resp.Header.Get("Content-Type") != "image/jpeg" {
		t.Fatalf("status %d, type %q", resp.StatusCode, resp.Header.Get("Content-Type"))
	}
	if _, err := jpeg.Decode(resp.Body); err != nil {
		t.Fatal(err)
	}

	a.upload(pngOf(t, 100, 100))
	second := a.expect("avatar_changed")["avatar"].(string)
	if first == second {
		t.Fatal("new picture has the same address")
	}
	if status := getPicture(t, first).StatusCode; status != http.StatusNotFound {
		t.Fatalf("old picture still answers with %d", status)
	}

	// Das eigene Bild bleibt liegen, wenn man zwischendurch ein anderes wählt
	a.send("set_avatar", message{"avatar": "skull"})
	a.expect("avatar_changed")
	a, welcome := a.reconnect()
	if welcome["ownPicture"] != second || welcome["player"].(map[string]any)["avatar"] != "skull" {
		t.Fatalf("welcome: own %v, player %v", welcome["ownPicture"], welcome["player"])
	}
	a.send("set_avatar", message{"avatar": second})
	if got := a.expect("avatar_changed")["avatar"]; got != second {
		t.Fatalf("avatar is %v", got)
	}
}

func TestBadUploadsAreRejected(t *testing.T) {
	a := newUser(t)
	for name, tc := range map[string]struct {
		body []byte
		want int
	}{
		"svg":        {[]byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`), http.StatusBadRequest},
		"broken":     {pngOf(t, 64, 64)[:60], http.StatusBadRequest},
		"dimensions": {pngOf(t, maxPictureSide+1, 8), http.StatusBadRequest},
		"size":       {make([]byte, maxPictureBytes+1), http.StatusRequestEntityTooLarge},
	} {
		if got := a.upload(tc.body); got != tc.want {
			t.Errorf("%s: status %d, want %d", name, got, tc.want)
		}
	}
	a.expectNone("avatar_changed")

	if got := (&client{t: t}).upload(pngOf(t, 8, 8)); got != http.StatusUnauthorized {
		t.Errorf("without login: status %d", got)
	}
}

func TestBotsGetFirstFreeColour(t *testing.T) {
	green, blue := &Bot{Avatar: "bot-green"}, &Bot{Avatar: "bot-blue"}
	for _, c := range []struct {
		bots []*Bot
		want string
	}{
		{nil, "bot-green"},
		{[]*Bot{green}, "bot-blue"},
		{[]*Bot{green, blue}, "bot-yellow"},
		{[]*Bot{blue}, "bot-green"}, // der grüne wurde entfernt
	} {
		if got := freeBotAvatar(c.bots); got != c.want {
			t.Errorf("got %q, want %q", got, c.want)
		}
	}
}
