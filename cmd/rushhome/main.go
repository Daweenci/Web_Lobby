//go:build solo

// Rush Home zum Mitnehmen: eine einzelne exe für Playtester. Nur das Spiel, gegen
// 1 bis 3 Bots, ohne Lobby, Konten und Datenbank. Der Client steckt in der exe.
//
// Bauen (aus dem Wurzelordner):
//
//	cd client && npx vite build --config vite.solo.config.ts && cd ..
//	go build -tags solo -ldflags "-s -w" -o RushHome.exe ./cmd/rushhome
package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"math/rand"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"sync"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
	"github.com/gorilla/websocket"
)

//go:embed all:dist
var dist embed.FS

// Wunschport, ist er belegt, nimmt das System einen freien
const port = 4747

type player struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Avatar string `json:"avatar"`
	IsBot  bool   `json:"isBot"`
}

type request struct {
	Type    string `json:"type"`
	Players int    `json:"players"` // nur beim Start
	Skill   int    `json:"skill"`   // nur beim Start: Spielstärke der Bots, 1 bis 5
	Emote   string `json:"emote"`
	game.Move
}

var emotes = map[string]bool{"hi": true, "oops": true, "sorry": true, "wow": true, "well-played": true, "revenge": true}

const emoteCooldown = 3 * time.Second

var (
	adjectives = []string{"Sneaky", "Swift", "Grumpy", "Spooky", "Rusty", "Turbo", "Neon", "Disco", "Pixel", "Fuzzy", "Cosmic", "Frosty"}
	nouns      = []string{"Fox", "Panda", "Shark", "Eagle", "Wolf", "Sloth", "Goblin", "Wizard", "Ninja", "Pirate", "Viking", "Yeti"}
	botAvatars = []string{"bot-green", "bot-blue", "bot-yellow", "bot-pink"}
)

// session ist eine Verbindung mit höchstens einem laufenden Spiel.
type session struct {
	mu      sync.Mutex
	conn    *websocket.Conn
	g       *game.Game
	players []player
	you     int
	emoted  time.Time
	wake    chan struct{}
	stop    chan struct{}
}

func (s *session) send(v any) {
	if err := s.conn.WriteJSON(v); err != nil {
		log.Println("send:", err)
	}
}

// start erwartet s.mu.
func (s *session) start(count, skill int) {
	s.end()
	count = min(max(count, game.MinSeats), 4)
	if skill < 1 || skill > 5 {
		skill = 3
	}
	rng := rand.New(rand.NewSource(time.Now().UnixNano()))
	seats := []game.Seat{{ID: "you", Style: game.Style{Speed: 0.5, Temper: 0.5, Mistake: 0.3}}}
	s.players = []player{{ID: "you", Name: "You", Avatar: "knight"}}
	adj, noun := rng.Perm(len(adjectives)), rng.Perm(len(nouns))
	for i := 1; i < count; i++ {
		id := fmt.Sprintf("bot-%d", i)
		style := game.Style{Speed: 0.25 + rng.Float64()*0.5, Temper: 0.25 + rng.Float64()*0.5, Mistake: rng.Float64() * 0.5, Skill: skill}
		seats = append(seats, game.Seat{ID: id, Auto: true, Style: style})
		s.players = append(s.players, player{ID: id, Name: adjectives[adj[i]] + " " + nouns[noun[i]], Avatar: botAvatars[i-1], IsBot: true})
	}
	rng.Shuffle(len(seats), func(i, j int) {
		seats[i], seats[j] = seats[j], seats[i]
		s.players[i], s.players[j] = s.players[j], s.players[i]
	})
	s.g = game.New(game.DefaultConfig, seats, rand.New(rand.NewSource(rng.Int63())), time.Now())
	if os.Getenv("CHAOS_NOW") == "1" {
		s.g.ChaosAt(5 * time.Second) // nur zum Testen: der Chaos-Stapel kommt kurz nach dem Start
	}
	s.you = s.g.SeatOf("you")
	s.wake = make(chan struct{}, 1)
	s.stop = make(chan struct{})
	s.send(map[string]any{"type": "game_update", "state": s.g.View(s.you), "events": []game.Event{}, "players": s.players})
	go s.run(s.g, s.wake, s.stop)
}

