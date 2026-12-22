package main

import (
	"errors"
	"net/http"
	"strings"

	"github.com/Daweenci/Web_Lobby/barkboom"
	"github.com/Daweenci/Web_Lobby/blanked"
	"github.com/Daweenci/Web_Lobby/game"
	"github.com/Daweenci/Web_Lobby/senses"
)

// MsgCode ist ein stabiler Übersetzungsschlüssel für Meldungen vom Server.
// Der Client schlägt Code + Params in seiner Sprachdatei (en.ts / de.ts) nach;
// der englische Klartext bleibt als Fallback und für bestehende Go-Tests erhalten.
type MsgCode string
type MsgParams map[string]any

const (
	// Auth & Session
	CodeInvalidRequest       MsgCode = "srv.invalidRequest"
	CodeCredentialsRequired  MsgCode = "srv.credentialsRequired"
	CodeInvalidCredentials   MsgCode = "srv.invalidCredentials"
	CodeSessionStartFailed   MsgCode = "srv.sessionStartFailed"
	CodeLoginSuccess         MsgCode = "srv.loginSuccess"
	CodeRegisterSuccess      MsgCode = "srv.registerSuccess"
	CodeRegisterFailed       MsgCode = "srv.registerFailed"
	CodeUsernameTaken        MsgCode = "srv.usernameTaken"
	CodePasswordTooLongBytes MsgCode = "srv.passwordTooLongBytes"
	CodeWelcomeBack          MsgCode = "srv.welcomeBack"
	CodeUnauthorized         MsgCode = "srv.unauthorized"

	// Router / Protokoll
	CodeUnknownMessageType MsgCode = "srv.unknownMessageType"
	CodeInvalidFormat      MsgCode = "srv.invalidFormat"

	// Lobby & Admin
	CodeOnlyAdmin          MsgCode = "srv.onlyAdmin"
	CodeNotWhilePlaying    MsgCode = "srv.notWhilePlaying"
	CodeUnknownGame        MsgCode = "srv.unknownGame"
	CodeWaitGameOver       MsgCode = "srv.waitGameOver"
	CodePickOneCategory    MsgCode = "srv.pickOneCategory"
	CodeRoundsRange        MsgCode = "srv.roundsRange"
	CodeBombsRange         MsgCode = "srv.bombsRange"
	CodeInvalidInsertMode  MsgCode = "srv.invalidInsertMode"
	CodeLobbyNameRequired  MsgCode = "srv.lobbyNameRequired"
	CodeLobbyNameTooLong   MsgCode = "srv.lobbyNameTooLong"
	CodePlayerCountRange   MsgCode = "srv.playerCountRange"
	CodePasswordMinLength  MsgCode = "srv.passwordMinLength"
	CodePasswordTooLong    MsgCode = "srv.passwordTooLong"
	CodeTooManyPlayers     MsgCode = "srv.tooManyPlayers"
	CodePrivateNeedsPass   MsgCode = "srv.privateNeedsPassword"
	CodeCannotKick         MsgCode = "srv.cannotKick"
	CodeKickedByAdmin      MsgCode = "srv.kickedByAdmin"
	CodePlayerNotInLobby   MsgCode = "srv.playerNotInLobby"
	CodeOnlyAdminBots      MsgCode = "srv.onlyAdminBots"
	CodeLobbyNoLongerExist MsgCode = "srv.lobbyNoLongerExists"
	CodeIncorrectPassword  MsgCode = "srv.incorrectPassword"
	CodeLobbyFull          MsgCode = "srv.lobbyFull"
	CodeLeaveLobbyFirst    MsgCode = "srv.leaveLobbyFirst"
	CodeNotInThisLobby     MsgCode = "srv.notInThisLobby"
	CodeOnlyInviteFriends  MsgCode = "srv.onlyInviteFriends"
	CodePlayerNotOnline    MsgCode = "srv.playerNotOnline"
	CodePlayerAlreadyHere  MsgCode = "srv.playerAlreadyInLobby"
	CodeInviteAlreadySent  MsgCode = "srv.inviteAlreadySent"
	CodeInviteSent         MsgCode = "srv.inviteSent"
	CodeInvalidArchetype   MsgCode = "srv.invalidArchetype"
	CodeAdminNeedsBotKey   MsgCode = "srv.adminNeedsBotKey"

	// Freunde & Privat-Chat
	CodePlayerNotFound     MsgCode = "srv.playerNotFound"
	CodeCannotAddSelf      MsgCode = "srv.cannotAddSelf"
	CodeAlreadyFriends     MsgCode = "srv.alreadyFriends"
	CodeFriendReqExists    MsgCode = "srv.friendReqExists"
	CodeFriendReqError     MsgCode = "srv.friendReqError"
	CodeFriendReqSent      MsgCode = "srv.friendReqSent"
	CodeFriendHandleError  MsgCode = "srv.friendHandleError"
	CodeFriendRemoveError  MsgCode = "srv.friendRemoveError"
	CodeMessageTooLong     MsgCode = "srv.messageTooLong"
	CodeOnlyMessageFriends MsgCode = "srv.onlyMessageFriends"
	CodeMessageSendFailed  MsgCode = "srv.messageSendFailed"
	CodeChatLoadFailed     MsgCode = "srv.chatLoadFailed"

	// Profil, Bilder, Theme, API-Key & Gemini
	CodeUnknownAvatar        MsgCode = "srv.unknownAvatar"
	CodeSaveAvatarFailed     MsgCode = "srv.saveAvatarFailed"
	CodePictureTooLarge      MsgCode = "srv.pictureTooLarge"
	CodePictureNotUsable     MsgCode = "srv.pictureNotUsable"
	CodeUploadFailed         MsgCode = "srv.uploadFailed"
	CodeSavePictureFailed    MsgCode = "srv.savePictureFailed"
	CodeUnknownTheme         MsgCode = "srv.unknownTheme"
	CodeSaveThemeFailed      MsgCode = "srv.saveThemeFailed"
	CodeSaveSettingFailed    MsgCode = "srv.saveSettingFailed"
	CodeSaveAPIKeyFailed     MsgCode = "srv.saveApiKeyFailed"
	CodeAddAPIKeyFirst       MsgCode = "srv.addApiKeyFirst"
	CodeOnlyAdminChange      MsgCode = "srv.onlyAdminChange"
	CodeGeminiUnreadable     MsgCode = "srv.geminiUnreadable"
	CodeGeminiTimeout        MsgCode = "srv.geminiTimeout"
	CodeGeminiBadRequest     MsgCode = "srv.geminiBadRequest"
	CodeGeminiBadKey         MsgCode = "srv.geminiBadKey"
	CodeGeminiQuota          MsgCode = "srv.geminiQuota"
	CodeGeminiOverloaded     MsgCode = "srv.geminiOverloaded"
	CodeBotsCantAnswer       MsgCode = "srv.botsCantAnswer"
	CodeBlankedGeminiPick    MsgCode = "srv.blankedGeminiPick"
	CodeBlankedGeminiJudge   MsgCode = "srv.blankedGeminiJudge"

	// Match & Spectate
	CodeGameEndedNoPlayers MsgCode = "srv.gameEndedNoPlayers"
	CodeGameEndedNoKey     MsgCode = "srv.gameEndedNoKey"
	CodeLeftGameBot        MsgCode = "srv.leftGameBot"
	CodeLostConnBot        MsgCode = "srv.lostConnBot"
	CodeBackTakesOver      MsgCode = "srv.backTakesOver"
	CodeIsWatching         MsgCode = "srv.isWatching"

	// Card Ludo Ablehnungen
	CodeLudoNotRunning  MsgCode = "srv.ludo.notRunning"
	CodeLudoFrozen      MsgCode = "srv.ludo.frozen"
	CodeLudoStorm       MsgCode = "srv.ludo.storm"
	CodeLudoNoCard      MsgCode = "srv.ludo.noCard"
	CodeLudoLocked      MsgCode = "srv.ludo.locked"
	CodeLudoNotPossible MsgCode = "srv.ludo.notPossible"
	CodeLudoWalking     MsgCode = "srv.ludo.walking"
	CodeLudoStopped     MsgCode = "srv.ludo.stopped"
	CodeLudoNoFigure    MsgCode = "srv.ludo.noFigure"
	CodeLudoNoTarget    MsgCode = "srv.ludo.noTarget"
	CodeLudoRefilling   MsgCode = "srv.ludo.refilling"
	CodeLudoNoEcho      MsgCode = "srv.ludo.noEcho"
	CodeLudoFogged      MsgCode = "srv.ludo.fogged"

	// Sense Check Ablehnungen
	CodeSensesNotNow MsgCode = "srv.senses.notNow"
	CodeSensesLocked MsgCode = "srv.senses.locked"

	// Blackout Ablehnungen
	CodeBlankedNotNow        MsgCode = "srv.blanked.notNow"
	CodeBlankedIsJudge       MsgCode = "srv.blanked.isJudge"
	CodeBlankedNotJudge      MsgCode = "srv.blanked.notJudge"
	CodeBlankedAlreadyPicked MsgCode = "srv.blanked.alreadyPicked"
	CodeBlankedInvalidCards  MsgCode = "srv.blanked.invalidCards"
	CodeBlankedInvalidEntry  MsgCode = "srv.blanked.invalidEntry"
	CodeBlankedRedrawUsed    MsgCode = "srv.blanked.redrawUsed"
	CodeBlankedGameOver      MsgCode = "srv.blanked.gameOver"

	// Bark & Boom Ablehnungen
	CodeBarkNotRunning    MsgCode = "srv.bark.notRunning"
	CodeBarkNotYourTurn   MsgCode = "srv.bark.notYourTurn"
	CodeBarkWrongPhase    MsgCode = "srv.bark.wrongPhase"
	CodeBarkNoCard        MsgCode = "srv.bark.noCard"
	CodeBarkNeedCombo     MsgCode = "srv.bark.needCombo"
	CodeBarkMismatchCombo MsgCode = "srv.bark.mismatchCombo"
	CodeBarkDefuseAuto    MsgCode = "srv.bark.defuseAuto"
	CodeBarkNothingToNope MsgCode = "srv.bark.nothingToNope"
	CodeBarkCannotNopeOwn MsgCode = "srv.bark.cannotNopeOwn"
	CodeBarkInvalidTarget MsgCode = "srv.bark.invalidTarget"
	CodeBarkTargetNoCards MsgCode = "srv.bark.targetNoCards"
	CodeBarkInvalidWanted    MsgCode = "srv.bark.invalidWanted"
	CodeBarkInvalidIndex     MsgCode = "srv.bark.invalidIndex"
	CodeBarkNeedFiveDistinct MsgCode = "srv.bark.needFiveDistinct"
	CodeBarkDiscardMissing   MsgCode = "srv.bark.discardMissing"
)

