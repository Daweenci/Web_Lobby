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
	Code    MsgCode     `json:"code,omitempty"`
	Params  MsgParams   `json:"params,omitempty"`
	Type    MessageType `json:"type,omitempty"`
}

func handleLogin(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxMessageSize)).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Invalid request", Code: CodeInvalidRequest})
		return
	}

	if req.Name == "" || req.Password == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Username and password required", Code: CodeCredentialsRequired})
		return
	}

	playerID, err := verifyPlayerCredentials(req.Name, req.Password)
	if err != nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Invalid username or password", Code: CodeInvalidCredentials})
		return
	}

	if err := startSession(w, r, playerID); err != nil {
		log.Printf("startSession: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginFailed, Message: "Could not start session", Code: CodeSessionStartFailed})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(AuthResponse{Type: ResponseLoginSuccessful, Message: "Login successful", Code: CodeLoginSuccess})
}

func handleRegister(w http.ResponseWriter, r *http.Request) {
	var req RegisterRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxMessageSize)).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: "Invalid request", Code: CodeInvalidRequest})
		return
	}

	if req.Name == "" || req.Password == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: "Username and password required", Code: CodeCredentialsRequired})
		return
	}

	playerID, err := createPlayer(req.Name, req.Password)
	if err != nil {
		status, message, code := http.StatusInternalServerError, "Registration failed", CodeRegisterFailed
		switch {
		case errors.Is(err, ErrUsernameTaken):
			status, message, code = http.StatusConflict, "Username already taken", CodeUsernameTaken
		case errors.Is(err, bcrypt.ErrPasswordTooLong):
			status, message, code = http.StatusBadRequest, "Password is too long (max. 72 bytes)", CodePasswordTooLongBytes
		default:
			log.Printf("handleRegister: %v", err)
		}
		w.WriteHeader(status)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: message, Code: code})
		return
	}

	if err := startSession(w, r, playerID); err != nil {
		log.Printf("startSession: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterFailed, Message: "Could not start session", Code: CodeSessionStartFailed})
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(AuthResponse{Type: ResponseRegisterSuccessful, Message: "Registration successful", Code: CodeRegisterSuccess})
}
