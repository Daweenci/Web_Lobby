package main

import "testing"

func TestThemeIsSavedWithTheAccount(t *testing.T) {
	a := newUser(t)
	a.send("set_theme", message{"theme": message{"name": "midnight", "accent": "#5b9df5"}})

	// Ungültiges ändert nichts. Die Antwort zeigt auch, dass die erste Nachricht durch ist
	for _, bad := range []message{
		{"name": "midnight", "accent": "red"},
		{"name": "x;}", "accent": "#5b9df5"},
		{"name": "", "accent": "#5b9df5"},
	} {
		a.send("set_theme", message{"theme": bad})
		a.expect("error")
	}

	_, welcome := a.reconnect()
	theme := welcome["theme"].(map[string]any)
	if theme["name"] != "midnight" || theme["accent"] != "#5b9df5" {
		t.Fatalf("got theme %v", theme)
	}
}
