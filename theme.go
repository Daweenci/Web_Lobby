package main

import (
	"log"
	"regexp"
)

// Welche Farbschemata es gibt, weiß nur der Client (client/src/themes.css). Ein
// unbekanntes ersetzt er durch das normale, hier zählt deshalb nur die Form.
var (
	themeName   = regexp.MustCompile(`^[a-z]{1,20}$`)
	accentColor = regexp.MustCompile(`^#[0-9a-f]{6}$`)
)

// getTheme liefert leere Werte, solange der Spieler nichts gewählt hat.
func getTheme(playerID string) (theme ThemeDTO) {
	err := db.QueryRow(`SELECT theme, accent_color FROM players WHERE id = $1`, playerID).Scan(&theme.Name, &theme.Accent)
	if err != nil {
		log.Printf("getTheme: %v", err)
	}
	return theme
}

// setThemeHandler antwortet nur bei Fehlern, der Client zeigt die Farben schon.
func setThemeHandler(player *Player, msg SetThemeRequest) {
	if !themeName.MatchString(msg.Theme.Name) || !accentColor.MatchString(msg.Theme.Accent) {
		sendCodeError(player, CodeUnknownTheme, "Unknown color scheme", nil)
		return
	}
	if _, err := db.Exec(
		`UPDATE players SET theme = $1, accent_color = $2 WHERE id = $3`,
		msg.Theme.Name, msg.Theme.Accent, player.ID,
	); err != nil {
		log.Printf("setThemeHandler: %v", err)
		sendCodeError(player, CodeSaveThemeFailed, "Could not save the color scheme", nil)
	}
}
