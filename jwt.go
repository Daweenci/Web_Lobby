package main

import (
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// jwtSecret verweigert ein leeres Secret, sonst könnte jeder gültige Tokens bauen.
func jwtSecret() ([]byte, error) {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		return nil, errors.New("JWT_SECRET is not set")
	}
	return []byte(secret), nil
}

// sessionClaims steht im Access-Token. Die SessionID verbindet es mit den
// Refresh-Tokens desselben Logins.
type sessionClaims struct {
	PlayerID  string `json:"playerID"`
	SessionID string `json:"sessionID"`
	jwt.RegisteredClaims
}

// Das Access-Token ist kurzlebig, das Refresh-Token (session.go) erneuert es.
var accessTokenTTL = 15 * time.Minute

func generateJWT(playerID, sessionID string) (string, error) {
	secret, err := jwtSecret()
	if err != nil {
		return "", err
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, sessionClaims{
		PlayerID:  playerID,
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(accessTokenTTL)),
		},
	}).SignedString(secret)
}

func parseJWT(tokenString string) (*sessionClaims, error) {
	secret, err := jwtSecret()
	if err != nil {
		return nil, err
	}

	claims := &sessionClaims{}
	_, err = jwt.ParseWithClaims(tokenString, claims,
		func(*jwt.Token) (any, error) { return secret, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithExpirationRequired(),
	)
	if err != nil {
		return nil, fmt.Errorf("invalid token: %w", err)
	}
	if claims.PlayerID == "" || claims.SessionID == "" {
		return nil, errors.New("invalid token claims")
	}
	return claims, nil
}
