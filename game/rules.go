// Package game enthält die Regeln des Spiels und seinen Zustand. Es kennt weder
// Netzwerk noch Lobby: Wer es benutzt, sagt "Spieler X spielt Karte Y" und wie spät es ist.
package game

import "time"

// Config enthält alles, woran man beim Ausprobieren drehen möchte.
type Config struct {
	Countdown time.Duration // vor dem ersten Zug
	Step      time.Duration // ein Feld
	Refill    time.Duration // Pause, bis es neue Handkarten gibt
	Shield    time.Duration
	Lock      time.Duration
	Stopped   time.Duration // so lange darf eine gestoppte Figur nicht ziehen

	HandSize   int
	MaxWalking int // so viele eigene Figuren dürfen gleichzeitig laufen
	TrapBack   int // so weit wirft eine Falle zurück
}

var DefaultConfig = Config{
	Countdown:  5 * time.Second,
	Step:       500 * time.Millisecond,
	Refill:     4 * time.Second,
	Shield:     5 * time.Second,
	Lock:       6 * time.Second,
	Stopped:    5 * time.Second,
	HandSize:   6,
	MaxWalking: 1,
	TrapBack:   5,
}

const (
	MinSeats = 2
	MaxSeats = 4
	Figures  = 4  // alle im Ziel gewinnt
	lap      = 40 // Länge der Rundstrecke
	Home     = -1 // Position einer Figur, die noch nicht draußen ist
	LeaveOn  = 6  // nur damit kommt eine Figur aus dem Haus
	Lap      = lap
)

// Kind ist die Art einer Karte. Die Zahlkarten heißen "1" bis "6".
type Kind string

const (
	Stop   Kind = "stop"   // eine Figur bleibt stehen und darf kurz nicht ziehen
	Shield Kind = "shield" // eine eigene Figur ist kurz unangreifbar
	Trap   Kind = "trap"   // Sprungbrett: schleudert zurück, wer auf dem Feld landet
	Lock   Kind = "lock"   // sperrt einem Gegner kurz eine zufällige Karte
	Joker  Kind = "joker"  // eine Zahl nach Wahl
	Thief  Kind = "thief"  // nimmt einem Gegner eine zufällige Karte weg
	Echo   Kind = "echo"   // wiederholt die eigene zuletzt gespielte Karte
)

// Lock und Thief sind vorerst nicht im Stapel, für sie suchen wir Ersatz.
var abilities = []Kind{Stop, Shield, Trap, Joker, Echo}

const copiesPerNumber = 3

// number liefert 0 für alles, was keine Zahlkarte ist.
func (k Kind) number() int {
	if len(k) == 1 && k[0] >= '1' && k[0] <= '6' {
		return int(k[0] - '0')
	}
	return 0
}

// startField verteilt die Startfelder auf die vier Arme des Bretts. Zu zweit sitzt
// man sich gegenüber, zu dritt bleibt ein Arm frei. Die Strecke ist für alle gleich lang.
func startField(seat, seats int) int {
	if seats == 2 {
		seat *= 2
	}
	return seat * lap / 4
}
