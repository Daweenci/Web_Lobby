# Web Lobby

[![CI](https://github.com/Daweenci/Web_Lobby/actions/workflows/ci.yml/badge.svg)](https://github.com/Daweenci/Web_Lobby/actions/workflows/ci.yml)

Echtzeit-Multiplayer-Lobby im Browser: Spieler registrieren sich, erstellen oder betreten Lobbys, chatten live, verwalten Freunde und können KI-Bots mit eigener Persönlichkeit in die Lobby holen.
Die gesamte Kommunikation nach dem Login läuft über eine einzige WebSocket-Verbindung mit einem selbst definierten, typisierten Nachrichtenprotokoll.

**Stack:** Go · WebSockets · JWT · PostgreSQL · React 19 · TypeScript · Zustand · Vite · Tailwind CSS · shadcn/ui · Google Gemini API

---

## Features

- **Accounts & Authentifizierung**: Registrierung und Login mit bcrypt-gehashten Passwörtern, Sitzung über ein kurzlebiges JWT (15 Minuten) und ein rotierendes Refresh-Token (14 Tage), beide in HttpOnly-Cookies. Neue Tabs und Reloads sind dadurch automatisch angemeldet
- **Lobbys in Echtzeit**: Öffentliche oder private Lobbys erstellen (optional mit Passwort und maximaler Spielerzahl), beitreten, verlassen. Die Lobby-Liste wird live an alle Clients gebroadcastet, Passwörter werden dabei nie mitgesendet
- **Lobby-Chat**: Nachrichten in Echtzeit inklusive Tipp-Indikator („… schreibt“)
- **Freundessystem**: Freundschaftsanfragen senden und annehmen, Freunde entfernen, Online-Status von Freunden live, Freunde in die eigene Lobby einladen (Einladungen umgehen das Lobby-Passwort), Einladungen ablehnen
- **KI-Bots**: Bots können einer Lobby beitreten und chatten dort wie echte Mitspieler. Jeder Bot hat eine Persönlichkeit aus verschiedenen Archetypen (z. B. Chill, Tryhard, Meme Lord, Coach, Newbie), in einer Lobby ist jeder Archetyp nur einmal vertreten. Über ein eigenes Menü lassen sich Bots auch individuell zusammenstellen
- **Eigener Gemini-Key**: Jeder Spieler hinterlegt seinen eigenen API-Key unter *Settings*. Eine Bot-Antwort läuft über den Key desjenigen, dessen Nachricht sie ausgelöst hat. Der Admin der Lobby kann stattdessen seinen Key für alle freigeben
- **Natürliches Chatverhalten der Bots**: Die Bots lesen den Chatverlauf, antworten über die Gemini-API mit Lese- und Tippverzögerung (inklusive Tipp-Indikator) und reagieren auch aufeinander. Ob ein weiterer Bot auf eine Bot-Nachricht eingeht, wird zufällig entschieden, damit nicht immer alle gleichzeitig antworten
- **Spielstart**: Der Host startet das Spiel, sobald alle bereit sind, oder bricht es ab

## Architektur

```
┌──────────────────────┐   HTTP: /login, /auth/*     ┌───────────────────────────────┐
│  React-Client        │ ──────────────────────────▶ │  Go-Server (net/http)         │
│  (Vite, TypeScript)  │                             │                               │
│                      │ ◀════ WebSocket /ws ══════▶ │  handlers ─ broadcasting      │
│  useWebSocket-Hook   │   JSON-Nachrichten mit      │  player/friends store         │
└──────────────────────┘   typisiertem "type"-Feld   │  Bot-Goroutines ─▶ Gemini API │
                                                     └──────────────┬────────────────┘
                                                                    │
                                                              ┌─────▼─────┐
                                                              │ Postgres  │
                                                              │  (WAL)    │
                                                              └───────────┘
```

- **Frontend-State**: Der gesamte Client-Zustand (Spieler, Lobbys, Freunde, Chats) liegt in einem zentralen Zustand-Store statt in verteilten React-States.
- **Nachrichtenprotokoll**: Jede Client-Aktion ist eine Request-Nachricht (`create_lobby`, `join_lobby`, `add_friend`, `invite_to_lobby`, `send_lobby_chat_message` …), der Server antwortet bzw. broadcastet passende Response-Typen (`lobby_updated`, `friend_online_status`, `lobby_chat_message` …). Alle Typen sind zentral in `structs.go` bzw. `client/src/structs.tsx` definiert.
- **Nebenläufigkeit**: Lobbys und verbundene Spieler liegen im Speicher und sind mit `sync.RWMutex` geschützt. Jeder Bot läuft als eigene Goroutine mit Nachrichten-Queue (Channel), damit langsame API-Aufrufe den Server nicht blockieren.
- **Gezielte Updates**: Wer ins Hauptmenü kommt, erhält einmal die ganze Lobby-Liste, danach nur noch die einzelne geänderte Lobby (`lobby_listed`, `lobby_unlisted`). Spieler in einer Lobby bekommen nur deren Änderungen. Wer mit dem Empfang nicht hinterherkommt, wird getrennt und holt sich beim Reconnect den aktuellen Stand.
- **Sitzungen**: Das Access-Token geht beim WebSocket-Handshake mit. Ist es abgelaufen, holt der Client über `/auth/refresh` ein neues und verbindet sich erneut. Jedes Refresh-Token gilt nur einmal, in der Datenbank liegt nur sein Hash. Taucht ein längst ersetztes wieder auf, endet die Sitzung. Client und API teilen sich eine Adresse (in der Entwicklung über den Vite-Proxy), der Server prüft zusätzlich den `Origin`-Header.
- **Reconnect**: Die Mitgliedschaft in einer Lobby hängt am Konto, nicht an der Verbindung. Nach einem Reload, in einem neuen Tab oder nach einem Abbruch übernimmt die neue Verbindung den alten Platz samt Chatverlauf. Meldet sich ein Spieler eine Minute lang nicht zurück, verlässt er die Lobby.
- **API-Keys**: Die Gemini-Keys liegen mit AES-256-GCM verschlüsselt in der Datenbank und werden nie an einen Client zurückgeschickt. Der Schlüssel wird aus `JWT_SECRET` abgeleitet. Ändert sich das Secret, müssen die Spieler ihren Key neu eintragen.
- **Lobbys überstehen Neustarts**: Der laufende Zustand liegt im Speicher, eine Kopie samt den letzten 100 Chatnachrichten in der Datenbank. Geschrieben wird im Hintergrund, keine Aktion wartet darauf. Nach einem Absturz lädt der Server die Lobbys, die Clients verbinden sich selbst neu und landen wieder auf ihrem Platz. Fällt die Datenbank kurz aus, wird später nachgeholt. An einer Datenbank darf immer nur ein Server gleichzeitig laufen.
- **Persistenz**: PostgreSQL für Spieler, Freundschaften, Sitzungen und API-Keys. Das Schema steht in `schema.sql` und nutzt Fremdschlüssel und `CHECK`-Constraints, z. B. für eine eindeutige Reihenfolge von Freundespaaren.

## Projektstruktur

```
.
├── main.go             # HTTP-Server, Routen, Graceful Shutdown
├── websocket.go        # WebSocket-Verbindungen, Nachrichten-Dispatch
├── handlers.go         # Lobby-, Freundes-, Einladungs- und Chat-Logik
├── lobby.go            # Lobby-Zustand, Mitgliedschaft, Einladungen
├── bot_vote.go         # Bots stimmen nach den Spielern für den Start
├── lobby_store.go      # Lobbys speichern und beim Start laden
├── *_test.go           # Tests über echte HTTP- und WebSocket-Verbindungen
├── broadcasting.go     # Broadcasts an Lobbys, Freunde und alle Clients
├── botPlayer.go        # KI-Bots (Gemini) als Goroutines
├── auth.go, jwt.go     # Registrierung, Login, Access-Token
├── session.go          # Cookies, Refresh-Tokens, Logout
├── api_keys.go         # Gemini-Keys der Spieler, Freigabe durch den Admin
├── db.go, schema.sql   # Postgres-Verbindung und Schema
├── compose.yaml        # Postgres für die Entwicklung
├── player_store.go     # Spieler-Datenzugriff
├── friends_store.go    # Freundschafts-Datenzugriff
├── game/               # Spiellogik (in Arbeit)
└── client/             # React-Frontend (Vite + TypeScript)
```

## Lokal starten

**Voraussetzungen:** Go 1.24+, Node.js 20+, Docker (oder ein eigenes PostgreSQL ab Version 13)

1. Datenbank starten (wird auch für `go test ./...` gebraucht):
   ```bash
   docker compose up -d
   ```
2. `.env` anlegen und `JWT_SECRET` auf einen langen Zufallswert setzen (z. B. `openssl rand -base64 48`):
   ```bash
   cp .env.example .env
   ```
3. Server starten:
   ```bash
   go run .
   # oder mit Live-Reload: air
   ```
4. Client starten:
   ```bash
   cd client
   npm install
   npm run dev
   ```

Für den Betrieb ohne Vite den Client mit `npm run build` bauen, der Go-Server liefert `client/dist` dann selbst aus. Hinter einem HTTPS-Proxy muss dieser den `Host`-Header durchreichen und `X-Forwarded-Proto: https` setzen, damit die Cookies `Secure` werden.

## Status

Lobby, Lobby-Chat, Freundessystem, Einladungen und KI-Bots inklusive eigener Bots sind funktionsfähig. In Arbeit sind private Chats zwischen Freunden (die Oberfläche steht, die Speicherung im Backend folgt), Bot-Freunde und das eigentliche Spiel (`game/`).
