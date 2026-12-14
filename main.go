package main

import (
	"log"
	"net/http"
	"os"
	"os/signal"
	"path"
	"path/filepath"
	"syscall"

	"github.com/joho/godotenv"
)

const clientDist = "client/dist"

func newMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /login", requireSameOrigin(handleLogin))
	mux.HandleFunc("POST /register", requireSameOrigin(handleRegister))
	mux.HandleFunc("POST /auth/refresh", requireSameOrigin(handleRefresh))
	mux.HandleFunc("POST /auth/logout", requireSameOrigin(handleLogout))
	mux.HandleFunc("POST /pictures", requireSameOrigin(handleUploadPicture))
	mux.HandleFunc("GET /pictures/{id}", servePicture)
	mux.HandleFunc("GET /ws", handleWebSocket)
	mux.HandleFunc("GET /", serveClient)
	return mux
}

// serveClient liefert den gebauten React-Client aus (npm run build in client/).
// Client und API teilen sich so eine Adresse, CORS ist nicht nötig. In der
// Entwicklung übernimmt das der Proxy von Vite.
func serveClient(w http.ResponseWriter, r *http.Request) {
	file := filepath.Join(clientDist, filepath.FromSlash(path.Clean("/"+r.URL.Path)))
	if info, err := os.Stat(file); err != nil || info.IsDir() {
		file = filepath.Join(clientDist, "index.html")
	}
	http.ServeFile(w, r, file)
}

func main() {
	err := godotenv.Load(".env")
	if err != nil {
		log.Println("No .env file found, relying on system env vars")
	}

	if _, err := jwtSecret(); err != nil {
		log.Fatalf("%v: copy .env.example to .env and set a long random value", err)
	}

	if err := initDB(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer closeDB()
	if err := loadLobbies(); err != nil {
		log.Fatal(err)
	}

	c := make(chan os.Signal, 1)
	signal.Notify(c, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-c
		log.Println("Shutting down ...")
		flushLobbies()
		closeDB()
		os.Exit(0)
	}()

	go cleanUpRefreshTokens()
	go saveLobbiesLoop()

	port := os.Getenv("PORT")
	if port == "" {
		port = "4000"
	}

	log.Printf("Server started on :%s", port)
	log.Fatal(http.ListenAndServe(":"+port, newMux()))
}
