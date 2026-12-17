package game

import "time"

// Nebel: wer was sieht

func (g *Game) fogged() bool { return g.chaos.fog && !g.chaos.fogFade }

// seen: Im Nebel sieht man nur bis zwei Felder vor und hinter den eigenen Figuren,
// dazu das eigene Startfeld, damit man weiß, ob man rauskommt. Bei einer laufenden
// Figur zählt der ganze Weg: der Client deckt ihn Schritt für Schritt auf.
func (g *Game) seen(you int) [lap]bool {
	var out [lap]bool
	out[g.field(you, 0)] = true
	around := func(field int) {
		for d := -fogSight; d <= fogSight; d++ {
			out[(field+d+lap)%lap] = true
		}
	}
	for f, fig := range g.seats[you].figures {
		if fig.walk != nil && !fig.held {
			for p := max(fig.pos, 0); p <= fig.walk.to; p++ {
				if field := g.field(you, p); field >= 0 {
					around(field)
				}
			}
			continue
		}
		if field := g.figField(spot{you, f}); field >= 0 {
			around(field)
		}
	}
	return out
}

// fogEnd: wohin eine fremde laufende Figur im Nebel zu laufen scheint. Nach dem letzten
// sichtbaren Feld ihres Wegs geht es nur noch ein Feld weiter, in den Nebel hinein, dort
// verschwindet sie. Das echte Ziel erfährt man so nicht, auch nicht aus den Daten.
func (g *Game) fogEnd(seen *[lap]bool, seat int, f *figure) int {
	last := -1
	for p := max(f.pos, 0); p <= f.walk.to; p++ {
		if field := g.field(seat, p); field >= 0 && seen[field] {
			last = p
		}
	}
	if last < 0 || last == f.walk.to {
		return f.walk.to
	}
	return last + 1
}

// fogDue: Läuft im Nebel eine Figur in die Sicht eines anderen, braucht der einen neuen
// Stand, sonst taucht sie erst bei ihrer Ankunft auf.
func (g *Game) fogDue(consider func(time.Time, func())) {
	if !g.fogged() {
		return
	}
	seen := make([][lap]bool, len(g.seats))
	for v := range g.seats {
		seen[v] = g.seen(v)
	}
	for seat, s := range g.seats {
		for f := range s.figures {
			fig := &s.figures[f]
			w := fig.walk
			if w == nil || fig.held {
				continue
			}
			for k := max(w.spotted+1, g.reached(fig)-fig.pos+1); fig.pos+k <= w.to; k++ {
				// nur wo sie für jemanden aus dem Nebel tritt, nicht bei jedem Schritt
				field, before := g.field(seat, fig.pos+k), g.field(seat, fig.pos+k-1)
				enters := false
				for v := range seen {
					if v != seat && field >= 0 && seen[v][field] && (before < 0 || !seen[v][before]) {
						enters = true
					}
				}
				if !enters {
					continue
				}
				// reached zählt ab der Hälfte eines Schritts
				consider(w.start.Add(time.Duration(k)*g.cfg.Step-g.cfg.Step/2), func() {
					w.spotted = k
					g.resend = true
				})
				break
			}
		}
	}
}

// visible: eine fremde Figur im Nebel. Eine laufende ist erst zu sehen, wenn das Feld,
// auf dem sie gerade ist, zu sehen ist. Vorher verrät nichts, dass sie kommt.
func (g *Game) visible(seen *[lap]bool, s spot) bool {
	f := g.fig(s)
	if f.held {
		return true // der Zug und der Sturm sind für alle zu sehen
	}
	if f.walk == nil {
		field := g.field(s.seat, f.pos)
		return field < 0 || seen[field]
	}
	field := g.field(s.seat, g.reached(f))
	return field >= 0 && seen[field]
}

// EventsFor filtert, was ein Platz erfahren darf: Bonuskarten sieht nur, wer sie
// bekommt, und im Nebel nichts, was auf verdeckten Feldern passiert.
func (g *Game) EventsFor(you int, events []Event) []Event {
	out := make([]Event, 0, len(events))
	fog := you >= 0 && g.fogged()
	var seen [lap]bool
	if fog {
		seen = g.seen(you)
	}
	for _, e := range events {
		if e.Type == EventBonus && e.Seat != you {
			e.Card = ""
		}
		if fog && e.Seat != you && e.Victim != you && !g.eventSeen(&seen, e) {
			continue
		}
		out = append(out, e)
	}
	return out
}

func (g *Game) eventSeen(seen *[lap]bool, e Event) bool {
	at := func(field int) bool { return field >= 0 && field < lap && seen[field] }
	switch e.Type {
	case EventPlayed:
		return false
	case EventLanded, EventCaptured, EventBlocked, EventTrapped, EventTrapBroken, EventGoal, EventSentHome, EventBlown:
		if e.Victim < 0 {
			return false
		}
		return at(g.field(e.Victim, e.From)) || at(g.field(e.Victim, e.To))
	case EventUnshielded, EventUnstopped:
		return g.visible(seen, spot{e.Victim, e.Figure})
	case EventPoof, EventBoom:
		return at(e.To)
	}
	return true
}
