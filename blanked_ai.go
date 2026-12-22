package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/Daweenci/Web_Lobby/blanked"
)

// Modell-Kette für Blackout (Call 1 & Call 2): erst das schärfere Flash-Modell für
// starken Humor, bei 503/Timeout/Quota sofort weiter zu den schnellen Lite-Pools.
var blankedModels = []string{
	"gemini-3.5-flash",
	"gemini-3.5-flash-lite",
	"gemini-3.1-flash-lite",
}

const blankedCallTimeout = 12 * time.Second

// Blackout (blanked) nutzt bis zu drei streng getrennte Gemini-Aufrufe pro Runde:
// 1. Call 1 (Pick): Ein Sammel-Call für alle spielenden Bots → jeder wählt aus seiner Hand.
// 2. Call 2 (Judge): Nur bei Bot-Judge → bekommt streng anonyme Kombinationen 0..N-1.
// 3. Call 3 (Reveal-Chat): Optional über den Chat-Regisseur, sobald bekannt ist, wem welche
//    Karte gehörte. Im globalen API-Key-Sparmodus entfällt Call 3 komplett.

// driveBlankedAI prüft nach Zustandsänderungen, ob ein KI-Aufruf oder Chat-Reveal ansteht.
// Erwartet, dass der Aufrufer lobby.Lock hält.
func (lobby *Lobby) driveBlankedAI(m *match) {
	if m == nil || m.blanked == nil {
		return
	}
	if task := m.blanked.TakeBotPickTask(); task != nil {
		go lobby.runBlankedBotPicks(m, task)
	}
	if task := m.blanked.TakeBotJudgeTask(); task != nil {
		go lobby.runBlankedBotJudge(m, task)
	}
	if info := m.blanked.TakeRevealInfo(); info != nil {
		lobby.onBlankedReveal(m, info)
	}
}

func (lobby *Lobby) findBotByIDLocked(id string) *Bot {
	i := slices.IndexFunc(lobby.Bots, func(b *Bot) bool { return b.ID == id })
	if i < 0 {
		return nil
	}
	return lobby.Bots[i]
}

// formatBlankedCombo setzt weiße Karten in die Lücken (___) der schwarzen Karte ein.
func formatBlankedCombo(black blanked.BlackCard, cards []blanked.WhiteCard) string {
	out := black.Text
	for _, c := range cards {
		text := strings.TrimSuffix(strings.TrimSpace(c.Text), ".")
		if idx := strings.Index(out, "___"); idx >= 0 {
			out = out[:idx] + "[" + text + "]" + out[idx+3:]
		} else {
			out += " [" + text + "]"
		}
	}
	return out
}

