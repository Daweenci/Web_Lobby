package main

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/Daweenci/Web_Lobby/game"
)

// Was von einer Runde Card Ludo in Erinnerung bleibt (round_memory.go). Jede Regel
// hier ist für sich: Eine neue Karte bringt einfach eine neue Zählung oder ein neues
// Highlight mit.

const (
	rivalryMin   = 3 // so oft muss einer einen anderen erwischen, damit es erzählt wird
	trapMin      = 2 // so oft auf Sprungbretter gefallen
	stopMin      = 3 // so oft denselben gestoppt
	nearGoal     = 5 // so wenige Felder vor dem Ziel tut ein Rauswurf besonders weh
	streakMin    = 4 // so viele Rückschläge kurz nacheinander sind eine Pechsträhne
	streakWindow = time.Minute
	furious      = 0.9 // so viel Groll heißt: der Bot war richtig sauer (emote.go)
)

type pair struct{ by, victim int }

type ludoRecorder struct {
	m          *match
	captures   map[pair]int
	trapped    map[int]int
	stops      map[pair]int
	goals      map[int]int
	setbacks   map[int][]time.Time // wann jemand zurückgeworfen wurde
	highlights []highlight
	comeback   map[int]int // Ziel-Figuren jedes Platzes, als zuerst einer 3 hatte
}

func newLudoRecorder(m *match) roundRecorder {
	return &ludoRecorder{
		m: m, captures: map[pair]int{}, trapped: map[int]int{}, stops: map[pair]int{},
		goals: map[int]int{}, setbacks: map[int][]time.Time{},
	}
}

func (r *ludoRecorder) name(seat int) string {
	if seat < 0 || seat >= len(r.m.players) {
		return "someone"
	}
	return r.m.players[seat].Name
}

type highlight struct{ key, text string }

// highlight merkt sich jedes nur einmal, sonst erzählt die Erinnerung nur noch davon.
// key sagt, was als dasselbe gilt, etwa die Art und wen es betrifft.
func (r *ludoRecorder) highlight(key, text string) {
	if !slices.ContainsFunc(r.highlights, func(h highlight) bool { return h.key == key }) {
		r.highlights = append(r.highlights, highlight{key, text})
	}
}

// setback: Jemand wurde zurückgeworfen. Mehrere kurz nacheinander sind eine Pechsträhne.
func (r *ludoRecorder) setback(seat int, now time.Time) {
	times := append(r.setbacks[seat], now)
	times = slices.DeleteFunc(times, func(t time.Time) bool { return now.Sub(t) > streakWindow })
	r.setbacks[seat] = times
	if len(times) >= streakMin {
		r.highlight(fmt.Sprint("streak", seat), fmt.Sprintf("%s had a rough streak: sent back %d times within half a minute.", r.name(seat), len(times)))
	}
}

// watchTempers: Ein Bot, dessen Groll fast voll war, war richtig sauer. Das bleibt
// hängen, auch wenn er sich danach wieder beruhigt.
func (r *ludoRecorder) watchTempers(now time.Time) {
	for seat, b := range r.m.moods {
		if target, anger := r.m.angriest(b, now); anger >= furious {
			r.highlight(fmt.Sprint("furious", seat), fmt.Sprintf("%s got really furious at %s.", r.name(seat), r.name(target)))
		}
	}
}

func (r *ludoRecorder) observe(events []game.Event, now time.Time) {
	r.watchTempers(now)       // der Groll aus den letzten Ereignissen kommt erst nach observe dazu
	atOnce := map[int][]int{} // Rauswürfe je Platz in diesem Moment, mit den Opfern
	for _, e := range events {
		switch e.Type {
		case game.EventCaptured:
			r.captures[pair{e.Seat, e.Victim}]++
			atOnce[e.Seat] = append(atOnce[e.Seat], e.Victim)
			r.setback(e.Victim, now)
			if e.From >= game.Lap-nearGoal {
				r.highlight("near goal", fmt.Sprintf("%s knocked out a figure of %s just %d fields before its goal.", r.name(e.Seat), r.name(e.Victim), game.Lap-e.From))
			}
		case game.EventTrapped:
			if e.Seat != e.Victim {
				r.trapped[e.Victim]++
				r.setback(e.Victim, now)
			}
		case game.EventPlayed:
			if (e.As == game.Stop || e.As == "" && e.Card == game.Stop) && e.Victim != e.Seat {
				r.stops[pair{e.Seat, e.Victim}]++
			}
		case game.EventGoal:
			r.goals[e.Seat]++
			if r.goals[e.Seat] == game.Figures-1 && r.comeback == nil {
				r.comeback = map[int]int{}
				for seat := range r.m.players {
					r.comeback[seat] = r.goals[seat]
				}
			}
		}
	}
	// Mehrere auf einen Schlag, etwa mit einer Karte, die viele trifft
	for seat, victims := range atOnce {
		if len(victims) < 2 {
			continue
		}
		var names []string
		for _, v := range victims {
			if n := r.name(v); !slices.Contains(names, n) {
				names = append(names, n)
			}
		}
		r.highlight("at once", fmt.Sprintf("%s knocked out %d figures at once (of %s).", r.name(seat), len(victims), strings.Join(names, " and ")))
	}
}

