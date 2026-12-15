# Web Lobby

[![CI](https://github.com/Daweenci/Web_Lobby/actions/workflows/ci.yml/badge.svg)](https://github.com/Daweenci/Web_Lobby/actions/workflows/ci.yml)

Echtzeit-Multiplayer-Lobby im Browser: Spieler registrieren sich, erstellen oder betreten Lobbys, chatten live, verwalten Freunde und können KI-Bots mit eigener Persönlichkeit in die Lobby holen.
Die gesamte Kommunikation nach dem Login läuft über eine einzige WebSocket-Verbindung mit einem selbst definierten, typisierten Nachrichtenprotokoll.

**Stack:** Go · WebSockets · JWT · PostgreSQL · React 19 · TypeScript · Zustand · Vite · Tailwind CSS · shadcn/ui · Google Gemini API

---

## Features

- **Accounts & Authentifizierung**: Registrierung und Login mit bcrypt-gehashten Passwörtern, Sitzung über ein kurzlebiges JWT (15 Minuten) und ein rotierendes Refresh-Token (14 Tage), beide in HttpOnly-Cookies. Neue Tabs und Reloads sind dadurch automatisch angemeldet
- **Lobbys in Echtzeit**: Öffentliche oder private Lobbys erstellen (optional mit Passwort und maximaler Spielerzahl), beitreten, verlassen. Die Lobby-Liste wird live an alle Clients gebroadcastet, Passwörter werden dabei nie mitgesendet
- **Lobby verwalten**: Der Admin kann Name, Passwort, Plätze und Sichtbarkeit auch nachträglich ändern, Spieler entfernen und seine Rolle an einen Mitspieler weitergeben
- **Lobby-Chat**: Nachrichten in Echtzeit inklusive Tipp-Indikator („… schreibt“)
- **Spielauswahl**: Der Admin wählt vor dem Start das Spiel aus, alle anderen sehen es mit Bild in der Lobby. Die Liste steht in `games.go` und `client/src/games.ts`, bisher gibt es ein Spiel
- **Spiel**: Card Ludo, also Mensch ärgere dich nicht in Echtzeit mit Karten statt Würfel für 2 bis 4 Spieler. Alle spielen gleichzeitig, Zahlenkarten bewegen Figuren, eine Figur steht von Anfang an draußen, die anderen kommen mit einer 6 aufs Startfeld. Aktionskarten wie Stop, Shield, Springboard oder Echo kommen dazu. Bots spielen mit und übernehmen den Platz, wenn jemand geht. Regeln und Zeiten stehen in `game/rules.go`
- **Freundessystem**: Freundschaftsanfragen senden und annehmen, Freunde entfernen, Online-Status von Freunden live, Freunde in die eigene Lobby einladen (Einladungen umgehen das Lobby-Passwort), Einladungen ablehnen
- **Private Chats**: Freunde schreiben sich auch dann, wenn der andere offline ist. Ungelesene Nachrichten zeigt ein Zähler, tippt der andere gerade, ist das zu sehen, gespeichert werden die letzten 100 pro Chat
- **KI-Bots**: Bots können einer Lobby beitreten und chatten dort wie echte Mitspieler. Jeder Bot hat eine Persönlichkeit aus verschiedenen Archetypen (z. B. Chill, Tryhard, Meme Lord, Coach, Newbie), in einer Lobby ist jeder Archetyp nur einmal vertreten. Über ein eigenes Menü lassen sich Bots auch individuell zusammenstellen, die Archetypen dienen dabei als Vorlagen
- **Profilbilder**: Zwölf mitgelieferte Motive oder ein eigenes Bild. Ein neues eigenes Bild ersetzt das vorherige und erscheint sofort bei Freunden, in der Lobby und im Hauptmenü
- **Farben**: 15 Farbschemata und eine frei wählbare Akzentfarbe, am Konto gespeichert
- **Eigener Gemini-Key**: Jeder Spieler hinterlegt seinen eigenen API-Key unter *Settings*. Eine Bot-Antwort läuft über den Key desjenigen, dessen Nachricht sie ausgelöst hat. Haben mehrere kurz nacheinander geschrieben, zählt der Letzte mit Key. Der Admin der Lobby kann stattdessen seinen Key für alle freigeben
- **Natürliches Chatverhalten der Bots**: Die Bots kennen den ganzen Chat und verstehen, wer gemeint ist. Wer angesprochen wird, antwortet. Bei offenen Nachrichten antwortet, wer gerade Lust hat, je nach Energy und danach, wer zuletzt viel geredet hat. Sie schauen unterschiedlich schnell in den Chat, tippen in menschlichem Tempo, gehen aufeinander ein und brechen ab, wenn ein Spieler dazwischenschreibt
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
- **Nebenläufigkeit**: Lobbys und verbundene Spieler liegen im Speicher und sind mit `sync.RWMutex` geschützt. Die Bots laufen in eigenen Goroutines, damit langsame API-Aufrufe den Server nicht blockieren.
- **Bot-Gespräche**: Jede Lobby hat einen Regisseur (`bot_chat.go`). Er sammelt neue Nachrichten und holt mit einer einzigen Gemini-Anfrage das Skript für alle Bots, als JSON nach festem Schema (`bot_script.go`). Vorher würfelt der Server, welcher Bot Lust zu reden hat, in welcher Reihenfolge sie hinschauen und ob es ein Nachspiel gibt (`bot_mood.go`). Gemini bestimmt, wer gemeint ist und wer was sagt, das Tempo bestimmt der Server. Pro Lobby läuft immer nur eine Anfrage, höchstens zehn pro Minute, auch wenn jemand spammt.
- **Gezielte Updates**: Wer ins Hauptmenü kommt, erhält einmal die ganze Lobby-Liste, danach nur noch die einzelne geänderte Lobby (`lobby_listed`, `lobby_unlisted`). Spieler in einer Lobby bekommen nur deren Änderungen. Wer mit dem Empfang nicht hinterherkommt, wird getrennt und holt sich beim Reconnect den aktuellen Stand.
- **Sitzungen**: Das Access-Token geht beim WebSocket-Handshake mit. Ist es abgelaufen, holt der Client über `/auth/refresh` ein neues und verbindet sich erneut. Jedes Refresh-Token gilt nur einmal, in der Datenbank liegt nur sein Hash. Taucht ein längst ersetztes wieder auf, endet die Sitzung. Client und API teilen sich eine Adresse (in der Entwicklung über den Vite-Proxy), der Server prüft zusätzlich den `Origin`-Header.
- **Reconnect**: Die Mitgliedschaft in einer Lobby hängt am Konto, nicht an der Verbindung. Nach einem Reload, in einem neuen Tab oder nach einem Abbruch übernimmt die neue Verbindung den alten Platz samt Chatverlauf. Meldet sich ein Spieler eine Minute lang nicht zurück, verlässt er die Lobby.
- **API-Keys**: Die Gemini-Keys liegen mit AES-256-GCM verschlüsselt in der Datenbank und werden nie an einen Client zurückgeschickt. Der Schlüssel wird aus `JWT_SECRET` abgeleitet. Ändert sich das Secret, müssen die Spieler ihren Key neu eintragen.
- **Profilbilder**: Die Motive sind Dateien des Clients (`client/public/avatars`), in der Datenbank steht nur der Name. Eigene Bilder schneidet der Spieler im Client zu, der verkleinert sie auf 256×256 Pixel, der Server prüft Größe und Format (`POST /pictures`), speichert sie neu als JPEG in der Datenbank und liefert sie unter `/pictures/<id>` aus. Jedes neue Bild bekommt eine neue Adresse, deshalb darf der Browser es dauerhaft cachen.
- **Lobbys überstehen Neustarts**: Der laufende Zustand liegt im Speicher, eine Kopie samt Chat (bis zu 5000 Nachrichten) in der Datenbank. Geschrieben wird im Hintergrund, keine Aktion wartet darauf. Nach einem Absturz lädt der Server die Lobbys, die Clients verbinden sich selbst neu und landen wieder auf ihrem Platz. Fällt die Datenbank kurz aus, wird später nachgeholt. An einer Datenbank darf immer nur ein Server gleichzeitig laufen.
- **Persistenz**: PostgreSQL für Spieler, Freundschaften, private Chats, Sitzungen, API-Keys und eigene Profilbilder. Das Schema steht in `schema.sql` und nutzt Fremdschlüssel und `CHECK`-Constraints, z. B. für eine eindeutige Reihenfolge von Freundespaaren.

## Projektstruktur

```
.
├── main.go             # HTTP-Server, Routen, Graceful Shutdown
├── websocket.go        # WebSocket-Verbindungen, Nachrichten-Dispatch
├── handlers.go         # Lobby-, Freundes-, Einladungs- und Chat-Logik
├── lobby.go            # Lobby-Zustand, Mitgliedschaft, Einladungen
├── lobby_admin.go      # Einstellungen, Entfernen, Admin-Rolle weitergeben
├── private_chat.go     # Private Chats zwischen Freunden
├── bot_vote.go         # Bots stimmen nach den Spielern für den Start
├── games.go            # Spiele, die der Admin in der Lobby auswählen kann
├── lobby_store.go      # Lobbys speichern und beim Start laden
├── *_test.go           # Tests über echte HTTP- und WebSocket-Verbindungen
├── broadcasting.go     # Broadcasts an Lobbys, Freunde und alle Clients
├── botPlayer.go        # KI-Bots: Persönlichkeiten, Gemini-Zugriff
├── bot_chat.go         # Regisseur: wann die Bots schreiben, Unterbrechen, Spam-Schutz
├── bot_mood.go         # Würfel: Lust, Reihenfolge und Nachspiel
├── bot_script.go       # Anfrage an Gemini und Prüfen der Antwort
├── bot_names.go        # Bot-Namen
├── auth.go, jwt.go     # Registrierung, Login, Access-Token
├── session.go          # Cookies, Refresh-Tokens, Logout
├── api_keys.go         # Gemini-Keys der Spieler, Freigabe durch den Admin
├── avatars.go          # Profilbilder: Auswahl, Upload, Auslieferung
├── theme.go            # Gewählte Farben speichern
├── db.go, schema.sql   # Postgres-Verbindung und Schema
├── compose.yaml        # Postgres für die Entwicklung
├── match.go            # Laufende Partie einer Lobby: Uhr, Züge, Plätze übernehmen
├── player_store.go     # Spieler-Datenzugriff
├── friends_store.go    # Freundschafts-Datenzugriff
├── game/               # Regeln des Spiels und spielende Bots, ohne Netzwerk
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

Lobby, Lobby-Chat, Freundessystem, private Chats, Einladungen und KI-Bots inklusive eigener Bots sind funktionsfähig. Das erste Spiel ist in der ersten Stufe spielbar, Chaos-Karten und Ereignisse fehlen noch. In Arbeit sind außerdem Bot-Freunde.
