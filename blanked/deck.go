package blanked

import (
	_ "embed"
	"encoding/json"
	"strings"
)

//go:embed deck.json
var deckJSON []byte

var (
	defaultBlackDeck []BlackCard
	defaultWhiteDeck []WhiteCard
)

func init() {
	var raw struct {
		Black []struct {
			Text string `json:"text"`
			Pick int    `json:"pick"`
		} `json:"black"`
		White []string `json:"white"`
	}
	if err := json.Unmarshal(deckJSON, &raw); err != nil {
		panic("blanked: invalid deck.json: " + err.Error())
	}
	defaultBlackDeck = make([]BlackCard, 0, len(raw.Black))
	for i, b := range raw.Black {
		pick := b.Pick
		if pick < 1 {
			pick = max(1, strings.Count(b.Text, "___"))
		}
		defaultBlackDeck = append(defaultBlackDeck, BlackCard{ID: i + 1, Text: b.Text, Pick: pick})
	}
	defaultWhiteDeck = make([]WhiteCard, 0, len(raw.White))
	for i, text := range raw.White {
		defaultWhiteDeck = append(defaultWhiteDeck, WhiteCard{ID: i + 1, Text: text})
	}
}
