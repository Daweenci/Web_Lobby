package senses

import (
	"math"
	"slices"
	"time"
)

// Rhythmus: Eine Folge von Klängen spielt, mit echtem Rhythmus auf einem Taktraster,
// mal ein bekanntes Volkslied, mal aus Taktbausteinen gebaut. Danach klopft man sie
// nach. Gewertet wird jeder Abstand für sich, relativ zum vorigen Klopfer: Wer einen
// Schlag verpatzt, zieht den Fehler nicht in alle folgenden mit.

// Regeln der Folge
const (
	minBPM   = 80   // Viertel pro Minute, langsamstes Tempo
	maxBPM   = 120  // schnellstes, dort ist eine Achtel 250 ms
	MinGap   = 250  // ms, kürzester Abstand (Achtel bei 120 BPM)
	MaxGap   = 1500 // ms, längster (Halbe bei 80 BPM)
	MaxSpan  = 6500 // ms vom ersten bis zum letzten Klang
	leadIn   = 800  // ms Stille vor dem ersten Klang
	leadOut  = 700  // ms nach dem letzten, bis es weitergeht
	missedMs = 300  // ein fehlender oder völlig verpatzter Abstand zählt so viel
)

// Sounds: die Klänge, die der Client erzeugen kann. Jede Runde nimmt einen anderen.
var Sounds = []string{"woodblock", "click", "drum", "bell", "clap"}

// Längen in Achteln: 1 Achtel, 2 Viertel, 3 punktierte Viertel, 4 Halbe.
// Ein Takt (4/4) hat 8 Achtel.
var bars = [][]int{
	{2, 2, 2, 2},
	{2, 2, 4},
	{4, 2, 2},
	{3, 1, 2, 2},
	{3, 1, 4},
	{1, 1, 2, 2, 2},
	{2, 1, 1, 2, 2},
	{2, 2, 1, 1, 2},
	{3, 3, 2},
	{1, 1, 1, 1, 4},
	{2, 3, 1, 2},
}

// Rhythmen alter Volkslieder (gemeinfrei), nur die Notenlängen
var songs = [][]int{
	{1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 4},             // Alle meine Entchen
	{2, 2, 2, 2, 2, 2, 4, 2, 2, 2, 2, 2, 2, 4},    // Morgen kommt der Weihnachtsmann
	{2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4, 2, 2, 4},    // Bruder Jakob
	{2, 2, 4, 2, 2, 4, 2, 2, 3, 1, 4},             // Jingle Bells
	{2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 1, 4}, // Ode an die Freude
	{3, 1, 2, 2, 2, 2, 4, 3, 1, 2, 2, 4},          // Kuckuck, Kuckuck
	{2, 1, 1, 2, 2, 2, 2, 4, 2, 1, 1, 2, 2, 4},    // Hänschen klein
}

// beats: 6 Klänge in der ersten Runde, 8 in der zweiten, danach 10
func (g *Game) beats(round int) int { return min(10, 6+2*(round%g.perCategory)) }

func (g *Game) randomRhythm(round int) Answer {
	n := g.beats(round)
	for tries := 0; ; tries++ {
		var lengths []int
		if g.rng.Intn(5) < 2 {
			lengths = songs[g.rng.Intn(len(songs))]
		} else {
			// Zwei Bausteine im Wechsel, der dritte Takt wiederholt den ersten: so
			// entsteht etwas, das man sich merken kann
			a, b, c := bars[g.rng.Intn(len(bars))], bars[g.rng.Intn(len(bars))], bars[g.rng.Intn(len(bars))]
			lengths = slices.Concat(a, b, a, c)
		}
		if len(lengths) < n || (tries < 200 && g.heard(lengths)) {
			continue
		}
		eighth := 30000 / float64(minBPM+g.rng.Intn(maxBPM-minBPM+1))
		taps, at := []int{0}, 0
		for _, l := range lengths[:n-1] {
			at += l
			taps = append(taps, int(math.Round(float64(at)*eighth)))
		}
		if taps[n-1] <= MaxSpan {
			g.rhythms = append(g.rhythms, lengths)
			return Answer{Taps: taps, Sound: g.sound()}
		}
	}
}

// sameStart: so viele Abstände am Anfang dürfen nicht wie bei einem früheren
// Rhythmus sein, sonst klingt es nach demselben (auch in anderem Tempo)
const sameStart = 5

// heard: ob ein Rhythmus in diesem Spiel schon so ähnlich dran war
func (g *Game) heard(lengths []int) bool {
	return slices.ContainsFunc(g.rhythms, func(r []int) bool {
		return slices.Equal(r[:sameStart], lengths[:sameStart])
	})
}

// sound: ein Klang, der in diesem Spiel noch nicht dran war
func (g *Game) sound() string {
	var unused []string
	for _, s := range Sounds {
		if !slices.ContainsFunc(g.history, func(a Answer) bool { return a.Sound == s }) {
			unused = append(unused, s)
		}
	}
	if len(unused) == 0 {
		unused = Sounds
	}
	return unused[g.rng.Intn(len(unused))]
}

// rhythmShow: so lange spielt die Folge, mit Stille davor und danach
func rhythmShow(target Answer) time.Duration {
	return time.Duration(leadIn+target.Taps[len(target.Taps)-1]+leadOut) * time.Millisecond
}

// cleanTaps: Zeiten ab dem ersten Klopfer, aufsteigend, höchstens so viele wie gesucht
func cleanTaps(taps []int, want int) []int {
	if len(taps) == 0 {
		return nil
	}
	out := make([]int, 0, min(len(taps), want))
	first := taps[0]
	for _, t := range taps[:min(len(taps), want)] {
		t = min(max(t-first, 0), int(GuessTime.Milliseconds()))
		if len(out) > 0 {
			t = max(t, out[len(out)-1])
		}
		out = append(out, t)
	}
	return out
}

// rhythmError: mittlere Abweichung in ms je Abstand. Jeder Abstand zählt relativ zum
// vorigen Klopfer, ein verpatzter Schlag verschiebt die folgenden also nicht mit.
func rhythmError(target, guess Answer) float64 {
	sum := 0.0
	for i := 1; i < len(target.Taps); i++ {
		miss := float64(missedMs)
		if i < len(guess.Taps) {
			want := target.Taps[i] - target.Taps[i-1]
			got := guess.Taps[i] - guess.Taps[i-1]
			miss = min(miss, math.Abs(float64(got-want)))
		}
		sum += miss
	}
	return sum / float64(len(target.Taps)-1)
}

// Im Schnitt 30 ms daneben gibt 90 Punkte, 150 ms 50, 300 ms 0
func rhythmPoints(target, guess Answer) int {
	return max(0, int(math.Round(100-rhythmError(target, guess)/3)))
}