// allMsgCodes wird von i18n_codes_test.go gegen client/src/i18n/en.ts geprüft,
// damit kein Server-Code jemals ohne Übersetzung bleibt.
var allMsgCodes = []MsgCode{
	CodeInvalidRequest, CodeCredentialsRequired, CodeInvalidCredentials, CodeSessionStartFailed,
	CodeLoginSuccess, CodeRegisterSuccess, CodeRegisterFailed, CodeUsernameTaken,
	CodePasswordTooLongBytes, CodeWelcomeBack, CodeUnauthorized,
	CodeUnknownMessageType, CodeInvalidFormat,
	CodeOnlyAdmin, CodeNotWhilePlaying, CodeUnknownGame, CodeWaitGameOver,
	CodePickOneCategory, CodeRoundsRange, CodeBombsRange, CodeInvalidInsertMode, CodeLobbyNameRequired, CodeLobbyNameTooLong,
	CodePlayerCountRange, CodePasswordMinLength, CodePasswordTooLong, CodeTooManyPlayers,
	CodePrivateNeedsPass, CodeCannotKick, CodeKickedByAdmin, CodePlayerNotInLobby,
	CodeOnlyAdminBots, CodeLobbyNoLongerExist, CodeIncorrectPassword, CodeLobbyFull,
	CodeLeaveLobbyFirst, CodeNotInThisLobby, CodeOnlyInviteFriends, CodePlayerNotOnline,
	CodePlayerAlreadyHere, CodeInviteAlreadySent, CodeInviteSent, CodeInvalidArchetype,
	CodeAdminNeedsBotKey,
	CodePlayerNotFound, CodeCannotAddSelf, CodeAlreadyFriends, CodeFriendReqExists,
	CodeFriendReqError, CodeFriendReqSent, CodeFriendHandleError, CodeFriendRemoveError,
	CodeMessageTooLong, CodeOnlyMessageFriends, CodeMessageSendFailed, CodeChatLoadFailed,
	CodeUnknownAvatar, CodeSaveAvatarFailed, CodePictureTooLarge, CodePictureNotUsable,
	CodeUploadFailed, CodeSavePictureFailed, CodeUnknownTheme, CodeSaveThemeFailed,
	CodeSaveSettingFailed, CodeSaveAPIKeyFailed, CodeAddAPIKeyFirst, CodeOnlyAdminChange,
	CodeGeminiUnreadable, CodeGeminiTimeout, CodeGeminiBadRequest, CodeGeminiBadKey,
	CodeGeminiQuota, CodeGeminiOverloaded, CodeBotsCantAnswer,
	CodeBlankedGeminiPick, CodeBlankedGeminiJudge,
	CodeGameEndedNoPlayers, CodeGameEndedNoKey, CodeLeftGameBot, CodeLostConnBot,
	CodeBackTakesOver, CodeIsWatching,
	CodeLudoNotRunning, CodeLudoFrozen, CodeLudoStorm, CodeLudoNoCard, CodeLudoLocked,
	CodeLudoNotPossible, CodeLudoWalking, CodeLudoStopped, CodeLudoNoFigure,
	CodeLudoNoTarget, CodeLudoRefilling, CodeLudoNoEcho, CodeLudoFogged,
	CodeSensesNotNow, CodeSensesLocked,
	CodeBlankedNotNow, CodeBlankedIsJudge, CodeBlankedNotJudge, CodeBlankedAlreadyPicked,
	CodeBlankedInvalidCards, CodeBlankedInvalidEntry, CodeBlankedRedrawUsed, CodeBlankedGameOver,
	CodeBarkNotRunning, CodeBarkNotYourTurn, CodeBarkWrongPhase, CodeBarkNoCard,
	CodeBarkNeedCombo, CodeBarkMismatchCombo, CodeBarkDefuseAuto, CodeBarkNothingToNope,
	CodeBarkCannotNopeOwn, CodeBarkInvalidTarget, CodeBarkTargetNoCards,
	CodeBarkInvalidWanted, CodeBarkInvalidIndex, CodeBarkNeedFiveDistinct, CodeBarkDiscardMissing,
}

