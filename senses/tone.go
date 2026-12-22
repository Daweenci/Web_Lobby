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

// Ein Halbton daneben gibt 83 Punkte, eine halbe Oktave daneben 0.
// Da Ziel- und geratene Frequenz auf ganze Hz gerundet werden, stimmt die Bewertung
// immer exakt mit der angezeigten Hz-Zahl überein.
func tonePoints(target, guess Answer) int {
	return max(0, int(math.Round(100-cents(target.Hz, guess.Hz)/6)))
}

// randomTone: gleichverteilt nach Tonhöhe, mit etwas Abstand zu den Enden des Reglers
// MinToneGap: so weit liegen die Töne eines Spiels mindestens auseinander (Oktaven),
// eine halbe Oktave sind 6 Halbtöne
const MinToneGap = 0.5

func (g *Game) randomTone() Answer {
	bestHz, bestGap := 0.0, -1.0
	for range 80 {
		hz := math.Round(LowHz * math.Pow(2, 0.25+3.5*g.rng.Float64()))
		gap := 10.0
		for i, a := range g.history {
			if g.categoryOf(i) == Tones && a.Hz > 0 {
				gap = min(gap, math.Abs(math.Log2(a.Hz/hz)))
			}
		}
		if gap >= MinToneGap {
			return Answer{Hz: hz}
		}
		if gap > bestGap {
			bestHz, bestGap = hz, gap
		}
	}
	return Answer{Hz: bestHz}
}
