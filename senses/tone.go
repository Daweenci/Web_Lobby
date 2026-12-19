package senses

import "math"

// Töne: Ein Sinuston ist 5 Sekunden zu hören und wird danach mit einem Regler
// nachgestellt. Das Gehör nimmt Tonhöhe in Verhältnissen wahr (jede Verdopplung
// klingt gleich weit), deshalb rechnet alles in Oktaven und Cent statt in Hz.

// Bereich des Reglers: vier Oktaven, A2 bis A6
const (
	LowHz  = 110.0
	HighHz = 1760.0
)

// cents: Abstand zweier Töne, 100 Cent sind ein Halbton, 1200 eine Oktave
func cents(a, b float64) float64 { return 1200 * math.Abs(math.Log2(a/b)) }

// Ein Halbton daneben gibt 83 Punkte, eine halbe Oktave daneben 0
func tonePoints(target, guess Answer) int {
	return max(0, int(math.Round(100-cents(target.Hz, guess.Hz)/6)))
}

// randomTone: gleichverteilt nach Tonhöhe, mit etwas Abstand zu den Enden des Reglers
func (g *Game) randomTone() Answer {
	return Answer{Hz: LowHz * math.Pow(2, 0.25+3.5*g.rng.Float64())}
}
