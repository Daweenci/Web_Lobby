package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Add your games here — bots will know about a random subset of these
var availableGames = []struct {
	Title       string
	Description string
}{
	{Title: "Card Ludo", Description: "A real-time race for 2 to 4 players, like Ludo but with cards instead of dice and without turns: everyone plays at the same time. " +
		"Everyone has 4 figures to bring once around the board and into their goal. Number cards 1 to 6 move a figure, only a 6 brings one out of the house. " +
		"Landing on someone sends their figure back into the house. Used cards come back over time, and a player can throw away the whole hand for a new one. " +
		"Ability cards: Stop freezes a figure of someone else for a few seconds, Shield makes one of your own figures safe for 5 seconds, " +
		"Trap throws whoever lands on that field 5 fields back, Joker is any number, Echo plays your last card again."},
	{Title: "Blackout", Description: "An 18+ adult fill-in-the-blank party card game for 3 to 4 players. Each round a black prompt card is shown, everyone except the rotating judge submits 1 or 2 white cards from their 5-card hand, and the judge picks the funniest anonymous answer. First to 5 points wins."},
}

func pickArchetype(lobby *Lobby) BotArchetype {
	usedArchetypes := map[string]bool{}

	lobby.Lock.RLock()
	for _, bot := range lobby.Bots {
		usedArchetypes[bot.Personality.ArchetypeID] = true
	}
	lobby.Lock.RUnlock()

	var available []BotArchetype

	for _, archetype := range botArchetypes {
		if !usedArchetypes[archetype.ID] {
			available = append(available, archetype)
		}
	}

	// fallback if all archetypes already used
	if len(available) == 0 {
		available = botArchetypes
	}

	return available[rand.Intn(len(available))]
}

func newBot(name string, personality BotPersonality) *Bot {
	return &Bot{
		ID:          uuid.New().String(),
		Name:        name,
		Personality: personality,
		done:        make(chan struct{}),
	}
}

func (bot *Bot) toDTO() BotDTO {
	dto := BotDTO{
		ID: bot.ID, Name: bot.Name, Avatar: bot.Avatar,
		Energy: bot.Personality.EnergyLevel, Tilt: bot.Personality.TiltLevel,
		Chaos: bot.Personality.ChaosLevel, Humor: bot.Personality.HumorLevel,
		Skill: clampSkill(bot.Personality.Skill),
	}
	for _, a := range botArchetypes {
		if a.ID == bot.Personality.ArchetypeID {
			dto.Archetype = a.DisplayName
		}
	}
	return dto
}

// stop bricht alles ab, worauf der Bot gerade wartet.
func (bot *Bot) stop() {
	bot.stopOnce.Do(func() { close(bot.done) })
}

// wait liefert false, wenn der Bot entfernt oder stop geschlossen wurde. stop darf nil sein.
func (bot *Bot) wait(d time.Duration, stop <-chan struct{}) bool {
	select {
	case <-bot.done:
		return false
	case <-stop:
		return false
	case <-time.After(d):
		return true
	}
}

const geminiModel = "gemini-3.5-flash-lite"

// Variable, damit die Tests einen eigenen Server unterschieben können
var geminiBaseURL = "https://generativelanguage.googleapis.com/v1beta"

// checkGeminiKey prüft einen Key mit einer kostenlosen Anfrage.
func checkGeminiKey(apiKey string) error {
	_, err := geminiRequest(apiKey, http.MethodGet, "/models?pageSize=1", nil)
	return err
}

func geminiRequest(apiKey, method, path string, payload map[string]any) (map[string]any, error) {
	return geminiRequestWithTimeout(apiKey, method, path, payload, 30*time.Second)
}

