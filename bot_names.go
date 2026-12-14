package main

import (
	"fmt"
	"math/rand"
	"slices"
	"strings"
	"unicode"
)

// Jeder Baustein muss allein als Spitzname taugen. Deshalb keine Wörter, die im Chat
// ohnehin ständig fallen ("chill", "toxic", "mega"), sonst fühlt sich ein Bot angesprochen.
var nameAdjectives = []string{
	"Sneaky", "Swift", "Grumpy", "Spooky", "Rusty", "Turbo", "Neon", "Disco",
	"Pixel", "Fuzzy", "Purple", "Golden", "Crimson", "Velvet", "Cosmic", "Frosty",
	"Mystic", "Thunder", "Marble", "Jolly", "Copper", "Dusty", "Wobbly", "Lunar",
}

var nameNouns = []string{
	"Fox", "Panda", "Shark", "Eagle", "Wolf", "Sloth", "Goblin", "Wizard",
	"Ninja", "Pirate", "Viking", "Potato", "Banana", "Pickle", "Noodle", "Waffle",
	"Toast", "Muffin", "Badger", "Ferret", "Raccoon", "Penguin", "Llama", "Yeti",
}

// generateBotName nimmt nur Bausteine, die sich auch abgekürzt von allen Namen in
// taken unterscheiden. So meint "purple" oder "wiz" immer genau einen.
func generateBotName(taken []string) string {
	var takenParts []string
	for _, name := range taken {
		takenParts = append(takenParts, nameParts(name)...)
	}
	pick := func(words []string) string {
		free := slices.DeleteFunc(slices.Clone(words), func(word string) bool {
			return slices.ContainsFunc(takenParts, func(part string) bool {
				return commonPrefix(strings.ToLower(word), part) >= minNickname || part == strings.ToLower(word)
			})
		})
		if len(free) == 0 {
			free = words
		}
		return free[rand.Intn(len(free))]
	}

	number := rand.Intn(989) + 10 // immer zwei- oder dreistellig
	return fmt.Sprintf("%s%s%d", pick(nameAdjectives), pick(nameNouns), number)
}

const minNickname = 3 // "wiz" reicht, "wi" nicht

// nameParts zerlegt "PurpleWizard597" in "purple" und "wizard".
func nameParts(name string) []string {
	var parts []string
	var part []rune
	flush := func() {
		if len(part) > 1 {
			parts = append(parts, strings.ToLower(string(part)))
		}
		part = nil
	}
	previousLower := false
	for _, r := range name {
		if !unicode.IsLetter(r) || unicode.IsUpper(r) && previousLower {
			flush()
		}
		if unicode.IsLetter(r) {
			part = append(part, r)
		}
		previousLower = unicode.IsLower(r)
	}
	flush()
	return parts
}

func commonPrefix(a, b string) int {
	n := 0
	for n < len(a) && n < len(b) && a[n] == b[n] {
		n++
	}
	return n
}
