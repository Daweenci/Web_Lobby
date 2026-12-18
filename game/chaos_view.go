package game

// Was der Client vom Chaos-Stapel zu sehen bekommt

type ChaosView struct {
	Stage     string       `json:"stage"` // arriving, ready
	ArriveAt  int64        `json:"arriveAt"`
	Pile      int          `json:"pile"`
	GapFrom   int64        `json:"gapFrom"`
	NextAt    int64        `json:"nextAt"`
	Shown     Kind         `json:"shown"`
	ShowAt    int64        `json:"showAt"`
	Active    Kind         `json:"active"`
	Until     int64        `json:"until"`
	Total     int64        `json:"total"`
	Nuke      *NukeView    `json:"nuke"`
	Fog       string       `json:"fog"` // "", on, fading
	Train     *TrainView   `json:"train"`
	Drops     []DropView   `json:"drops"`
	Tornado   *TornadoView `json:"tornado"`
	Chest     *ChestView   `json:"chest"`
	Crown     *HolderView  `json:"crown"`
	Potato    *HolderView  `json:"potato"`
	Quickdraw bool         `json:"quickdraw"`
	Bombs     []BombView   `json:"bombs"`
	Golds     []GoldView   `json:"golds"`
	Riding    []SpotView   `json:"riding"`
	Seen      []int        `json:"seen,omitempty"` // im Nebel die eigenen sichtbaren Felder
}

type NukeView struct {
	Half  int   `json:"half"` // ungedreht: 0 oben, 1 rechts, 2 unten, 3 links
	Until int64 `json:"until"`
	Total int64 `json:"total"`
	Boom  bool  `json:"boom"`
}

type SpotView struct {
	Seat   int `json:"seat"`
	Figure int `json:"figure"`
}

type TrainView struct {
	Stations []int      `json:"stations"`
	Leg      int        `json:"leg"`
	State    string     `json:"state"`
	Since    int64      `json:"since"`
	Ms       int64      `json:"ms"`
	Riders   []SpotView `json:"riders"`
	Used     []int      `json:"used"`
}

type DropView struct {
	ID    int   `json:"id"`
	Field int   `json:"field"`
	At    int64 `json:"at"`
	Ms    int64 `json:"ms"`
}

type TornadoView struct {
	Phase   string         `json:"phase"`
	Since   int64          `json:"since"`
	Ms      int64          `json:"ms"`
	Targets []TornadoThing `json:"targets"`
}

type TornadoThing struct {
	Seat   int `json:"seat"`   // bei Fallen der Besitzer
	Figure int `json:"figure"` // -1: eine Falle
	From   int `json:"from"`
	To     int `json:"to"` // -1, bis neu verteilt ist
}

type ChestView struct {
	Field  int   `json:"field"`
	Until  int64 `json:"until"`
	Total  int64 `json:"total"`
	Opened bool  `json:"opened"`
}

type HolderView struct {
	Seat   int   `json:"seat"`
	Figure int   `json:"figure"`
	Until  int64 `json:"until"`
	Total  int64 `json:"total"`
	Hop    int   `json:"hop"`
}

type BombView struct {
	ID    int   `json:"id"`
	Field int   `json:"field"`
	Until int64 `json:"until"`
	Total int64 `json:"total"`
}

type GoldView struct {
	ID     int   `json:"id"`
	Seat   int   `json:"seat"`
	Figure int   `json:"figure"`
	Until  int64 `json:"until"`
	Total  int64 `json:"total"`
}

func (g *Game) chaosView(you int) *ChaosView {
	c := &g.chaos
	if !c.arrived && len(c.bombs) == 0 && len(c.golds) == 0 {
		return nil
	}
	v := &ChaosView{
		Stage: "ready", ArriveAt: g.millis(c.arriveAt), Pile: len(c.pile), GapFrom: g.millis(c.gapFrom), NextAt: g.millis(c.nextAt),
		Shown: c.shown, ShowAt: g.millis(c.showAt), Active: c.active, Until: g.millis(c.until), Total: c.total.Milliseconds(),
		Quickdraw: c.quick, Drops: []DropView{}, Bombs: []BombView{}, Golds: []GoldView{}, Riding: []SpotView{},
	}
	if !c.arrived {
		v.Stage = ""
	} else if g.now.Before(c.arriveAt.Add(chaosArrival)) {
		v.Stage = "arriving"
	}
	if !c.nukeAt.IsZero() {
		v.Nuke = &NukeView{Half: c.nukeHalf, Until: g.millis(c.nukeAt), Total: nukeTime.Milliseconds(), Boom: c.nukeBoom}
	}
	if c.fog {
		v.Fog = "on"
		if c.fogFade {
			v.Fog = "fading"
		}
	}
	if t := c.train; t != nil {
		tv := &TrainView{Stations: t.stations, Leg: t.leg, State: t.state, Since: g.millis(t.since), Ms: t.ms.Milliseconds(), Riders: []SpotView{}, Used: t.used}
		if tv.Used == nil {
			tv.Used = []int{}
		}
		for _, r := range t.riders {
			tv.Riders = append(tv.Riders, SpotView{r.seat, r.fig})
			v.Riding = append(v.Riding, SpotView{r.seat, r.fig})
		}
		v.Train = tv
	}
	for _, d := range c.drops {
		v.Drops = append(v.Drops, DropView{ID: d.id, Field: d.field, At: g.millis(d.at), Ms: rainShadow.Milliseconds()})
	}
	if t := c.tornado; t != nil {
		tv := &TornadoView{Phase: t.phase, Since: g.millis(t.since), Ms: t.ms.Milliseconds(), Targets: []TornadoThing{}}
		for _, x := range t.targets {
			tv.Targets = append(tv.Targets, TornadoThing{Seat: x.owner, Figure: x.fig, From: x.from, To: x.to})
		}
		v.Tornado = tv
	}
	if ch := c.chest; ch != nil {
		v.Chest = &ChestView{Field: ch.seat, Until: g.millis(ch.until), Total: ch.total.Milliseconds(), Opened: c.chestOff}
	}
	holderView := func(h *holder) *HolderView {
		if h == nil {
			return nil
		}
		return &HolderView{Seat: h.seat, Figure: h.fig, Until: g.millis(h.until), Total: h.total.Milliseconds(), Hop: h.hop}
	}
	v.Crown, v.Potato = holderView(c.crown), holderView(c.potato)
	for _, b := range c.bombs {
		v.Bombs = append(v.Bombs, BombView{ID: b.id, Field: b.field, Until: g.millis(b.at), Total: miniBombFuse.Milliseconds()})
	}
	for _, gd := range c.golds {
		if gd.until.After(g.now) {
			v.Golds = append(v.Golds, GoldView{ID: gd.id, Seat: gd.seat, Figure: gd.fig, Until: g.millis(gd.until), Total: gd.total.Milliseconds()})
		}
	}
	if you >= 0 && g.fogged() {
		seen := g.seen(you)
		v.Seen = []int{}
		for f, ok := range seen {
			if ok {
				v.Seen = append(v.Seen, f)
			}
		}
	}
	return v
}