func (r *ludoRecorder) facts(finished bool) []string {
	v := r.m.game.View(-1)
	goals := func(seat int) int {
		n := 0
		for _, f := range v.Seats[seat].Figures {
			if f.Pos >= v.Lap {
				n++
			}
		}
		return n
	}
	who := func(seat int) string {
		if r.m.players[seat].IsBot {
			return r.name(seat) + " (bot)"
		}
		return r.name(seat)
	}

	var facts []string
	if finished {
		var places []string
		for place, seat := range v.Ranking {
			places = append(places, fmt.Sprintf("%d. %s with %d in the goal", place+1, who(seat), goals(seat)))
		}
		facts = append(facts, "Result: "+strings.Join(places, ", ")+".")
		winner := v.Ranking[0]
		if len(v.Ranking) > 1 && goals(v.Ranking[1]) == game.Figures-1 {
			facts = append(facts, fmt.Sprintf("It was close: %s was only one figure away from winning.", r.name(v.Ranking[1])))
		}
		if r.comeback != nil && r.comeback[winner] <= 1 {
			for seat, n := range r.comeback {
				if n == game.Figures-1 && seat != winner {
					facts = append(facts, fmt.Sprintf("%s came back from far behind: when %s already had 3 figures in the goal, %s had only %d.",
						r.name(winner), r.name(seat), r.name(winner), r.comeback[winner]))
					break
				}
			}
		}
	} else {
		var standing []string
		for seat := range r.m.players {
			standing = append(standing, fmt.Sprintf("%s %d", who(seat), goals(seat)))
		}
		facts = append(facts, "Nobody won: the game was stopped because all real players left. Figures in the goal by then: "+strings.Join(standing, ", ")+".")
	}

	// Rivalitäten, die häufigste zuerst
	pairs := make([]pair, 0, len(r.captures))
	for p := range r.captures {
		pairs = append(pairs, p)
	}
	slices.SortFunc(pairs, func(a, b pair) int {
		return cmp.Or(cmp.Compare(r.captures[b], r.captures[a]), cmp.Compare(a.by, b.by), cmp.Compare(a.victim, b.victim))
	})
	for i, p := range pairs {
		if i == 2 || r.captures[p] < rivalryMin {
			break
		}
		facts = append(facts, fmt.Sprintf("%s knocked out figures of %s %d times.", r.name(p.by), r.name(p.victim), r.captures[p]))
	}
	if total := totalBy(r.captures); total.seat >= 0 && total.count >= rivalryMin {
		facts = append(facts, fmt.Sprintf("%s knocked out the most figures overall: %d.", r.name(total.seat), total.count))
	}
	if worst := mostOf(r.trapped); worst.seat >= 0 && worst.count >= trapMin {
		facts = append(facts, fmt.Sprintf("%s fell on traps %d times.", r.name(worst.seat), worst.count))
	}
	for p, n := range r.stops {
		if n >= stopMin {
			facts = append(facts, fmt.Sprintf("%s froze figures of %s %d times with Stop cards.", r.name(p.by), r.name(p.victim), n))
			break
		}
	}
	r.watchTempers(time.Now())
	for _, h := range r.highlights {
		facts = append(facts, h.text)
	}
	return facts
}

type seatCount struct{ seat, count int }

func totalBy(counts map[pair]int) seatCount {
	per := map[int]int{}
	for p, n := range counts {
		per[p.by] += n
	}
	return mostOf(per)
}

// mostOf liefert den Platz mit der höchsten Zahl, bei Gleichstand den niedrigsten.
func mostOf(counts map[int]int) seatCount {
	best := seatCount{-1, 0}
	for seat, n := range counts {
		if n > best.count || n == best.count && n > 0 && seat < best.seat {
			best = seatCount{seat, n}
		}
	}
	return best
}
