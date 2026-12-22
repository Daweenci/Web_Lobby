package senses

import (
	"math"
	"math/rand"
	"slices"
	"testing"
	"time"
)

var t0 = time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)

func TestDistance(t *testing.T) {
	red := Answer{H: 0, S: 100, V: 100}
	if d := distance(red, red); d != 0 {
		t.Fatalf("same color is %v apart", d)
	}
	near, far := distance(red, Answer{H: 8, S: 100, V: 100}), distance(red, Answer{H: 120, S: 100, V: 100})
	if near < 1 || near > 12 || far < 40 {
		t.Fatalf("near %v, far %v", near, far)
	}
	// Bei fast grauen Farben zählt der Farbton kaum
	if gray := distance(Answer{H: 0, S: 3, V: 60}, Answer{H: 180, S: 3, V: 60}); gray > far/4 {
		t.Fatalf("gray hues %v apart", gray)
	}
	// Referenzpaare aus Sharma, Wu, Dalal (2005)
	for _, c := range [][7]float64{
		{50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425},
		{50, 2.5, 0, 73, 25, -18, 27.1492},
		{60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644},
	} {
		if d := ciede2000(c[0], c[1], c[2], c[3], c[4], c[5]); math.Abs(d-c[6]) > 1e-3 {
			t.Fatalf("CIEDE2000 %v gives %v", c, d)
		}
	}
	if p := points(Colors, red, red); p != 100 {
		t.Fatalf("exact hit gives %d", p)
	}
	if p := points(Colors, red, Answer{H: 120, S: 100, V: 100}); p != 0 {
		t.Fatalf("green for red gives %d", p)
	}
	if math.IsNaN(distance(Answer{H: 0, S: 0, V: 0}, Answer{H: 0, S: 0, V: 100})) {
		t.Fatal("NaN for black and white")
	}
}

