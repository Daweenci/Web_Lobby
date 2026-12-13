package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"golang.org/x/crypto/bcrypt"
)

// Die Tokens stehen nie in der Antwort, sondern nur in den Cookies.
type AuthResponse struct {
	Message string      `json:"message,omitempty"`
	Type    MessageType `json:"type,omitempty"`
}

func handleLogin(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxMessageSize)).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Invalid request"})
		return
	}

	if req.Name == "" || req.Password == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Username and password required"})
		return
	}

	playerID, err := verifyPlayerCredentials(req.Name, req.Password)
	if err != nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Invalid username or password"})
		return
	}

	if err := startSession(w, r, playerID); err != nil {
		log.Printf("startSession: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Could not start session"})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginSuccessful, Message: "Login successful"})
}

func handleRegister(w http.ResponseWriter, r *http.Request) {
	var req RegisterRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxMessageSize)).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: "Invalid request"})
		return
	}

	if req.Name == "" || req.Password == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: "Username and password required"})
		return
	}

	playerID, err := createPlayer(req.Name, req.Password)
	if err != nil {
		status, message := http.StatusInternalServerError, "Registration failed"
		switch {
		case errors.Is(err, ErrUsernameTaken):
			status, message = http.StatusConflict, "Username already taken"
		case errors.Is(err, bcrypt.ErrPasswordTooLong):
			status, message = http.StatusBadRequest, "Password is too long (max. 72 bytes)"
		default:
			log.Printf("handleRegister: %v", err)
		}
		w.WriteHeader(status)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: message})
		return
	}

	if err := startSession(w, r, playerID); err != nil {
		log.Printf("startSession: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: "Could not start session"})
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterSuccessful, Message: "Registration successful"})
}
