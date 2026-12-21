package main

// Eigenes Profil: Bild, Farbschema und Gemini-Schlüssel. Die Handler stehen in
// avatars.go, theme.go und api_keys.go.
func profileRoutes(r router) {
	on(r, RequestSetAvatar, setAvatarHandler)
	on(r, RequestSetTheme, setThemeHandler)
	on(r, RequestSetAPIKey, setAPIKeyHandler)
	on(r, RequestShareAPIKey, shareAPIKeyHandler)
	on(r, RequestSetKeySaver, setKeySaverHandler)
}