// Call 1: Ein Sammel-Prompt wählt für alle spielenden Bots ihre Handkarten.
func (lobby *Lobby) runBlankedBotPicks(m *match, task *blanked.BotPickTask) {
	lobby.Lock.RLock()
	if lobby.match != m || lobby.Closed {
		lobby.Lock.RUnlock()
		return
	}
	ownerID, apiKey := lobby.matchBotKeyLocked(m)
	type botPromptInfo struct {
		seat int
		name string
		hand []blanked.WhiteCard
	}
	var bots []botPromptInfo
	for _, bh := range task.Bots {
		name := m.players[bh.Seat].Name
		if b := lobby.findBotByIDLocked(bh.ID); b != nil {
			name = b.Name
		}
		bots = append(bots, botPromptInfo{
			seat: bh.Seat,
			name: name,
			hand: bh.Hand,
		})
	}
	lobby.Lock.RUnlock()

	var picks map[int][]int
	if apiKey != "" && len(bots) > 0 {
		var sb strings.Builder
		sb.WriteString("You are choosing white cards for players in an unfiltered 18+ Cards-Against-Humanity-style party game. For each player below, pick the SINGLE FUNNIEST card (or best 2-card combo in exact order) from their hand.\n\n")
		sb.WriteString("STRICT rules:\n")
		sb.WriteString("1. FIT FIRST: Read the completed sentence out loud. The card MUST make grammatical and logical sense in the blank! Never pick an action/mood for a prompt asking for a physical object, person, or secret (e.g., for 'What's locked inside Area 51?', 'The Trojan Horse.' fits great, whereas 'Crying in the club.' makes zero sense).\n")
		sb.WriteString("2. FUNNIEST PUNCHLINE: Among cards that actually fit the sentence, pick the one with the strongest comedic twist, shock value, dark irony, or absurd mental image.\n")
		sb.WriteString("3. For Pick-2 cards, put the setup first and the harder punchline second.\n\n")
		fmt.Fprintf(&sb, "Black prompt card (pick %d card(s) in exact blank order): %q\n\n", task.Black.Pick, task.Black.Text)
		sb.WriteString("Players and their numbered hands (0-based indices):\n")
		names := make([]string, len(bots))
		for i, b := range bots {
			names[i] = b.name
			fmt.Fprintf(&sb, "\n## %s\nHand:\n", b.name)
			for idx, card := range b.hand {
				fmt.Fprintf(&sb, "  %d: %s\n", idx, card.Text)
			}
		}
		fmt.Fprintf(&sb, "\nFor every player above, return exactly %d distinct card index/indices in the order they fill the blanks.", task.Black.Pick)

		schema := map[string]any{
			"type": "object",
			"properties": map[string]any{
				"picks": map[string]any{
					"type": "array",
					"items": map[string]any{
						"type": "object",
						"properties": map[string]any{
							"bot": map[string]any{"type": "string", "enum": names},
							"cards": map[string]any{
								"type":     "array",
								"minItems": task.Black.Pick,
								"maxItems": task.Black.Pick,
								"items":    map[string]any{"type": "integer", "minimum": 0, "maximum": blanked.HandSize - 1},
							},
						},
						"required":         []string{"bot", "cards"},
						"propertyOrdering": []string{"bot", "cards"},
					},
				},
			},
			"required":         []string{"picks"},
			"propertyOrdering": []string{"picks"},
		}

		res, err := requestBlankedJSON(apiKey, sb.String(), schema)
		if err != nil {
			log.Printf("blanked Call 1 (lobby %s): %v", lobby.ID, err)
			if owner, ok := getActivePlayer(ownerID); ok {
				code, msg := geminiErrorCode(err)
				sendCodeError(owner, CodeBlankedGeminiPick, "Google Gemini error (not on our end): "+msg+". Bots picked randomly this round.", MsgParams{"reasonCode": string(code)})
			}
		} else {
			var parsed struct {
				Picks []struct {
					Bot   string `json:"bot"`
					Cards []int  `json:"cards"`
				} `json:"picks"`
			}
			if json.Unmarshal([]byte(res), &parsed) == nil {
				picks = map[int][]int{}
				for _, p := range parsed.Picks {
					for _, b := range bots {
						if strings.EqualFold(b.name, strings.TrimSpace(p.Bot)) {
							picks[b.seat] = p.Cards
							break
						}
					}
				}
			}
		}
	}

	lobby.Lock.Lock()
	if lobby.match == m && m.blanked != nil {
		m.blanked.ApplyBotPicks(task.Round, task.PickGen, picks, time.Now())
		lobby.broadcastMatch(nil)
		m.poke()
	}
	lobby.Lock.Unlock()
}