// end erwartet s.mu.
func (s *session) end() {
	if s.stop != nil {
		close(s.stop)
	}
	s.g, s.stop, s.wake = nil, nil, nil
}

// broadcast erwartet s.mu. Ohne Ereignisse nur, wenn force gesetzt ist.
func (s *session) broadcast(force bool) {
	events := s.g.TakeEvents()
	if events == nil && !force {
		return
	}
	if events == nil {
		events = []game.Event{}
	}
	s.send(map[string]any{"type": "game_update", "state": s.g.View(s.you), "events": s.g.EventsFor(s.you, events)})
}

// run lässt die Zeit im Spiel laufen, wie runMatch auf dem richtigen Server.
func (s *session) run(g *game.Game, wake, stop chan struct{}) {
	for {
		s.mu.Lock()
		if s.g != g {
			s.mu.Unlock()
			return
		}
		g.Advance(time.Now())
		s.broadcast(false)
		if g.Over() {
			s.mu.Unlock()
			return
		}
		next, _ := g.NextEvent()
		s.mu.Unlock()
		select {
		case <-stop:
			return
		case <-wake:
		case <-time.After(time.Until(next)):
		}
	}
}

func (s *session) poke() {
	select {
	case s.wake <- struct{}{}:
	default:
	}
}

// action führt einen Zug aus. Geht er nicht, erfährt es der Spieler.
func (s *session) action(do func(now time.Time) error) {
	if s.g == nil || s.g.Over() {
		return
	}
	now := time.Now()
	s.g.Advance(now)
	err := do(now)
	s.broadcast(false)
	if err != nil {
		s.send(map[string]any{"type": "game_rejected", "message": err.Error()})
	}
	s.poke()
}

func (s *session) handle(r request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch r.Type {
	case "solo_start":
		s.start(r.Players, r.Skill)
	case "play_card":
		s.action(func(now time.Time) error { return s.g.Play(s.you, r.Move, now) })
	case "new_hand":
		s.action(func(now time.Time) error { return s.g.NewHand(s.you, now) })
	case "emote":
		if s.g != nil && emotes[r.Emote] && time.Since(s.emoted) >= emoteCooldown {
			s.emoted = time.Now()
			s.send(map[string]any{"type": "game_emote", "seat": s.you, "emote": r.Emote})
		}
	case "leave_game":
		s.end()
		s.send(map[string]any{"type": "game_left"})
	}
}

var upgrader = websocket.Upgrader{} // prüft den Origin: nur die eigene Seite

func serveWS(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	s := &session{conn: conn}
	defer func() {
		s.mu.Lock()
		s.end()
		s.mu.Unlock()
		conn.Close()
	}()
	for {
		var req request
		if err := conn.ReadJSON(&req); err != nil {
			return
		}
		s.handle(req)
	}
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func main() {
	noBrowser := flag.Bool("nobrowser", false, "do not open the browser")
	flag.Parse()
	files, err := fs.Sub(dist, "dist")
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /ws", serveWS)
	mux.Handle("GET /", http.FileServerFS(files))

	// Nur vom eigenen Rechner erreichbar, dann fragt auch keine Firewall
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			log.Fatal(err)
		}
	}
	url := fmt.Sprintf("http://localhost:%d/", ln.Addr().(*net.TCPAddr).Port)
	fmt.Println("Rush Home is running at", url)
	fmt.Println("Close this window to quit.")
	if !*noBrowser {
		openBrowser(url)
	}
	log.Fatal(http.Serve(ln, mux))
}
