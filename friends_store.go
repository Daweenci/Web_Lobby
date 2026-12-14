package main

import (
	"database/sql"
	"errors"
	"log"
)

var ErrFriendRequestExists = errors.New("friend request already exists")

func createFriendRequest(playerID, friendID string) error {
	query := "INSERT INTO friend_requests (sender_id, receiver_id) VALUES ($1, $2)"

	_, err := db.Exec(query, playerID, friendID)
	if err != nil {
		if isUniqueViolation(err) {
			return ErrFriendRequestExists
		}

		log.Printf("Error creating friend request: %v", err)
		return err
	}

	return nil
}

func getPendingFriendRequests(playerID string) []PlayerDTO {
	query := `
		SELECT fr.sender_id, p.username, p.avatar
		FROM friend_requests fr
		JOIN players p ON fr.sender_id = p.id
		WHERE fr.receiver_id = $1 AND fr.status = 'pending'
	`

	rows, err := db.Query(query, playerID)
	if err != nil {
		log.Printf("Error fetching friend requests: %v", err)
		return []PlayerDTO{}
	}
	defer rows.Close()

	requests := make([]PlayerDTO, 0)

	for rows.Next() {
		var fr PlayerDTO
		err := rows.Scan(&fr.ID, &fr.Name, &fr.Avatar)
		if err != nil {
			log.Printf("Error scanning friend request: %v", err)
			continue
		}
		requests = append(requests, fr)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Row iteration error: %v", err)
	}

	return requests
}

func friendRequestExists(senderID, receiverID string) bool {
	var exists int
	err := db.QueryRow(
		`SELECT 1 FROM friend_requests WHERE sender_id = $1 AND receiver_id = $2 AND status = 'pending'`,
		senderID, receiverID,
	).Scan(&exists)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		log.Printf("Error checking friend request: %v", err)
	}
	return err == nil
}

func handleFriendRequest(senderID, receiverID string, acceptRequest bool) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	deleteQuery := `
		DELETE FROM friend_requests
		WHERE sender_id = $1 AND receiver_id = $2 AND status = 'pending'
	`

	result, err := tx.Exec(deleteQuery, senderID, receiverID)
	if err != nil {
		log.Printf("Error deleting friend request: %v", err)
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return errors.New("friend request not found")
	}

	if acceptRequest {
		// Eine Anfrage in Gegenrichtung ist damit ebenfalls erledigt
		if _, err := tx.Exec(deleteQuery, receiverID, senderID); err != nil {
			log.Printf("Error deleting reverse friend request: %v", err)
			return err
		}

		firstID := senderID
		secondID := receiverID
		if firstID > secondID {
			firstID, secondID = secondID, firstID
		}

		insertQuery := `
			INSERT INTO friend_lists (first_player_id, second_player_id)
			VALUES ($1, $2)
			ON CONFLICT DO NOTHING
		`
		if _, err := tx.Exec(insertQuery, firstID, secondID); err != nil {
			log.Printf("Error creating friendship: %v", err)
			return err
		}
	}

	return tx.Commit()
}

func getFriendsList(playerID string) []PlayerDTO {
	query := `
		SELECT fl.second_player_id AS friend_id, p.username, p.avatar
		FROM friend_lists fl
		JOIN players p ON p.id = fl.second_player_id
		WHERE fl.first_player_id = $1

		UNION

		SELECT fl.first_player_id AS friend_id, p.username, p.avatar
		FROM friend_lists fl
		JOIN players p ON p.id = fl.first_player_id
		WHERE fl.second_player_id = $2
	`

	rows, err := db.Query(query, playerID, playerID)
	if err != nil {
		log.Printf("Error fetching friends list: %v", err)
		return []PlayerDTO{}
	}
	defer rows.Close()

	friends := make([]PlayerDTO, 0)

	for rows.Next() {
		var p PlayerDTO
		err := rows.Scan(&p.ID, &p.Name, &p.Avatar)
		if err != nil {
			log.Printf("Error scanning friend: %v", err)
			continue
		}
		friends = append(friends, p)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Row iteration error: %v", err)
	}

	return friends
}

func areFriends(playerID, otherPlayerID string) bool {
	firstID := playerID
	secondID := otherPlayerID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}

	query := `
		SELECT 1
		FROM friend_lists
		WHERE first_player_id = $1 AND second_player_id = $2
	`

	var exists int
	err := db.QueryRow(query, firstID, secondID).Scan(&exists)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return false
		}
		log.Printf("Error checking friendship: %v", err)
		return false
	}

	return true
}

// removeFriend löscht auch den gemeinsamen Chat.
func removeFriend(playerID, friendID string) error {
	firstID, secondID := friendPair(playerID, friendID)

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// FOR UPDATE hält gleichzeitig ankommende Nachrichten auf, bis alles gelöscht ist
	var exists int
	err = tx.QueryRow(
		`SELECT 1 FROM friend_lists WHERE first_player_id = $1 AND second_player_id = $2 FOR UPDATE`,
		firstID, secondID,
	).Scan(&exists)
	if errors.Is(err, sql.ErrNoRows) {
		return errors.New("friendship not found")
	}
	if err != nil {
		return err
	}
	for _, table := range []string{"messages", "friend_lists"} {
		if _, err := tx.Exec(
			`DELETE FROM `+table+` WHERE first_player_id = $1 AND second_player_id = $2`, firstID, secondID,
		); err != nil {
			return err
		}
	}
	return tx.Commit()
}
