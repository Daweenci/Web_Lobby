package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	_ "github.com/jackc/pgx/v5/stdlib"
)

//go:embed schema.sql
var schema string

var db *sql.DB

// So lange wartet der Server beim Start auf die Datenbank
const dbStartTimeout = 30 * time.Second

func initDB() error {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("DATABASE_URL is not set")
	}

	var err error
	db, err = sql.Open("pgx", url)
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}
	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(5)
	db.SetConnMaxIdleTime(5 * time.Minute)

	if err := waitForDB(); err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}
	if err := applySchema(); err != nil {
		return fmt.Errorf("failed to apply schema: %w", err)
	}

	log.Println("Database connection established successfully")
	return nil
}

func waitForDB() error {
	ctx, cancel := context.WithTimeout(context.Background(), dbStartTimeout)
	defer cancel()
	for {
		err := db.PingContext(ctx)
		if err == nil {
			return nil
		}
		// Falsches Passwort oder fehlende Datenbank: Warten hilft nicht
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code != "57P03" { // 57P03: fährt gerade hoch
			return err
		}
		log.Printf("Waiting for database: %v", err)
		select {
		case <-ctx.Done():
			return err
		case <-time.After(time.Second):
		}
	}
}

func applySchema() error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// CREATE TABLE IF NOT EXISTS scheitert, wenn zwei Server es gleichzeitig ausführen
	if err := lockInTx(tx, "schema"); err != nil {
		return err
	}
	if _, err := tx.Exec(schema); err != nil {
		return err
	}
	return tx.Commit()
}

// lockInTx lässt Transaktionen mit demselben Namen nacheinander laufen.
func lockInTx(tx *sql.Tx, name string) error {
	_, err := tx.Exec(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, name)
	return err
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func closeDB() {
	if db != nil {
		db.Close()
	}
}