// Call 2: Streng anonymes Judging für einen Bot-Judge (keine Spielernamen im Prompt!).
func (lobby *Lobby) runBlankedBotJudge(m *match, task *blanked.BotJudgeTask) {
	lobby.Lock.RLock()
	if lobby.match != m || lobby.Closed {
		lobby.Lock.RUnlock()
		return
	}
	ownerID, apiKey := lobby.matchBotKeyLocked(m)
	lobby.Lock.RUnlock()

	winnerIdx := -1
	if apiKey != "" && len(task.Entries) > 0 {
		var sb strings.Builder
		sb.WriteString("You are the anonymous judge in an unfiltered 18+ Cards-Against-Humanity-style adult party game. Judge purely on comedy quality — ignore any character quirks.\n\n")
		sb.WriteString("STRICT judging rules:\n")
		sb.WriteString("1. COHERENCE & FIT FIRST (most important!): Read each completed sentence literally. If the answer does NOT logically or grammatically fit the prompt, score it 0-2/10 and DO NOT pick it!\n")
		sb.WriteString("   - Bad fit example: 'What's locked inside Area 51? [Crying in the club]' -> 1/10 (nonsense, you can't lock a mood/action in a vault).\n")
		sb.WriteString("   - Good fit example: 'What's locked inside Area 51? [The Trojan Horse]' or '[Diddy's baby oil]' -> actually fits as a hidden thing/secret!\n")
		sb.WriteString("2. FUNNIEST PUNCHLINE: Among the answers that actually make sense, reward the funniest, sharpest, most unexpected, edgy, or absurdly visual punchline (e.g., 'What did the FBI find on my old hard drive? [Hentai]' beats '[World of Warcraft]'; 'My lawyer strongly advised me not to mention [Walter White]' beats random gross-out).\n")
		sb.WriteString("3. Never reward random nonsense just because a card sounds 'relatable' or 'quirky' if it doesn't answer the prompt.\n\n")
		fmt.Fprintf(&sb, "Black prompt card: %q\n\n", task.Black.Text)
		sb.WriteString("Anonymous submissions (0-based index, zero author info):\n")
		for _, e := range task.Entries {
			fmt.Fprintf(&sb, "  %d: %s\n", e.Index, formatBlankedCombo(task.Black, e.Cards))
		}
		fmt.Fprintf(&sb, "\nIn 'thought', check fit + comedy (0-10) for each submission in a few words, then set 'winner' to the highest-scoring index (0 to %d).", len(task.Entries)-1)

		schema := map[string]any{
			"type": "object",
			"properties": map[string]any{
				"thought": map[string]any{"type": "string"},
				"winner":  map[string]any{"type": "integer", "minimum": 0, "maximum": len(task.Entries) - 1},
			},
			"required":         []string{"thought", "winner"},
			"propertyOrdering": []string{"thought", "winner"},
		}

		res, err := requestBlankedJSON(apiKey, sb.String(), schema)
		if err != nil {
			log.Printf("blanked Call 2 (lobby %s): %v", lobby.ID, err)
			if owner, ok := getActivePlayer(ownerID); ok {
				code, msg := geminiErrorCode(err)
				sendCodeError(owner, CodeBlankedGeminiJudge, "Google Gemini error (not on our end): "+msg+". Bot judge picked randomly this round.", MsgParams{"reasonCode": string(code)})
			}
		} else {
			var parsed struct {
				Thought string `json:"thought"`
				Winner  int    `json:"winner"`
			}
			if json.Unmarshal([]byte(res), &parsed) == nil {
				winnerIdx = parsed.Winner
				log.Printf("blanked Call 2 (lobby %s round %d): winner=%d (%s)", lobby.ID, task.Round+1, parsed.Winner, parsed.Thought)
			}
		}
	}

	lobby.Lock.Lock()
	if lobby.match == m && m.blanked != nil {
		m.blanked.ApplyBotJudge(task.Round, winnerIdx, time.Now())
		lobby.broadcastMatch(nil)
		m.poke()
	}
	lobby.Lock.Unlock()
}

// Call 3 (optional): Nach dem Reveal wissen alle, wem welche Karte gehörte.
// Im globalen API-Key-Sparmodus entfällt dieser ungepromptete Chat-Ausbruch.
func (lobby *Lobby) onBlankedReveal(m *match, info *blanked.RevealInfo) {
	name := func(seat int) string {
		if seat < 0 || seat >= len(m.players) {
			return "someone"
		}
		return m.players[seat].Name
	}
	var winningCards []blanked.WhiteCard
	var parts []string
	for _, e := range info.Entries {
		combo := formatBlankedCombo(info.Black, e.Cards)
		tag := ""
		if e.Winner {
			winningCards = e.Cards
			tag = " [WINNER]"
		}
		parts = append(parts, fmt.Sprintf("%s played %s%s", name(e.Seat), combo, tag))
	}
	winCombo := formatBlankedCombo(info.Black, winningCards)
	entryText := fmt.Sprintf("Round %d (judge: %s): %s won with %s. All plays: %s",
		info.Round+1, name(info.JudgeSeat), name(info.WinnerSeat), winCombo, strings.Join(parts, "; "))
	m.log = append(m.log, logEntry{time.Now(), entryText})
	if extra := len(m.log) - maxMatchLog; extra > 0 {
		m.log = slices.Delete(m.log, 0, extra)
	}

	if len(lobby.Bots) == 0 {
		return
	}
	ownerID, apiKey := lobby.matchBotKeyLocked(m)
	if apiKey == "" || getKeySaver(ownerID) {
		return
	}

	note := fmt.Sprintf("Round %d of Blackout just revealed! %s (judge) picked %s's play as the winner: %s. Everyone now sees who played each card. One or two bots can briefly react, laugh, roast or defend their play in the game chat — keep it super short and casual.",
		info.Round+1, name(info.JudgeSeat), name(info.WinnerSeat), winCombo)
	lobby.outburst = &outburst{
		payerID:    ownerID,
		customNote: note,
	}
	if !lobby.directing {
		lobby.directing = true
		go lobby.direct()
	}
}