type codedText struct {
	text   string
	code   MsgCode
	params MsgParams
}

func sendCodeError(player *Player, code MsgCode, fallback string, params MsgParams) {
	sendResponse(player, ErrorResponse{
		BaseResponse: newBaseResponse(ResponseError),
		Error:        fallback,
		Code:         code,
		Params:       params,
	})
}

func sendCodedError(player *Player, c codedText) {
	sendCodeError(player, c.code, c.text, c.params)
}

func sendCodeErrorToID(playerID string, code MsgCode, fallback string, params MsgParams) {
	if player, ok := getActivePlayer(playerID); ok {
		sendCodeError(player, code, fallback, params)
	}
}

func sendGameRejected(player *Player, err error) {
	sendResponse(player, GameRejectedResponse{
		BaseResponse: newBaseResponse(ResponseGameRejected),
		Message:      err.Error(),
		Code:         gameErrorCode(err),
	})
}

func gameErrorCode(err error) MsgCode {
	switch {
	case errors.Is(err, game.ErrNotRunning):
		return CodeLudoNotRunning
	case errors.Is(err, game.ErrFrozen):
		return CodeLudoFrozen
	case errors.Is(err, game.ErrStorm):
		return CodeLudoStorm
	case errors.Is(err, game.ErrNoCard):
		return CodeLudoNoCard
	case errors.Is(err, game.ErrLocked):
		return CodeLudoLocked
	case errors.Is(err, game.ErrNotPossible):
		return CodeLudoNotPossible
	case errors.Is(err, game.ErrWalking):
		return CodeLudoWalking
	case errors.Is(err, game.ErrStopped):
		return CodeLudoStopped
	case errors.Is(err, game.ErrNoFigure):
		return CodeLudoNoFigure
	case errors.Is(err, game.ErrNoTarget):
		return CodeLudoNoTarget
	case errors.Is(err, game.ErrRefilling):
		return CodeLudoRefilling
	case errors.Is(err, game.ErrNoEcho):
		return CodeLudoNoEcho
	case errors.Is(err, game.ErrFogged):
		return CodeLudoFogged
	case errors.Is(err, senses.ErrNotNow):
		return CodeSensesNotNow
	case errors.Is(err, senses.ErrLocked):
		return CodeSensesLocked
	case errors.Is(err, blanked.ErrNotNow):
		return CodeBlankedNotNow
	case errors.Is(err, blanked.ErrIsJudge):
		return CodeBlankedIsJudge
	case errors.Is(err, blanked.ErrNotJudge):
		return CodeBlankedNotJudge
	case errors.Is(err, blanked.ErrAlreadyPicked):
		return CodeBlankedAlreadyPicked
	case errors.Is(err, blanked.ErrInvalidCards):
		return CodeBlankedInvalidCards
	case errors.Is(err, blanked.ErrInvalidEntry):
		return CodeBlankedInvalidEntry
	case errors.Is(err, blanked.ErrRedrawUsed):
		return CodeBlankedRedrawUsed
	case errors.Is(err, blanked.ErrGameOver):
		return CodeBlankedGameOver
	case errors.Is(err, barkboom.ErrNotRunning):
		return CodeBarkNotRunning
	case errors.Is(err, barkboom.ErrNotYourTurn):
		return CodeBarkNotYourTurn
	case errors.Is(err, barkboom.ErrWrongPhase):
		return CodeBarkWrongPhase
	case errors.Is(err, barkboom.ErrNoCard):
		return CodeBarkNoCard
	case errors.Is(err, barkboom.ErrNeedCombo):
		return CodeBarkNeedCombo
	case errors.Is(err, barkboom.ErrMismatchCombo):
		return CodeBarkMismatchCombo
	case errors.Is(err, barkboom.ErrDefuseAuto):
		return CodeBarkDefuseAuto
	case errors.Is(err, barkboom.ErrNothingToNope):
		return CodeBarkNothingToNope
	case errors.Is(err, barkboom.ErrCannotNopeOwn):
		return CodeBarkCannotNopeOwn
	case errors.Is(err, barkboom.ErrInvalidTarget):
		return CodeBarkInvalidTarget
	case errors.Is(err, barkboom.ErrTargetNoCards):
		return CodeBarkTargetNoCards
	case errors.Is(err, barkboom.ErrInvalidWanted):
		return CodeBarkInvalidWanted
	case errors.Is(err, barkboom.ErrInvalidIndex):
		return CodeBarkInvalidIndex
	case errors.Is(err, barkboom.ErrNeedFiveDistinct):
		return CodeBarkNeedFiveDistinct
	case errors.Is(err, barkboom.ErrDiscardMissing):
		return CodeBarkDiscardMissing
	default:
		return ""
	}
}

func geminiErrorCode(err error) (MsgCode, string) {
	if errors.Is(err, errBadScript) {
		return CodeGeminiUnreadable, "Google Gemini sent an unreadable response"
	}
	var apiErr *geminiError
	if !errors.As(err, &apiErr) {
		return CodeGeminiTimeout, "Google Gemini timed out or is unreachable right now"
	}
	switch apiErr.Status {
	case http.StatusBadRequest:
		if !strings.Contains(apiErr.Message, "API key") {
			return CodeGeminiBadRequest, "Google Gemini did not accept the request"
		}
		return CodeGeminiBadKey, "Google Gemini rejected the API key"
	case http.StatusUnauthorized, http.StatusForbidden:
		return CodeGeminiBadKey, "Google Gemini rejected the API key"
	case http.StatusTooManyRequests:
		return CodeGeminiQuota, "Google Gemini quota for this API key is used up"
	default:
		return CodeGeminiOverloaded, "Google Gemini is currently overloaded or down"
	}
}

// Hilfsfunktion für die Lobby-Einstellungsprüfung mit Code + Params
func lobbySettingErr(code MsgCode, text string, params MsgParams) codedText {
	return codedText{code: code, text: text, params: params}
}
