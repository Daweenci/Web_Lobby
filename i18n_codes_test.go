package main

import (
	"os"
	"strings"
	"testing"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/blanked"
	"github.com/Daweenci/Web_Lobby/game"
	"github.com/Daweenci/Web_Lobby/senses"
)

// TestServerMsgCodesInClient stellt sicher, dass jeder Server-Code in client/src/i18n/en.ts
// existiert (de.ts wird bereits durch TypeScript gegen en.ts geprüft).
func TestServerMsgCodesInClient(t *testing.T) {
	raw, err := os.ReadFile("client/src/i18n/en.ts")
	if err != nil {
		t.Fatalf("read en.ts: %v", err)
	}
	src := string(raw)
	seen := map[MsgCode]bool{}
	for _, code := range allMsgCodes {
		if seen[code] {
			t.Errorf("duplicate MsgCode %q in allMsgCodes", code)
		}
		seen[code] = true
		needle := "'" + string(code) + "':"
		if !strings.Contains(src, needle) {
			t.Errorf("server MsgCode %q missing from client/src/i18n/en.ts", code)
		}
	}

	// Alle Spiel-Fehler müssen einem bekannten Code zugeordnet sein
	allGameErrors := []error{
		game.ErrNotRunning, game.ErrFrozen, game.ErrStorm, game.ErrNoCard, game.ErrLocked,
		game.ErrNotPossible, game.ErrWalking, game.ErrStopped, game.ErrNoFigure,
		game.ErrNoTarget, game.ErrRefilling, game.ErrNoEcho, game.ErrFogged,
		senses.ErrNotNow, senses.ErrLocked,
		blanked.ErrNotNow, blanked.ErrIsJudge, blanked.ErrNotJudge, blanked.ErrAlreadyPicked,
		blanked.ErrInvalidCards, blanked.ErrInvalidEntry, blanked.ErrRedrawUsed, blanked.ErrGameOver,
		barkboom.ErrNotRunning, barkboom.ErrNotYourTurn, barkboom.ErrWrongPhase, barkboom.ErrNoCard,
		barkboom.ErrNeedCombo, barkboom.ErrMismatchCombo, barkboom.ErrDefuseAuto, barkboom.ErrNothingToNope,
		barkboom.ErrCannotNopeOwn, barkboom.ErrInvalidTarget, barkboom.ErrTargetNoCards,
		barkboom.ErrInvalidWanted, barkboom.ErrInvalidIndex,
	}
	for _, e := range allGameErrors {
		c := gameErrorCode(e)
		if c == "" || !seen[c] {
			t.Errorf("game error %q mapped to %q (not in allMsgCodes)", e, c)
		}
	}
}
