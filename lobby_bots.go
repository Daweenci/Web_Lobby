package main

import (
	"log"
	"math/rand"
	"slices"
)

// Bots in der Lobby: zufällig, selbst gebaut oder wieder raus
func botRoutes(r router) {
	on(r, RequestAddBotToLobby, addBotToLobbyHandler)
	on(r, RequestRemoveBotFromLobby, removeBotFromLobbyHandler)
	on(r, RequestCreateCustomBot, createCustomBotHandler)
}

func addBotToLobbyHandler(player *Player, msg AddBotToLobbyRequest) {
	lobby, ok := getOwnLobby(player.ID, msg.LobbyID)
	if !ok {
		log.Println("addBotToLobbyHandler: Lobby not found or player not in it")
		return
	}

	// Wie zufällige Leute: eine Vorlage, die noch nicht in der Lobby ist, und irgendeine Spielstärke
	personality := pickArchetype(lobby).vary()
	personality.Skill = 1 + rand.Intn(5)
	addBot(lobby, player.ID, personality)
}

// clampSkill: Spielstärke 1 bis 5, alles andere (auch alte Stände ohne) wird 3
func clampSkill(skill int) int {
	if skill < 1 || skill > 5 {
		return 3
	}
	return skill
}

func addBot(lobby *Lobby, playerID string, personality BotPersonality) {
	lobby.Lock.Lock()
	if failure := lobby.botChangeFailure(playerID); failure.code != "" {
		lobby.Lock.Unlock()
		sendCodeErrorToID(playerID, failure.code, failure.text, failure.params)
		return
	}
	if lobby.Closed || lobby.isFull() {
		lobby.Lock.Unlock()
		broadcastBotCreationFailed(lobby, CodeLobbyFull, "Lobby is full")
		return
	}
	bot := newBot(generateBotName(lobby.memberNames()), personality)
	bot.Avatar = freeBotAvatar(lobby.Bots)
	lobby.Bots = append(lobby.Bots, bot)
	lobby.updateBotVotes()
	lobby.Lock.Unlock()

	broadcastBotJoined(lobby, bot)
	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
	publishLobby(lobby)

	log.Printf("Bot created: %s (%s)", bot.Name, personality.ArchetypeID)
}

func removeBotFromLobbyHandler(player *Player, msg RemoveBotFromLobbyRequest) {
	lobby, ok := getOwnLobby(player.ID, msg.LobbyID)
	if !ok {
		log.Println("removeBotFromLobbyHandler: Lobby not found or player not in it")
		return
	}

	lobby.Lock.Lock()
	if failure := lobby.botChangeFailure(player.ID); failure.code != "" {
		lobby.Lock.Unlock()
		sendCodedError(player, failure)
		return
	}
	i := slices.IndexFunc(lobby.Bots, func(b *Bot) bool { return b.ID == msg.BotID })
	if i < 0 {
		lobby.Lock.Unlock()
		log.Println("removeBotFromLobbyHandler: Bot not found")
		return
	}
	bot := lobby.Bots[i]
	bot.stop()
	lobby.Bots = slices.Delete(lobby.Bots, i, i+1)
	lobby.setReady(bot.ID, false)
	lobby.updateBotVotes()
	lobby.Lock.Unlock()

	broadcastBotLeft(lobby, bot.ID, bot.Name)
	broadcastLobbyUpdate(lobby)
	saveLobby(lobby)
	publishLobby(lobby)
}

func createCustomBotHandler(player *Player, msg CreateCustomBotRequest) {
	lobby, ok := getOwnLobby(player.ID, msg.LobbyID)
	if !ok {
		log.Println("createCustomBotHandler: Lobby not found or player not in it")
		return
	}

	if !slices.ContainsFunc(botArchetypes, func(a BotArchetype) bool { return a.ID == msg.ArchetypeID }) {
		broadcastBotCreationFailed(lobby, CodeInvalidArchetype, "Invalid archetype")
		return
	}

	addBot(lobby, player.ID, BotPersonality{
		ArchetypeID: msg.ArchetypeID,

		EnergyLevel: msg.EnergyLevel,
		TiltLevel:   msg.TiltLevel,
		ChaosLevel:  msg.ChaosLevel,
		HumorLevel:  msg.HumorLevel,

		UsesEmojis:      msg.UsesEmojis,
		UsesGamingSlang: msg.UsesGamingSlang,
		UsesMemes:       msg.UsesMemes,
		AsksQuestions:   msg.AsksQuestions,

		Skill: clampSkill(msg.Skill),
	})
}
