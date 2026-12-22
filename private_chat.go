package main

import (
	"errors"
	"log"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
)

// Private Chats zwischen Freunden
func privateChatRoutes(r router) {
	on(r, RequestSendPrivateMessage, sendPrivateMessageHandler)
	on(r, RequestOpenPrivateChat, openPrivateChatHandler)
	on(r, RequestReadPrivateChat, readPrivateChatHandler)
	on(r, RequestPrivateTyping, privateTypingHandler)
}

// Private Nachrichten zwischen Freunden. Sie liegen nur in der Datenbank, dadurch
// kommen sie auch an, wenn der andere gerade offline ist.

const (
	maxPrivateMessageLength = 2000
	maxPrivateMessages      = 100 // je Chat, ältere werden gelöscht
)

// friendPair bringt zwei IDs in die Reihenfolge, in der die Tabellen sie speichern.
func friendPair(a, b string) (first, second string) {
	if a > b {
		return b, a
	}
	return a, b
}

func sendPrivateMessageHandler(player *Player, msg SendPrivateMessageRequest) {
	content := strings.TrimSpace(msg.Content)
	if content == "" {
		return
	}
	if utf8.RuneCountInString(content) > maxPrivateMessageLength {
		sendCodeError(player, CodeMessageTooLong, "This message is too long", nil)
		return
	}

	saved, err := savePrivateMessage(player.ID, msg.FriendID, content)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" { // kein Eintrag in friend_lists
			sendCodeError(player, CodeOnlyMessageFriends, "You can only message friends", nil)
			return
		}
		log.Printf("sendPrivateMessageHandler: %v", err)
		sendCodeError(player, CodeMessageSendFailed, "Message could not be sent", nil)
		return
	}

	// Beide bekommen die Nachricht, jeweils mit dem anderen als Chatpartner
	deliver := func(receiver *Player, friendID string) {
		sendResponse(receiver, PrivateMessageResponse{
			BaseResponse: newBaseResponse(ResponsePrivateMessage),
			FriendID:     friendID,
			Message:      saved,
		})
	}
	deliver(player, msg.FriendID)
	if friend, ok := getActivePlayer(msg.FriendID); ok {
		deliver(friend, player.ID)
	}
}

func openPrivateChatHandler(player *Player, msg PrivateChatRequest) {
	messages, err := getPrivateMessages(player.ID, msg.FriendID)
	if err != nil {
		log.Printf("openPrivateChatHandler: %v", err)
		sendCodeError(player, CodeChatLoadFailed, "Chat could not be loaded", nil)
		return
	}
	sendResponse(player, PrivateChatResponse{
		BaseResponse: newBaseResponse(ResponsePrivateChat),
		FriendID:     msg.FriendID,
		Messages:     messages,
	})
}

func readPrivateChatHandler(player *Player, msg PrivateChatRequest) {
	first, second := friendPair(player.ID, msg.FriendID)
	_, err := db.Exec(
		`UPDATE messages SET is_read = true
		 WHERE first_player_id = $1 AND second_player_id = $2 AND sender_id = $3 AND NOT is_read`,
		first, second, msg.FriendID,
	)
	if err != nil {
		log.Printf("readPrivateChatHandler: %v", err)
	}
}

// privateTypingHandler leitet nur weiter. Der Client meldet sich beim Tippen immer wieder,
// bleibt das aus, blendet der Empfänger die Anzeige selbst aus.
func privateTypingHandler(player *Player, msg PrivateTypingRequest) {
	friend, ok := getActivePlayer(msg.FriendID)
	if !ok || !areFriends(player.ID, msg.FriendID) {
		return
	}
	sendResponse(friend, FriendTypingResponse{
		BaseResponse: newBaseResponse(ResponseFriendTyping),
		FriendID:     player.ID,
		IsTyping:     msg.IsTyping,
	})
}

// savePrivateMessage löscht zugleich, was über maxPrivateMessages hinausgeht.
func savePrivateMessage(senderID, friendID, content string) (PrivateMessageDTO, error) {
	first, second := friendPair(senderID, friendID)
	saved := PrivateMessageDTO{SenderID: senderID, Content: content}
	tx, err := db.Begin()
	if err != nil {
		return saved, err
	}
	defer tx.Rollback()

	if err := tx.QueryRow(
		`INSERT INTO messages (first_player_id, second_player_id, sender_id, content)
		 VALUES ($1, $2, $3, $4) RETURNING id, created_at`,
		first, second, senderID, content,
	).Scan(&saved.ID, &saved.SentAt); err != nil {
		return saved, err
	}
	if _, err := tx.Exec(
		`DELETE FROM messages WHERE id IN (
			SELECT id FROM messages WHERE first_player_id = $1 AND second_player_id = $2
			ORDER BY created_at DESC, id DESC OFFSET $3)`,
		first, second, maxPrivateMessages,
	); err != nil {
		return saved, err
	}
	return saved, tx.Commit()
}

// getPrivateMessages liefert den gespeicherten Chat, die älteste Nachricht zuerst.
func getPrivateMessages(playerID, friendID string) ([]PrivateMessageDTO, error) {
	first, second := friendPair(playerID, friendID)
	rows, err := db.Query(
		`SELECT id, sender_id, content, created_at FROM messages
		 WHERE first_player_id = $1 AND second_player_id = $2
		 ORDER BY created_at, id`,
		first, second,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	messages := []PrivateMessageDTO{}
	for rows.Next() {
		var m PrivateMessageDTO
		if err := rows.Scan(&m.ID, &m.SenderID, &m.Content, &m.SentAt); err != nil {
			return nil, err
		}
		messages = append(messages, m)
	}
	return messages, rows.Err()
}

// getUnreadCounts zählt die ungelesenen Nachrichten je Freund.
func getUnreadCounts(playerID string) map[string]int {
	counts := map[string]int{}
	rows, err := db.Query(
		`SELECT sender_id, count(*) FROM messages
		 WHERE (first_player_id = $1 OR second_player_id = $1) AND sender_id <> $1 AND NOT is_read
		 GROUP BY sender_id`,
		playerID,
	)
	if err != nil {
		log.Printf("getUnreadCounts: %v", err)
		return counts
	}
	defer rows.Close()

	for rows.Next() {
		var senderID string
		var count int
		if err := rows.Scan(&senderID, &count); err != nil {
			log.Printf("getUnreadCounts: %v", err)
			return counts
		}
		counts[senderID] = count
	}
	if err := rows.Err(); err != nil {
		log.Printf("getUnreadCounts: %v", err)
	}
	return counts
}
