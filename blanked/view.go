package blanked

import "slices"

// View ist der gesamte sichtbare Spielstand für einen Platz (oder -1 für Zuschauer).
type View struct {
	Kind        string       `json:"kind"`
	Now         int64        `json:"now"`
	Until       int64        `json:"until"`
	Round       int          `json:"round"`
	Phase       Phase        `json:"phase"`
	WinScore    int          `json:"winScore"`
	Judge       int          `json:"judge"`
	You         int          `json:"you"`
	Black       BlackCard    `json:"black"`
	Hand        []WhiteCard  `json:"hand,omitempty"`
	MySubmitted []WhiteCard  `json:"mySubmitted,omitempty"`
	Entries     []EntryView  `json:"entries,omitempty"`
	Seats       []SeatView   `json:"seats"`
	RedrawUsed  bool         `json:"redrawUsed"`
	RedrawCount int          `json:"redrawCount"`
	Winner      int          `json:"winner"`
	Highlights  []WinRecord  `json:"highlights,omitempty"`
}

type EntryView struct {
	Index  int         `json:"index"`
	Cards  []WhiteCard `json:"cards"`
	Seat   int         `json:"seat"` // -1 in PhaseJudge (streng anonym), ab PhaseReveal aufgedeckt
	Winner bool        `json:"winner"`
}

type SeatView struct {
	ID         string `json:"id"`
	Score      int    `json:"score"`
	Submitted  bool   `json:"submitted"`
	RedrawVote bool   `json:"redrawVote"`
	Auto       bool   `json:"auto"`
}

func (g *Game) View(seatIdx int) View {
	seats := make([]SeatView, len(g.seats))
	for i, s := range g.seats {
		seats[i] = SeatView{
			ID:         s.ID,
			Score:      s.score,
			Submitted:  s.submitted,
			RedrawVote: s.redrawVote,
			Auto:       s.Auto,
		}
	}

	v := View{
		Kind:        "blanked",
		Now:         g.now.UnixMilli(),
		Until:       g.until.UnixMilli(),
		Round:       g.round,
		Phase:       g.phase,
		WinScore:    WinScore,
		Judge:       g.judge,
		You:         seatIdx,
		Black:       g.black,
		Seats:       seats,
		RedrawUsed:  g.redrawUsed,
		RedrawCount: g.redrawCount,
		Winner:      g.winner,
	}

	if seatIdx >= 0 && seatIdx < len(g.seats) {
		v.Hand = slices.Clone(g.seats[seatIdx].hand)
		if g.seats[seatIdx].submitted {
			v.MySubmitted = slices.Clone(g.seats[seatIdx].picked)
		}
	}

	if g.phase == PhaseJudge || g.phase == PhaseReveal || g.phase == PhaseDone {
		revealed := g.phase != PhaseJudge
		v.Entries = make([]EntryView, len(g.entries))
		for i, e := range g.entries {
			owner := -1
			if revealed {
				owner = e.seat
			}
			v.Entries[i] = EntryView{
				Index:  i,
				Cards:  slices.Clone(e.cards),
				Seat:   owner,
				Winner: revealed && i == g.roundWinner,
			}
		}
	}

	if g.phase == PhaseDone {
		v.Highlights = slices.Clone(g.highlights)
	}
	return v
}