func TestFlow(t *testing.T) {
	g := New([]Seat{{ID: "me"}, {ID: "bot", Auto: true, Skill: 5}}, rand.New(rand.NewSource(1)), t0)
	if v := g.View(0); v.Phase != Ready || v.Target != nil {
		t.Fatalf("starts in %v with target %v", v.Phase, v.Target)
	}
	g.Advance(t0.Add(ReadyTime))
	if v := g.View(0); v.Phase != Show || v.Target == nil {
		t.Fatal("the color is not shown")
	}
	if err := g.SetGuess(0, Answer{}, false, g.now); err != ErrNotNow {
		t.Fatalf("guessing while it is shown: %v", err)
	}
	g.Advance(t0.Add(ReadyTime + ShowTime))
	v := g.View(0)
	if v.Phase != Guess || v.Target != nil || v.Start == nil {
		t.Fatalf("guess phase wrong: %+v", v)
	}
	target := g.target
	if err := g.SetGuess(0, target, true, g.now.Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	if err := g.SetGuess(0, Answer{}, false, g.now); err != ErrLocked {
		t.Fatalf("changed after locking: %v", err)
	}
	// Der Bot legt spätestens nach 6 s fest, dann ist die Runde sofort aufgelöst
	g.Advance(g.now.Add(6 * time.Second))
	v = g.View(1)
	if v.Phase != Reveal || v.Seats[0].Points[0] != 100 || v.Seats[1].Points[0] < 60 {
		t.Fatalf("reveal wrong: %v %+v", v.Phase, v.Seats)
	}
	for !g.Over() {
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	if len(g.seats[0].points) != Rounds || g.Winner() < 0 {
		t.Fatalf("points %v, winner %d", g.seats[0].points, g.Winner())
	}
}

// Wer nichts festlegt, bekommt die Farbe, die beim Ablauf eingestellt ist
func TestTimeoutKeepsSliders(t *testing.T) {
	g := New([]Seat{{ID: "a"}, {ID: "b"}}, rand.New(rand.NewSource(2)), t0)
	g.Advance(t0.Add(ReadyTime + ShowTime))
	g.SetGuess(0, g.target, false, g.now)
	g.Advance(g.now.Add(GuessTime))
	if g.phase != Reveal || g.seats[0].points[0] != 100 {
		t.Fatalf("%v %v", g.phase, g.seats[0].points)
	}
}

func TestBotsGetBetterWithSkill(t *testing.T) {
	avg := func(skill int) float64 {
		sum := 0
		for n := range 200 {
			g := New([]Seat{{ID: "x", Auto: true, Skill: skill}, {ID: "y", Auto: true, Skill: skill}}, rand.New(rand.NewSource(int64(n))), t0)
			for !g.Over() {
				next, _ := g.NextEvent()
				g.Advance(next)
			}
			sum += total(g.seats[0].points)
		}
		return float64(sum) / 200 / Rounds
	}
	last := 0.0
	for skill := 1; skill <= 5; skill++ {
		a := avg(skill)
		t.Logf("skill %d: %.0f points per round", skill, a)
		if a <= last {
			t.Fatalf("skill %d is not better than %d", skill, skill-1)
		}
		last = a
	}
}

func TestTargetsFollowTheCurves(t *testing.T) {
	g := New([]Seat{{ID: "a"}}, rand.New(rand.NewSource(3)), t0)
	var sat, light [10]int
	for range 20000 {
		c := g.randomTarget()
		sat[min(int(c.S/10), 9)]++
		light[min(int(c.V/10), 9)]++
	}
	t.Logf("saturation per tenth %v", sat)
	t.Logf("brightness per tenth %v", light)
	if sat[0] > sat[6]/10 || sat[9] > sat[6] || sat[9] < sat[6]/2 {
		t.Fatal("saturation does not follow its curve")
	}
	if light[0] > light[6]/10 || light[9] > light[6] || light[9] < light[6]/2 {
		t.Fatal("brightness does not follow its curve")
	}
	if s := g.seats[0].start; s.S != 100 || s.V != 100 {
		t.Fatalf("start color %v", s)
	}
}

func TestTones(t *testing.T) {
	a := Answer{Hz: 440}
	for _, c := range []struct {
		hz   float64
		want int
	}{
		{440, 100},
		{440 * math.Pow(2, 1.0/12), 83}, // ein Halbton daneben -> 83
		{440 * math.Pow(2, -1.0/12), 83},
		{440 * math.Sqrt2, 0}, // halbe Oktave -> 0
		{880, 0},
	} {
		if p := points(Tones, a, Answer{Hz: c.hz}); p != c.want {
			t.Fatalf("%v Hz for 440 gives %d, want %d", c.hz, p, c.want)
		}
	}
	// Ziel und Guess sind ganze Hz: 522 vs 522 gibt immer 100, 520 vs 522 gibt 99
	clamped := Answer{Hz: 521.52}.clamp(Tones, Answer{Hz: 522})
	if clamped.Hz != 522 || points(Tones, Answer{Hz: 522}, clamped) != 100 {
		t.Fatalf("clamped %v gave %d, want 100", clamped, points(Tones, Answer{Hz: 522}, clamped))
	}
	if p := points(Tones, Answer{Hz: 522}, Answer{Hz: 520}); p != 99 {
		t.Fatalf("520 vs 522 gave %d, want 99", p)
	}
	// Nach drei Farbrunden kommen die Töne
	g := New([]Seat{{ID: "me"}, {ID: "bot", Auto: true, Skill: 3}}, rand.New(rand.NewSource(4)), t0)
	for g.round < PerCategory {
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	v := g.View(0)
	if v.Category != Tones || g.target.Hz < LowHz || g.target.Hz > HighHz || v.Start.Hz == 0 || v.Start.S != 0 {
		t.Fatalf("round %d: %v, target %v, start %v", v.Round, v.Category, g.target, v.Start)
	}
	g.Advance(g.now.Add(ReadyTime + ShowTime))
	if err := g.SetGuess(0, Answer{Hz: 5000, H: 50}, false, g.now); err != nil || g.seats[0].guess.Hz != HighHz || g.seats[0].guess.H != 0 {
		t.Fatalf("guess %v, %v", g.seats[0].guess, err)
	}
	for !g.Over() {
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	if len(g.history) != Rounds || g.history[2*PerCategory-1].Hz == 0 || g.history[0].Hz != 0 {
		t.Fatalf("history %v", g.history)
	}
}

func TestBotsOnTones(t *testing.T) {
	for skill := 1; skill <= 5; skill++ {
		sum, n := 0, 0
		for seed := range 300 {
			g := New([]Seat{{ID: "x", Auto: true, Skill: skill}}, rand.New(rand.NewSource(int64(seed))), t0)
			for !g.Over() {
				next, _ := g.NextEvent()
				g.Advance(next)
			}
			for _, p := range g.seats[0].points[PerCategory : 2*PerCategory] {
				sum, n = sum+p, n+1
			}
		}
		t.Logf("skill %d: %.0f points per tone", skill, float64(sum)/float64(n))
	}
}

func TestRhythm(t *testing.T) {
	target := Answer{Taps: []int{0, 500, 1200, 1500, 2600}}
	if p := points(Rhythm, target, Answer{Taps: []int{0, 500, 1200, 1500, 2600}}); p != 100 {
		t.Fatalf("exact gives %d", p)
	}
	// Der erste Klopfer ist der Nullpunkt, wann er kommt, ist egal
	late := Answer{Taps: []int{4000, 4530, 5200, 5530, 6600}}.clamp(Rhythm, target)
	if p := points(Rhythm, target, late); p != 90 {
		t.Fatalf("30 ms off gives %d (%v)", p, late.Taps)
	}
	if p := points(Rhythm, target, Answer{Taps: []int{0}}); p != 0 {
		t.Fatalf("one tap gives %d", p)
	}
	// Folgefehler zählt nicht doppelt: ein Klopfer 200 ms zu spät, danach wieder im
	// richtigen Abstand, kostet nur diesen einen Abstand
	if e := rhythmError(target, Answer{Taps: []int{0, 700, 1400, 1700, 2800}}); e != 50 {
		t.Fatalf("one slip gives error %v", e)
	}
	if c := (Answer{Taps: []int{0, 300, 200, 900, 1000, 1100, 1200}}).clamp(Rhythm, target); len(c.Taps) != 5 || c.Taps[2] != 300 {
		t.Fatalf("clean %v", c.Taps)
	}

	g := New([]Seat{{ID: "me"}, {ID: "bot", Auto: true, Skill: 3}}, rand.New(rand.NewSource(5)), t0)
	sounds := map[string]bool{}
	for !g.Over() {
		if g.phase == Ready && g.categoryOf(g.round) == Rhythm {
			taps := g.target.Taps
			if len(taps) != g.beats(g.round) || g.show != rhythmShow(g.target) || g.target.Sound == "" {
				t.Fatalf("round %d: %v, show %v", g.round, g.target, g.show)
			}
			for i := 1; i < len(taps); i++ {
				if gap := taps[i] - taps[i-1]; gap < MinGap || gap > MaxGap {
					t.Fatalf("gap %d", gap)
				}
			}
			if taps[len(taps)-1] > MaxSpan || sounds[g.target.Sound] {
				t.Fatalf("span %d, sound %s again", taps[len(taps)-1], g.target.Sound)
			}
			sounds[g.target.Sound] = true
		}
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	if len(sounds) != PerCategory {
		t.Fatalf("sounds %v", sounds)
	}
}

func TestBotsOnRhythm(t *testing.T) {
	for skill := 1; skill <= 5; skill++ {
		sum, n := 0, 0
		for seed := range 300 {
			g := New([]Seat{{ID: "x", Auto: true, Skill: skill}}, rand.New(rand.NewSource(int64(seed))), t0)
			for !g.Over() {
				next, _ := g.NextEvent()
				g.Advance(next)
			}
			for _, p := range g.seats[0].points[2*PerCategory : 3*PerCategory] {
				sum, n = sum+p, n+1
			}
		}
		t.Logf("skill %d: %.0f points per rhythm", skill, float64(sum)/float64(n))
	}
}

// In einem Spiel kommt keine Aufgabe zweimal fast gleich
func TestTargetsKeepTheirDistance(t *testing.T) {
	for seed := range 500 {
		g := New([]Seat{{ID: "x", Auto: true}}, rand.New(rand.NewSource(int64(seed))), t0)
		for !g.Over() {
			next, _ := g.NextEvent()
			g.Advance(next)
		}
		for i, a := range g.history {
			for j, b := range g.history[:i] {
				if g.categoryOf(i) != g.categoryOf(j) {
					continue
				}
				switch g.categoryOf(i) {
				case Colors:
					if hueGap(a.H, b.H) < MinHueGap {
						t.Fatalf("seed %d: hues %.0f and %.0f", seed, a.H, b.H)
					}
				case Tones:
					if math.Abs(math.Log2(a.Hz/b.Hz)) < MinToneGap {
						t.Fatalf("seed %d: tones %.0f and %.0f Hz", seed, a.Hz, b.Hz)
					}
				}
			}
		}
		for i, r := range g.rhythms {
			for _, s := range g.rhythms[:i] {
				if slices.Equal(r[:sameStart], s[:sameStart]) {
					t.Fatalf("seed %d: rhythm %v twice", seed, r[:sameStart])
				}
			}
		}
		if len(g.rhythms) != PerCategory {
			t.Fatalf("seed %d: %d rhythms", seed, len(g.rhythms))
		}
		// Formen: nicht zweimal dieselbe Form, Abstand zwischen Zentren, und Runde 2 weiter außen & klar skaliert
		var shapeStart = 3 * PerCategory
		a, b := g.history[shapeStart], g.history[shapeStart+1]
		if a.Shape == b.Shape || math.Hypot(a.X-b.X, a.Y-b.Y) < MinShapePosGap {
			t.Fatalf("seed %d: shapes %+v and %+v", seed, a, b)
		}
		if math.Hypot(b.X, b.Y) < 0.45 || math.Abs(math.Log2(b.Scale)) < 0.45 {
			t.Fatalf("seed %d: round 2 shape not bold enough: %+v", seed, b)
		}
		// Zeiten: ausreichend Abstand im Verhältnis
		timeStart := 4 * PerCategory
		ta, tb := g.history[timeStart], g.history[timeStart+1]
		if math.Abs(math.Log2(float64(ta.Ms)/float64(tb.Ms))) < MinTimeGap {
			t.Fatalf("seed %d: times %d and %d ms", seed, ta.Ms, tb.Ms)
		}
	}
	if hueGap(350, 20) != 30 || hueGap(10, 190) != 180 {
		t.Fatal("hue gap wraps wrong")
	}
}

func TestShape(t *testing.T) {
	target := Answer{Shape: "star", X: 0.25, Y: -0.15, Scale: 1.2}
	if p := points(Shape, target, target); p != 100 {
		t.Fatalf("exact shape gives %d", p)
	}
	// Doppelt so groß / halb so groß kosten genau den Größenanteil (50 Punkte)
	if p := points(Shape, target, Answer{Shape: "star", X: 0.25, Y: -0.15, Scale: 2.4}); p != 50 {
		t.Fatalf("double scale gives %d", p)
	}
	if p := points(Shape, target, Answer{Shape: "star", X: 0.25, Y: -0.15, Scale: 0.6}); p != 50 {
		t.Fatalf("half scale gives %d", p)
	}
	// Position weit weg kostet genau den Positionsanteil (50 Punkte)
	if p := points(Shape, target, Answer{Shape: "star", X: -0.5, Y: -0.15, Scale: 1.2}); p != 50 {
		t.Fatalf("far position gives %d", p)
	}
	// clamp hält die Form im Feld und lässt die Form nicht tauschen
	clamped := Answer{Shape: "circle", X: 5, Y: -5, Scale: 9}.clamp(Shape, target)
	lim := shapeLimit(MaxShapeScale, 0)
	if clamped.Shape != "star" || clamped.Scale != MaxShapeScale || clamped.X != lim || clamped.Y != -lim {
		t.Fatalf("clamped shape wrong: %+v", clamped)
	}
	// View liefert den Formtyp in Guess, aber kein Ziel
	g := New([]Seat{{ID: "me"}, {ID: "bot", Auto: true, Skill: 3}}, rand.New(rand.NewSource(6)), t0)
	for g.round < 3*PerCategory {
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	g.Advance(g.now.Add(ReadyTime + ShowTime))
	v := g.View(0)
	if v.Category != Shape || v.Shape == "" || v.Target != nil || v.Start == nil || v.Start.Shape != v.Shape || v.Start.X != 0 || v.Start.Y != 0 || v.Start.Scale != 1 {
		t.Fatalf("shape guess view wrong: %+v", v)
	}
}

func TestBotsOnShape(t *testing.T) {
	last := 0.0
	for skill := 1; skill <= 5; skill++ {
		sum, n := 0, 0
		for seed := range 300 {
			g := New([]Seat{{ID: "x", Auto: true, Skill: skill}}, rand.New(rand.NewSource(int64(seed))), t0)
			for !g.Over() {
				next, _ := g.NextEvent()
				g.Advance(next)
			}
			for _, p := range g.seats[0].points[3*PerCategory : 4*PerCategory] {
				sum, n = sum+p, n+1
			}
		}
		avg := float64(sum) / float64(n)
		t.Logf("skill %d: %.0f points per shape", skill, avg)
		if avg <= last {
			t.Fatalf("shape skill %d (%.1f) not better than %d (%.1f)", skill, avg, skill-1, last)
		}
		last = avg
	}
}

func TestTime(t *testing.T) {
	target := Answer{Ms: 3000}
	if p := points(Time, target, Answer{Ms: 3000}); p != 100 {
		t.Fatalf("exact time gives %d", p)
	}
	if p := points(Time, target, Answer{Ms: 0}); p != 0 {
		t.Fatalf("zero time gives %d", p)
	}
	// Symmetrie: doppelt/halb bzw. 1.2× / (1/1.2)× geben identische Punkte
	if points(Time, target, Answer{Ms: 3600}) != points(Time, target, Answer{Ms: 2500}) {
		t.Fatalf("asymmetric time scoring: +20%%=%d, /1.2=%d", points(Time, target, Answer{Ms: 3600}), points(Time, target, Answer{Ms: 2500}))
	}
	// Mehrfache Versuche überschreiben die vorherige Zeit, ohne festzulegen
	g := New([]Seat{{ID: "me"}, {ID: "bot", Auto: true, Skill: 3}}, rand.New(rand.NewSource(7)), t0)
	for g.round < 4*PerCategory {
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	if g.show != timeShow(g.target) || g.target.Ms < MinTimeMs || g.target.Ms > MaxTimeMs {
		t.Fatalf("time target wrong: %+v, show %v", g.target, g.show)
	}
	g.Advance(g.now.Add(ReadyTime + g.show))
	if err := g.SetGuess(0, Answer{Ms: 1200}, false, g.now); err != nil {
		t.Fatal(err)
	}
	if err := g.SetGuess(0, Answer{Ms: g.target.Ms}, false, g.now); err != nil {
		t.Fatal(err)
	}
	if g.seats[0].locked {
		t.Fatal("time guess locked without lock=true")
	}
	if err := g.SetGuess(0, Answer{Ms: g.target.Ms}, true, g.now); err != nil {
		t.Fatal(err)
	}
	g.Advance(g.now.Add(20 * time.Second))
	if p := g.seats[0].points[4*PerCategory]; p != 100 {
		t.Fatalf("locked time gave %d points", p)
	}
}

func TestBotsOnTime(t *testing.T) {
	last := 0.0
	for skill := 1; skill <= 5; skill++ {
		sum, n := 0, 0
		for seed := range 300 {
			g := New([]Seat{{ID: "x", Auto: true, Skill: skill}}, rand.New(rand.NewSource(int64(seed))), t0)
			for !g.Over() {
				next, _ := g.NextEvent()
				g.Advance(next)
			}
			for _, p := range g.seats[0].points[4*PerCategory:] {
				sum, n = sum+p, n+1
			}
		}
		avg := float64(sum) / float64(n)
		t.Logf("skill %d: %.0f points per time", skill, avg)
		if avg <= last {
			t.Fatalf("time skill %d (%.1f) not better than %d (%.1f)", skill, avg, skill-1, last)
		}
		last = avg
	}
}

// TestBotsPerCategory prüft Durchschnitt, Streuung und hohe Treffer je Kategorie und Skill
func TestBotsPerCategory(t *testing.T) {
	const seeds = 500
	for ci, cat := range Categories {
		last := 0.0
		for skill := 1; skill <= 5; skill++ {
			vals := make([]int, 0, seeds*PerCategory)
			sum, hi := 0, 0
			for seed := range seeds {
				g := New([]Seat{{ID: "x", Auto: true, Skill: skill}}, rand.New(rand.NewSource(int64(seed))), t0)
				for !g.Over() {
					next, _ := g.NextEvent()
					g.Advance(next)
				}
				for _, p := range g.seats[0].points[ci*PerCategory : (ci+1)*PerCategory] {
					vals = append(vals, p)
					sum += p
					if p >= 96 {
						hi++
					}
				}
			}
			slices.Sort(vals)
			n := len(vals)
			avg := float64(sum) / float64(n)
			t.Logf("%-6s skill %d: avg=%5.1f  p10=%2d  med=%2d  p90=%2d  >=96:%4.1f%%",
				cat, skill, avg, vals[n/10], vals[n/2], vals[n*9/10], 100*float64(hi)/float64(n))
			if avg <= last {
				t.Fatalf("%s skill %d (%.1f) not better than %d (%.1f)", cat, skill, avg, skill-1, last)
			}
			last = avg
		}
	}
}

func TestCustomConfig(t *testing.T) {
	// Reihenfolge bleibt immer intern festgelegt, Duplikate/Unbekanntes werden gefiltert
	cfg := (Config{Categories: []Category{Time, "nope", Colors, Time, Shape}, PerCategory: 3}).Normalize()
	wantCats := []Category{Colors, Shape, Time}
	if !slices.Equal(cfg.Categories, wantCats) || cfg.PerCategory != 3 {
		t.Fatalf("normalized config wrong: %+v", cfg)
	}
	// Leere oder zu hohe/niedrige Werte werden sicher geklemmt
	if def := (Config{}).Normalize(); !slices.Equal(def.Categories, Categories) || def.PerCategory != PerCategory {
		t.Fatalf("zero config wrong: %+v", def)
	}
	if hi := (Config{Categories: []Category{Rhythm}, PerCategory: 99}).Normalize(); hi.PerCategory != MaxPerCategory {
		t.Fatalf("clamped high perCategory: %+v", hi)
	}
	if lo := (Config{Categories: []Category{Rhythm}, PerCategory: -2}).Normalize(); lo.PerCategory != MinPerCategory {
		t.Fatalf("clamped low perCategory: %+v", lo)
	}

	// Vollständiger Lauf mit ausgewählten Kategorien und 1 bis 5 Runden je Kategorie
	for per := MinPerCategory; per <= MaxPerCategory; per++ {
		for seed := range 40 {
			g := NewWithConfig(Config{Categories: Categories, PerCategory: per}, []Seat{{ID: "a", Auto: true, Skill: 3}}, rand.New(rand.NewSource(int64(seed))), t0)
			if v := g.View(0); v.PerCategory != per || v.Rounds != len(Categories)*per {
				t.Fatalf("per %d view mismatch: %+v", per, v)
			}
			for !g.Over() {
				next, _ := g.NextEvent()
				g.Advance(next)
			}
			if len(g.history) != len(Categories)*per || len(g.seats[0].points) != len(Categories)*per {
				t.Fatalf("per %d seed %d finished with %d rounds", per, seed, len(g.history))
			}
		}
	}

	// Einzelne Kategorie mit 3 Runden
	g := NewWithConfig(Config{Categories: []Category{Time, Shape}, PerCategory: 3}, []Seat{{ID: "a", Auto: true}}, rand.New(rand.NewSource(1)), t0)
	v := g.View(0)
	if !slices.Equal(v.Categories, []Category{Shape, Time}) || v.Rounds != 6 || v.Category != Shape {
		t.Fatalf("subset view wrong: %+v", v)
	}
	for !g.Over() {
		next, _ := g.NextEvent()
		g.Advance(next)
	}
	if len(g.history) != 6 || g.history[0].Shape == "" || g.history[3].Ms == 0 {
		t.Fatalf("subset history wrong: %+v", g.history)
	}
}
