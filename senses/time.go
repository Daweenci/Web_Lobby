package senses

import (
	"math"
	"time"
)

// Zeitgefühl: Ein weicher Ton spielt für eine zufällige Dauer (ohne Sekundenanzeige).
// Danach hält man einen Knopf genauso lang gedrückt; mehrere Versuche sind erlaubt,
// bis man festlegt. Gewertet wird das logarithmische Verhältnis, damit 20 % zu kurz
// genauso stark daneben sind wie 20 % zu lang.

const (
	MinTimeMs   = 1500
	MaxTimeMs   = 5500
	timeLeadIn  = 800  // ms Stille vor dem Ton
	timeLeadOut = 700  // ms Stille nach dem Ton
	MinTimeGap  = 0.45 // Mindestabstand zweier Zeiten in einem Spiel (log2)
)

func (g *Game) randomTime() Answer {
	for {
		// Gleichverteilt im Log-Raum, auf 10 ms gerundet
		raw := float64(MinTimeMs) * math.Pow(float64(MaxTimeMs)/float64(MinTimeMs), g.rng.Float64())
		ms := int(math.Round(raw/10)) * 10
		if !g.tooClose(Time, func(a Answer) bool {
			return a.Ms > 0 && math.Abs(math.Log2(float64(a.Ms)/float64(ms))) < MinTimeGap
		}) {
			return Answer{Ms: ms}
		}
	}
}

// timeShow: so lange dauert die Anzeige (Stille davor, Ton, Stille danach)
func timeShow(target Answer) time.Duration {
	return time.Duration(timeLeadIn+target.Ms+timeLeadOut) * time.Millisecond
}

// timePoints: 100 bei exakter Dauer, ~78 bei ±10 %, ~58 bei ±20 %, 0 ab ~1.54× / 0.65×
func timePoints(target, guess Answer) int {
	if target.Ms <= 0 || guess.Ms <= 0 {
		return 0
	}
	err := math.Abs(math.Log2(float64(guess.Ms) / float64(target.Ms)))
	return max(0, int(math.Round(100-err*160)))
}
