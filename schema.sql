-- schema.sql - Database schema for the lobby (PostgreSQL)
-- Wird bei jedem Serverstart ausgeführt, muss also mehrfach laufen können.

-- COLLATE "C" vergleicht IDs byteweise wie Go, unabhängig von der Sprache der Datenbank.

CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login TIMESTAMPTZ
);

ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT '';
ALTER TABLE players ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT '';
ALTER TABLE players ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT '';
ALTER TABLE players ADD COLUMN IF NOT EXISTS save_api_key BOOLEAN NOT NULL DEFAULT false;


-- Höchstens ein hochgeladenes Bild pro Spieler
CREATE TABLE IF NOT EXISTS player_pictures (
    player_id TEXT PRIMARY KEY,
    id TEXT UNIQUE NOT NULL,
    image BYTEA NOT NULL,

    FOREIGN KEY (player_id) REFERENCES players(id)
);


CREATE TABLE IF NOT EXISTS friend_requests (
    sender_id TEXT NOT NULL,
    receiver_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status TEXT DEFAULT 'pending',

    PRIMARY KEY (sender_id, receiver_id),

    FOREIGN KEY (sender_id) REFERENCES players(id),
    FOREIGN KEY (receiver_id) REFERENCES players(id),

    CHECK (sender_id != receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_friend_request_receiver_id ON friend_requests(receiver_id);


CREATE TABLE IF NOT EXISTS friend_lists (
    first_player_id TEXT NOT NULL,
    second_player_id TEXT NOT NULL,

    PRIMARY KEY (first_player_id, second_player_id),

    FOREIGN KEY (first_player_id) REFERENCES players(id),
    FOREIGN KEY (second_player_id) REFERENCES players(id),

    CHECK (first_player_id < second_player_id COLLATE "C")
);

CREATE INDEX IF NOT EXISTS idx_first_player_id ON friend_lists(first_player_id);
CREATE INDEX IF NOT EXISTS idx_second_player_id ON friend_lists(second_player_id);


CREATE TABLE IF NOT EXISTS messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    first_player_id TEXT NOT NULL,
    second_player_id TEXT NOT NULL,

    sender_id TEXT NOT NULL,
    content TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    FOREIGN KEY (first_player_id, second_player_id)
        REFERENCES friend_lists(first_player_id, second_player_id),

    FOREIGN KEY (sender_id)
        REFERENCES players(id),

    CHECK (sender_id = first_player_id OR sender_id = second_player_id),
    CHECK (first_player_id < second_player_id COLLATE "C")
);

CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(first_player_id, second_player_id, created_at);

-- Vom Empfänger gelesen. Für die Zahl der ungelesenen Nachrichten beim Anmelden
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_messages_unread_first ON messages(first_player_id) WHERE NOT is_read;
CREATE INDEX IF NOT EXISTS idx_messages_unread_second ON messages(second_player_id) WHERE NOT is_read;


CREATE TABLE IF NOT EXISTS bot_friends (
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    character_prompt TEXT NOT NULL,

    PRIMARY KEY (id)

);


CREATE TABLE IF NOT EXISTS bot_friend_lists (
    player_id TEXT NOT NULL,
    bot_id TEXT NOT NULL,
    chat_history_summary TEXT,
    PRIMARY KEY (player_id, bot_id),

    FOREIGN KEY (player_id) REFERENCES players(id),
    FOREIGN KEY (bot_id) REFERENCES bot_friends(id)
);

CREATE INDEX IF NOT EXISTS idx_bot_friend_lists_player ON bot_friend_lists(player_id);


CREATE TABLE IF NOT EXISTS bot_private_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_id TEXT NOT NULL,
    bot_id TEXT NOT NULL,
    sender_type TEXT NOT NULL, -- 'player' or 'bot'
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    FOREIGN KEY (player_id, bot_id) REFERENCES bot_friend_lists(player_id, bot_id)
);

CREATE INDEX IF NOT EXISTS idx_bot_private_messages ON bot_private_messages(player_id, bot_id, created_at);


-- Refresh-Tokens: eine Zeile pro ausgegebenem Token, gespeichert wird nur der SHA-256-Hash.
-- Alle Tokens eines Logins teilen sich die session_id. Zeiten sind Unix-Sekunden.
CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_hash TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    expires_at BIGINT NOT NULL,
    revoked_at BIGINT,
    revoke_reason TEXT,

    FOREIGN KEY (player_id) REFERENCES players(id),

    CHECK (revoke_reason IS NULL OR revoke_reason IN ('rotated', 'logout', 'reuse'))
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_session ON refresh_tokens(session_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens(expires_at);


-- Gemini-Keys der Spieler, verschlüsselt mit AES-256-GCM
CREATE TABLE IF NOT EXISTS api_keys (
    player_id TEXT PRIMARY KEY,
    encrypted_key BYTEA NOT NULL,

    FOREIGN KEY (player_id) REFERENCES players(id)
);


-- Kopie der laufenden Lobbys, damit sie einen Neustart des Servers überstehen.
-- Der Server liest und schreibt immer die ganze Lobby, deshalb ein JSON-Wert.
CREATE TABLE IF NOT EXISTS lobbies (
    id TEXT PRIMARY KEY,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lobby_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lobby_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    is_bot BOOLEAN NOT NULL,
    content TEXT NOT NULL,

    FOREIGN KEY (lobby_id) REFERENCES lobbies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lobby_messages_lobby ON lobby_messages(lobby_id, id);
