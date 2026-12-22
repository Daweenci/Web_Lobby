package senses

import (
	"math"
	"slices"
)

// Formen: Eine Form erscheint auf einem ruhigen XY-Achsenkreuz (ohne Kästchen) an
// zufälliger Position und in zufälliger Größe. Danach startet die eigene Form immer
// in der Mitte (0, 0) in Originalgröße (1.0) und wird verschoben und skaliert.
// Gewertet werden Zentrum (50 %) und Größe logarithmisch (50 %).

const (
	BaseShapeRadius = 0.14 // Radius bei Skalierung 1 im Koordinatenraum [-1, 1]
	MinShapeScale   = 0.35
	MaxShapeScale   = 2.60
	shapeMargin     = 0.04 // Abstand zum Rand beim Auslosen
	MinShapePosGap  = 0.55 // Mindestabstand zweier Zielzentren in einem Spiel
)

// Shapes: die Formen, die der Client zeichnen kann. Jede höchstens einmal pro Spiel.
var Shapes = []string{"circle", "square", "triangle", "diamond", "hexagon", "star"}

// shapeLimit: wie weit das Zentrum von (0, 0) entfernt liegen darf, ohne den Rand zu schneiden
func shapeLimit(scale, margin float64) float64 {
	return max(0, 1-BaseShapeRadius*scale-margin)
}

func clampShape(a, target Answer) Answer {
	scale := a.Scale
	if scale <= 0 {
		scale = 1
	}
	scale = min(max(scale, MinShapeScale), MaxShapeScale)
	lim := shapeLimit(scale, 0)
	return Answer{
		Shape: target.Shape,
		X:     min(max(a.X, -lim), lim),
		Y:     min(max(a.Y, -lim), lim),
		Scale: scale,
	}
}

// randomShape: Runde 1 frei zufällig im ganzen Feld. Ab Runde 2 bewusst deutlich weiter
// weg von der Mitte und spürbar größer oder kleiner als die Originalgröße (1.0).
func (g *Game) randomShape(round int) Answer {
	shape := g.unusedShape()
	hard := round%g.perCategory > 0
	var prevScale float64
	for i := len(g.history) - 1; i >= 0; i-- {
		if g.categoryOf(i) == Shape && g.history[i].Scale > 0 {
			prevScale = g.history[i].Scale
			break
		}
	}
	best, bestGap := Answer{}, -1.0
	for range 120 {
		var scale float64
		if hard {
			// Deutlich kleiner (0.40–0.72) oder deutlich größer (1.42–2.35)
			if g.rng.Intn(2) == 0 {
				scale = 0.40 * math.Pow(0.72/0.40, g.rng.Float64())
			} else {
				scale = 1.42 * math.Pow(2.35/1.42, g.rng.Float64())
			}
			if prevScale > 0 && math.Abs(math.Log2(prevScale/scale)) < 0.35 {
				continue
			}
		} else {
			scale = 0.45 * math.Pow(2.20/0.45, g.rng.Float64())
		}

		lim := shapeLimit(scale, shapeMargin)
		x := (g.rng.Float64()*2 - 1) * lim
		y := (g.rng.Float64()*2 - 1) * lim

		if hard && math.Hypot(x, y) < max(0.45, 0.58*lim) {
			continue
		}
		gap := 10.0
		for i, a := range g.history {
			if g.categoryOf(i) == Shape {
				gap = min(gap, math.Hypot(a.X-x, a.Y-y))
			}
		}
		cand := Answer{Shape: shape, X: x, Y: y, Scale: scale}
		if gap >= MinShapePosGap {
			return cand
		}
		if gap > bestGap {
			best, bestGap = cand, gap
		}
	}
	if best.Shape == "" {
		return Answer{Shape: shape, X: 0.55, Y: 0.55, Scale: 0.55}
	}
	return best
}

func (g *Game) unusedShape() string {
	var unused []string
	for _, s := range Shapes {
		if !slices.ContainsFunc(g.history, func(a Answer) bool { return a.Shape == s }) {
			unused = append(unused, s)
		}
	}
	if len(unused) == 0 {
		unused = Shapes
	}
	return unused[g.rng.Intn(len(unused))]
}

// shapePosScore: 100 bei exaktem Zentrum, 0 ab einem Abstand von 0.70 (35 % der Feldbreite)
func shapePosScore(target, guess Answer) float64 {
	d := math.Hypot(target.X-guess.X, target.Y-guess.Y)
	return max(0, 100-d*100/0.70)
}

// shapeScaleScore: 100 bei exakter Größe, 0 ab doppelt so groß oder halb so groß
func shapeScaleScore(target, guess Answer) float64 {
	if target.Scale <= 0 || guess.Scale <= 0 {
		return 0
	}
	err := math.Abs(math.Log2(guess.Scale / target.Scale))
	return max(0, 100-err*100)
}

func shapePoints(target, guess Answer) int {
	return max(0, int(math.Round(0.5*shapePosScore(target, guess)+0.5*shapeScaleScore(target, guess))))
}