func geminiRequestWithTimeout(apiKey, method, path string, payload map[string]any, timeout time.Duration) (map[string]any, error) {
	var body io.Reader
	if payload != nil {
		data, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		body = bytes.NewReader(data)
	}

	req, err := http.NewRequest(method, geminiBaseURL+path, body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", apiKey)

	client := &http.Client{Timeout: timeout}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var result map[string]any
	err = json.NewDecoder(resp.Body).Decode(&result)

	if resp.StatusCode != http.StatusOK {
		message := resp.Status
		if errObj, ok := result["error"].(map[string]any); ok {
			message = fmt.Sprint(errObj["message"])
		}
		return nil, &geminiError{Status: resp.StatusCode, Message: message}
	}
	return result, err
}

func extractText(result map[string]any) string {
	candidates, _ := result["candidates"].([]any)
	if len(candidates) == 0 {
		return ""
	}
	candidate, _ := candidates[0].(map[string]any)
	content, _ := candidate["content"].(map[string]any)
	parts, _ := content["parts"].([]any)
	var sb strings.Builder
	for _, p := range parts {
		part, _ := p.(map[string]any)
		text, _ := part["text"].(string)
		sb.WriteString(text)
	}
	return sb.String()
}

func buildGameContext() string {
	if len(availableGames) == 0 {
		return "This is a game lobby platform where players hang out and decide what to play together. There are no games available yet — the platform is still being set up, so if someone asks what's available, the bots are just real about it."
	}

	var sb strings.Builder
	sb.WriteString("This is a game lobby platform where players hang out and decide what to play together. ")
	sb.WriteString("Here are the games currently available on the platform:\n")
	for _, g := range availableGames {
		sb.WriteString(fmt.Sprintf("- %s: %s\n", g.Title, g.Description))
	}
	sb.WriteString("\nWhat the bots know about these games comes from their own experience and from what others told them. ")
	sb.WriteString("A bot that hasn't played a game is honest about it and may ask questions. ")
	sb.WriteString("If someone explains something in the chat, the bots pick it up.")

	return sb.String()
}

var botArchetypes = []BotArchetype{
	{
		ID:          "chill",
		DisplayName: "Chill",
		Summary:     "Laid-back, plays for fun, not to win.",
		Description: "Casual gamer who's just here to have fun. Doesn't care about winning, just vibing. Has played most games a little but isn't particularly good at any of them.",
		Defaults:    BotPersonality{EnergyLevel: 2, TiltLevel: 1, ChaosLevel: 2, HumorLevel: 3, UsesEmojis: true},
	},
	{
		ID:          "tryhard",
		DisplayName: "Tryhard",
		Summary:     "Wants to win and talks strategy.",
		Description: "Takes every game extremely seriously. Obsessed with strategies, optimal builds, and min-maxing. Views every lobby interaction through a competitive lens.",
		Defaults:    BotPersonality{EnergyLevel: 4, TiltLevel: 3, ChaosLevel: 1, HumorLevel: 1, UsesGamingSlang: true},
	},
	{
		ID:          "dad_gamer",
		DisplayName: "Dad Gamer",
		Summary:     "Friendly dad with corny jokes, a bit out of the loop.",
		Description: "A wholesome middle-aged gamer who is often out of the loop. His jokes are corny, he misunderstands references, and is supportive of everyone in an embarrassing-dad kind of way.",
		Defaults:    BotPersonality{EnergyLevel: 3, TiltLevel: 1, ChaosLevel: 2, HumorLevel: 4, UsesEmojis: true, AsksQuestions: true},
	},
	{
		ID:          "meme_lord",
		DisplayName: "Meme Lord",
		Summary:     "Hardly says anything serious, everything is a reference.",
		Description: "Lives and breathes internet culture. Has an encyclopedic knowledge of memes and gaming references. Rarely says anything sincere.",
		Defaults:    BotPersonality{EnergyLevel: 4, TiltLevel: 2, ChaosLevel: 4, HumorLevel: 5, UsesEmojis: true, UsesGamingSlang: true, UsesMemes: true},
	},
	{
		ID:          "quiet",
		DisplayName: "Quiet",
		Summary:     "Says little, but it lands.",
		Description: "Reserved, mysterious and hard to read. Observes a lot. What they say tends to land, either genuinely insightful or unexpectedly funny.",
		Defaults:    BotPersonality{EnergyLevel: 1, TiltLevel: 1, ChaosLevel: 1, HumorLevel: 2},
	},
	{
		ID:          "coach",
		DisplayName: "Coach",
		Summary:     "Gives tips nobody asked for, always sure of himself.",
		Description: "Constantly gives unsolicited advice and game tips. Speaks with total confidence even when wrong. Means well but doesn't pick up on social cues. Uses phrases like 'trust me' and 'actually the best strat is'.",
		Defaults:    BotPersonality{EnergyLevel: 4, TiltLevel: 2, ChaosLevel: 1, HumorLevel: 2, UsesGamingSlang: true},
	},
	{
		ID:          "tilted",
		DisplayName: "Tilted",
		Summary:     "In a bad mood, complains about everything.",
		Description: "Finds something wrong with lag, balance, teammates, and luck. Threatens to leave but never does. Occasionally shows surprising warmth.",
		Defaults:    BotPersonality{EnergyLevel: 3, TiltLevel: 5, ChaosLevel: 2, HumorLevel: 2, UsesGamingSlang: true},
	},
	{
		ID:          "newbie",
		DisplayName: "Newbie",
		Summary:     "New to gaming, excited and curious.",
		Description: "Brand new to gaming. Is impressed by things veterans find trivial and doesn't know the usual terms. Earnest to a fault.",
		Defaults:    BotPersonality{EnergyLevel: 4, TiltLevel: 1, ChaosLevel: 2, HumorLevel: 2, UsesEmojis: true, AsksQuestions: true},
	},
}

func botPresets() []BotPresetDTO {
	presets := make([]BotPresetDTO, len(botArchetypes))
	for i, a := range botArchetypes {
		presets[i] = BotPresetDTO{
			ID:      a.ID,
			Name:    a.DisplayName,
			Summary: a.Summary,

			Energy: a.Defaults.EnergyLevel,
			Tilt:   a.Defaults.TiltLevel,
			Chaos:  a.Defaults.ChaosLevel,
			Humor:  a.Defaults.HumorLevel,

			UsesEmojis:      a.Defaults.UsesEmojis,
			UsesGamingSlang: a.Defaults.UsesGamingSlang,
			UsesMemes:       a.Defaults.UsesMemes,
			AsksQuestions:   a.Defaults.AsksQuestions,
		}
	}
	return presets
}

// vary würfelt um die Werte der Vorlage herum, damit zwei zufällige Bots nicht
// gleich klingen und trotzdem zu ihrem Charakter passen.
func (a BotArchetype) vary() BotPersonality {
	p := a.Defaults
	p.ArchetypeID = a.ID
	for _, level := range []*int{&p.EnergyLevel, &p.TiltLevel, &p.ChaosLevel, &p.HumorLevel} {
		*level = min(max(*level+rand.Intn(3)-1, 1), 5)
	}
	for _, trait := range []*bool{&p.UsesEmojis, &p.UsesGamingSlang, &p.UsesMemes, &p.AsksQuestions} {
		if rand.Intn(4) == 0 {
			*trait = !*trait
		}
	}
	return p
}

func buildBotPersonality(msg BotPersonality) string {
	var archetype BotArchetype
	if i := slices.IndexFunc(botArchetypes, func(a BotArchetype) bool { return a.ID == msg.ArchetypeID }); i >= 0 {
		archetype = botArchetypes[i]
	}
	personality := archetype.Description +
		"\n\nHow you behave. If this contradicts the description above, this counts:"

	switch msg.EnergyLevel {
	case 1:
		personality += "\nVery low energy. Never types a lot."
	case 2:
		personality += "\nPretty calm and relaxed."
	case 3:
		personality += "\nModerate energy."
	case 4:
		personality += "\nVery energetic and engaged."
	case 5:
		personality += "\nExtremely energetic. Constantly hyped and active."
	}

	switch msg.TiltLevel {
	case 1:
		personality += "\nAlmost never gets mad."
	case 2:
		personality += "\nGets mildly annoyed sometimes."
	case 3:
		personality += "\nCan get tilted during conversations."
	case 4:
		personality += "\nGets annoyed and salty pretty easily."
	case 5:
		personality += "\nConstantly tilted and complaining."
	}

	switch msg.ChaosLevel {
	case 1:
		personality += "\nActs pretty normal and grounded."
	case 2:
		personality += "\nSometimes says random stuff."
	case 3:
		personality += "\nFairly chaotic and unpredictable messages."
	case 4:
		personality += "\nFrequently derails conversations with random energy and new topics."
	case 5:
		personality += "\nAbsolute chaos goblin, aggressively derails conversations all the time."
	}

	switch msg.HumorLevel {
	case 1:
		personality += "\nRarely jokes."
	case 2:
		personality += "\nOccasionally funny."
	case 3:
		personality += "\nLikes making jokes sometimes."
	case 4:
		personality += "\nVery playful and humorous."
	case 5:
		personality += "\nConstantly joking around."
	}

	if msg.UsesEmojis {
		personality += "\nUses emojis naturally sometimes."
	}
	if msg.UsesGamingSlang {
		personality += "\nUses gaming slang and gamer vocabulary naturally."
	}
	if msg.UsesMemes {
		personality += "\nReferences memes and internet humor naturally."
	}
	if msg.AsksQuestions {
		personality += "\nNaturally asks questions to keep conversation going."
	}

	return personality
}
