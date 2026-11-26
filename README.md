# Web Lobby

[![CI](https://github.com/Daweenci/Web_Lobby/actions/workflows/ci.yml/badge.svg)](https://github.com/Daweenci/Web_Lobby/actions/workflows/ci.yml)

Echtzeit-Multiplayer-Lobby im Browser: Spieler registrieren sich, erstellen oder betreten Lobbys, chatten live, verwalten Freunde und können KI-Bots mit eigener Persönlichkeit in die Lobby holen.
Die gesamte Kommunikation nach dem Login läuft über eine einzige WebSocket-Verbindung mit einem selbst definierten, typisierten Nachrichtenprotokoll.

**Stack:** Go · WebSockets · JWT · SQLite · React 19 · TypeScript · Zustand · Vite · Tailwind CSS · shadcn/ui · Google Gemini API

---

## Features

- **Accounts & Authentifizierung**: Registrierung und Login mit bcrypt-gehashten Passwörtern, Sitzung per JWT inklusive automatischem Login nach einem Reload
- **Lobbys in Echtzeit**: Öffentliche oder private Lobbys erstellen (optional mit Passwort und maximaler Spielerzahl), beitreten, verlassen. Die Lobby-Liste wird live an alle Clients gebroadcastet, Passwörter werden dabei nie mitgesendet
- **Lobby-Chat**: Nachrichten in Echtzeit inklusive Tipp-Indikator („… schreibt“)
- **Freundessystem**: Freundschaftsanfragen senden und annehmen, Freunde entfernen, Online-Status von Freunden live, Freunde in die eigene Lobby einladen (Einladungen umgehen das Lobby-Passwort), Einladungen ablehnen
- **KI-Bots**: Bots können einer Lobby beitreten und chatten dort wie echte Mitspieler. Jeder Bot hat eine Persönlichkeit aus verschiedenen Archetypen (z. B. Chill, Tryhard, Meme Lord, Coach, Newbie), in einer Lobby ist jeder Archetyp nur einmal vertreten. Über ein eigenes Menü lassen sich Bots auch individuell zusammenstellen
- **Natürliches Chatverhalten der Bots**: Die Bots lesen den Chatverlauf, antworten über die Gemini-API mit Lese- und Tippverzögerung (inklusive Tipp-Indikator) und reagieren auch aufeinander. Ob ein weiterer Bot auf eine Bot-Nachricht eingeht, wird zufällig entschieden, damit nicht immer alle gleichzeitig antworten
- **Spielstart**: Der Host startet das Spiel, sobald alle bereit sind, oder bricht es ab

## Architektur

```
┌──────────────────────┐   HTTP: /login, /register   ┌───────────────────────────────┐
│  React-Client        │ ──────────────────────────▶ │  Go-Server (net/http)         │
│  (Vite, TypeScript)  │                             │                               │
│                      │ ◀════ WebSocket /ws ══════▶ │  handlers ─ broadcasting      │
│  useWebSocket-Hook   │   JSON-Nachrichten mit      │  player/friends store         │
└──────────────────────┘   typisiertem "type"-Feld   │  Bot-Goroutines ─▶ Gemini API │
                                                     └──────────────┬────────────────┘
                                                                    │
                                                              ┌─────▼─────┐
                                                              │  SQLite   │
                                                              │  (WAL)    │
                                                              └───────────┘
```

- **Frontend-State**: Der gesamte Client-Zustand (Spieler, Lobbys, Freunde, Chats) liegt in einem zentralen Zustand-Store statt in verteilten React-States.
- **Nachrichtenprotokoll**: Jede Client-Aktion ist eine Request-Nachricht (`create_lobby`, `join_lobby`, `add_friend`, `invite_to_lobby`, `send_lobby_chat_message` …), der Server antwortet bzw. broadcastet passende Response-Typen (`lobby_updated`, `friend_online_status`, `lobby_chat_message` …). Alle Typen sind zentral in `structs.go` bzw. `client/src/structs.tsx` definiert.
- **Nebenläufigkeit**: Lobbys und verbundene Spieler liegen im Speicher und sind mit `sync.RWMutex` geschützt. Jeder Bot läuft als eigene Goroutine mit Nachrichten-Queue (Channel), damit langsame API-Aufrufe den Server nicht blockieren.
- **Persistenz**: SQLite im WAL-Modus für Spieler, Freundschaften, Freundschaftsanfragen und Nachrichten. Das Schema steht in `schema.sql` und nutzt Fremdschlüssel und `CHECK`-Constraints, z. B. für eine eindeutige Reihenfolge von Freundespaaren.

## Projektstruktur

```
.
├── main.go             # HTTP-Server, Routen, CORS, Graceful Shutdown
├── websocket.go        # WebSocket-Verbindungen, Nachrichten-Dispatch
├── handlers.go         # Lobby-, Freundes-, Einladungs- und Chat-Logik
├── broadcasting.go     # Broadcasts an Lobbys, Freunde und alle Clients
├── botPlayer.go        # KI-Bots (Gemini) als Goroutines
├── auth.go, jwt.go     # Registrierung, Login, Token
├── db.go, schema.sql   # SQLite-Setup und Schema
├── player_store.go     # Spieler-Datenzugriff
├── friends_store.go    # Freundschafts-Datenzugriff
├── game/               # Spiellogik (in Arbeit)
└── client/             # React-Frontend (Vite + TypeScript)
```

## Lokal starten

**Voraussetzungen:** Go 1.24+, Node.js 20+, ein C-Compiler für `go-sqlite3` (unter Windows z. B. MinGW)

1. Umgebungsvariablen anlegen und Werte eintragen (`JWT_SECRET` ist Pflicht, `GEMINI_API_KEY` nur für KI-Bots nötig):
   ```bash
   cp .env.example .env
   cp client/.env.example client/.env   # optional, Standard ist localhost:4000
   ```
2. Server starten:
   ```bash
   go run .
   # oder mit Live-Reload: air
   ```
3. Client starten:
   ```bash
   cd client
   npm install
   npm run dev
   ```

## Status

Lobby, Lobby-Chat, Freundessystem, Einladungen und KI-Bots inklusive eigener Bots sind funktionsfähig. In Arbeit sind private Chats zwischen Freunden (die Oberfläche steht, die Speicherung im Backend folgt), Bot-Freunde und das eigentliche Spiel (`game/`).
