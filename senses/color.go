package senses

import "math"

// Answer ist, was gesucht und eingestellt wird. Bei Farben die drei Regler (HSV):
// Farbton 0 bis 360, Sättigung (grau bis kräftig) und Helligkeit (schwarz bis zur
// vollen Farbe) je 0 bis 100. Bei Tönen nur die Frequenz in Hz. Beim Rhythmus die
// Zeiten der Klänge in ms ab dem ersten und welcher Klang. Bei Formen Typ, Zentrum
// (-1 bis 1) und Skalierung. Bei Zeit die Dauer in ms.
type Answer struct {
	H     float64 `json:"h"`
	S     float64 `json:"s"`
	V     float64 `json:"v"`
	Hz    float64 `json:"hz"`
	Taps  []int   `json:"taps,omitempty"`
	Sound string  `json:"sound,omitempty"`
	Shape string  `json:"shape,omitempty"`
	X     float64 `json:"x,omitempty"`
	Y     float64 `json:"y,omitempty"`
	Scale float64 `json:"scale,omitempty"`
	Ms    int     `json:"ms,omitempty"`
}

func (c Answer) clamp(cat Category, target Answer) Answer {
	switch cat {
	case Rhythm:
		return Answer{Taps: cleanTaps(c.Taps, len(target.Taps))}
	case Tones:
		return Answer{Hz: math.Round(min(max(c.Hz, LowHz), HighHz))}
	case Shape:
		return clampShape(c, target)
	case Time:
		return Answer{Ms: min(max(c.Ms, 0), int(GuessTime.Milliseconds()))}
	default:
		return Answer{H: math.Mod(math.Mod(c.H, 360)+360, 360), S: min(max(c.S, 0), 100), V: min(max(c.V, 0), 100)}
	}
}

// rgb: sRGB, je 0 bis 1
func (c Answer) rgb() (r, g, b float64) {
	s, v := c.S/100, c.V/100
	k := func(n float64) float64 { return math.Mod(n+c.H/60, 6) }
	f := func(n float64) float64 { return v - v*s*max(0, min(k(n), 4-k(n), 1)) }
	return f(5), f(3), f(1)
}

// lab: CIELAB unter D65, so misst man, wie weit Farben für das Auge auseinanderliegen
func (c Answer) lab() (L, A, B float64) {
	lin := func(v float64) float64 {
		if v <= 0.04045 {
			return v / 12.92
		}
		return math.Pow((v+0.055)/1.055, 2.4)
	}
	r, g, b := c.rgb()
	r, g, b = lin(r), lin(g), lin(b)
	x := (0.4124*r + 0.3576*g + 0.1805*b) / 0.95047
	y := 0.2126*r + 0.7152*g + 0.0722*b
	z := (0.0193*r + 0.1192*g + 0.9505*b) / 1.08883
	f := func(t float64) float64 {
		if t > 216.0/24389 {
			return math.Cbrt(t)
		}
		return (24389.0/27*t + 16) / 116
	}
	fx, fy, fz := f(x), f(y), f(z)
	return 116*fy - 16, 500 * (fx - fy), 200 * (fy - fz)
}

// distance: CIEDE2000. Unter 1 sieht man keinen Unterschied, ab etwa 10 einen deutlichen.
func distance(c1, c2 Answer) float64 {
	l1, a1, b1 := c1.lab()
	l2, a2, b2 := c2.lab()
	return ciede2000(l1, a1, b1, l2, a2, b2)
}

func ciede2000(l1, a1, b1, l2, a2, b2 float64) float64 {
	rad, deg := math.Pi/180, 180/math.Pi
	cb := (math.Hypot(a1, b1) + math.Hypot(a2, b2)) / 2
	g := 0.5 * (1 - math.Sqrt(math.Pow(cb, 7)/(math.Pow(cb, 7)+math.Pow(25, 7))))
	a1p, a2p := (1+g)*a1, (1+g)*a2
	c1p, c2p := math.Hypot(a1p, b1), math.Hypot(a2p, b2)
	hue := func(b, a float64) float64 {
		if a == 0 && b == 0 {
			return 0
		}
		h := math.Atan2(b, a) * deg
		if h < 0 {
			h += 360
		}
		return h
	}
	h1p, h2p := hue(b1, a1p), hue(b2, a2p)
	dL, dC := l2-l1, c2p-c1p
	var dh float64
	if c1p*c2p != 0 {
		dh = h2p - h1p
		if dh > 180 {
			dh -= 360
		} else if dh < -180 {
			dh += 360
		}
	}
	dH := 2 * math.Sqrt(c1p*c2p) * math.Sin(dh/2*rad)
	lp, cp := (l1+l2)/2, (c1p+c2p)/2
	hp := h1p + h2p
	if c1p*c2p != 0 {
		switch {
		case math.Abs(h1p-h2p) <= 180:
			hp /= 2
		case h1p+h2p < 360:
			hp = (hp + 360) / 2
		default:
			hp = (hp - 360) / 2
		}
	}
	t := 1 - 0.17*math.Cos((hp-30)*rad) + 0.24*math.Cos(2*hp*rad) + 0.32*math.Cos((3*hp+6)*rad) - 0.20*math.Cos((4*hp-63)*rad)
	sl := 1 + 0.015*(lp-50)*(lp-50)/math.Sqrt(20+(lp-50)*(lp-50))
	sc := 1 + 0.045*cp
	sh := 1 + 0.015*cp*t
	rt := -2 * math.Sqrt(math.Pow(cp, 7)/(math.Pow(cp, 7)+math.Pow(25, 7))) * math.Sin(60*math.Exp(-math.Pow((hp-275)/25, 2))*rad)
	return math.Sqrt(math.Pow(dL/sl, 2) + math.Pow(dC/sc, 2) + math.Pow(dH/sh, 2) + rt*(dC/sc)*(dH/sh))
}

// points: 100 für die genau getroffene Antwort
func points(cat Category, target, guess Answer) int {
	switch cat {
	case Tones:
		return tonePoints(target, guess)
	case Rhythm:
		return rhythmPoints(target, guess)
	case Shape:
		return shapePoints(target, guess)
	case Time:
		return timePoints(target, guess)
	default:
		return max(0, int(math.Round(100-3.5*distance(target, guess))))
	}
}