// describeBlanked erklärt den Bots im Game-Chat den aktuellen Stand von Blackout.
func (lobby *Lobby) describeBlanked(now time.Time) string {
	m := lobby.match
	v := m.blanked.View(-1)
	var sb strings.Builder
	sb.WriteString("Everybody is playing Blackout right now, an 18+ adult fill-in-the-blank party card game (first to 5 points wins). ")
	fmt.Fprintf(&sb, "It is round %d, phase: %s. Current judge: %s. Black prompt card: %q.\n",
		v.Round+1, v.Phase, m.players[v.Judge].Name, v.Black.Text)
	sb.WriteString("\nScores:\n")
	for seat, s := range v.Seats {
		who := "player"
		if m.players[seat].IsBot {
			who = "bot"
		}
		fmt.Fprintf(&sb, "- %s (%s): %d/%d points\n", m.players[seat].Name, who, s.Score, v.WinScore)
	}
	if len(m.log) > 0 {
		sb.WriteString("\nRecent revealed rounds:\n")
		for _, entry := range m.log {
			fmt.Fprintf(&sb, "- %s ago: %s\n", roughly(now.Sub(entry.at)), entry.text)
		}
	}
	return sb.String()
}

func requestBlankedJSON(apiKey, prompt string, schema map[string]any) (string, error) {
	safety := []map[string]string{
		{"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_NONE"},
		{"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_NONE"},
		{"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_NONE"},
		{"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_NONE"},
	}
	payload := map[string]any{
		"contents": []map[string]any{
			{"role": "user", "parts": []map[string]any{{"text": prompt}}},
		},
		"safetySettings": safety,
		"generationConfig": map[string]any{
			"responseMimeType":   "application/json",
			"responseJsonSchema": schema,
		},
	}

	var lastErr error
	for i, model := range blankedModels {
		if i > 0 {
			time.Sleep(300 * time.Millisecond)
		}
		result, err := geminiRequestWithTimeout(apiKey, http.MethodPost, "/models/"+model+":generateContent", payload, blankedCallTimeout)
		if err == nil {
			if isSafetyBlocked(result) {
				return "", fmt.Errorf("gemini blocked response due to safety filter")
			}
			text := extractText(result)
			start, end := strings.Index(text, "{"), strings.LastIndex(text, "}")
			if start >= 0 && end >= start {
				return text[start : end+1], nil
			}
			err = errBadScript
		}
		lastErr = err
		log.Printf("blanked model %s failed: %v", model, err)
		if !shouldTryNextModel(err) {
			break
		}
	}
	return "", lastErr
}

// shouldTryNextModel: bei Überlastung (5xx), Timeout, Netzwerkfehler, kaputtem JSON,
// fehlendem Modell (404) oder pro-Modell-Limit (429) direkt das nächste Modell nehmen.
// Nur bei ungültigem API-Key (400/401/403) sofort abbrechen.
func shouldTryNextModel(err error) bool {
	if err == nil {
		return false
	}
	var apiErr *geminiError
	if !errors.As(err, &apiErr) {
		return true // Timeout, Netzwerkfehler, errBadScript
	}
	return apiErr.Status >= 500 || apiErr.Status == http.StatusTooManyRequests || apiErr.Status == http.StatusNotFound
}

func isSafetyBlocked(result map[string]any) bool {
	if pf, ok := result["promptFeedback"].(map[string]any); ok {
		if br, _ := pf["blockReason"].(string); br != "" {
			return true
		}
	}
	if cands, ok := result["candidates"].([]any); ok && len(cands) > 0 {
		if first, ok := cands[0].(map[string]any); ok {
			if fr, _ := first["finishReason"].(string); fr == "SAFETY" || fr == "PROHIBITED_CONTENT" {
				return true
			}
		}
	}
	return false
}
