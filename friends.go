package main

import (
	"errors"
	"log"
)

// Freunde: Anfragen, annehmen, entfernen und wer gerade online ist
func friendRoutes(r router) {
	on(r, RequestAddFriend, sendFriendRequestHandler)
	on(r, RequestAcceptFriendRequest, acceptFriendRequestHandler)
	on(r, RequestRemoveFriend, removeFriendHandler)
}

func sendFriendRequestHandler(player *Player, msg AddFriendRequest) {
	friendID, friendOK := getPlayerIdByName(msg.FriendName)
	if !friendOK {
		sendFriendRequestResult(player, false, CodePlayerNotFound, "Player not found")
		return
	}

	if player.ID == friendID {
		sendFriendRequestResult(player, false, CodeCannotAddSelf, "You cannot add yourself")
		return
	}

	if areFriends(player.ID, friendID) {
		sendFriendRequestResult(player, false, CodeAlreadyFriends, "You are already friends")
		return
	}

	// Hat die andere Person schon angefragt, gilt die Gegenanfrage als Annahme
	if friendRequestExists(friendID, player.ID) {
		answerFriendRequest(player, friendID, true)
		return
	}

	err := createFriendRequest(player.ID, friendID)
	if err != nil {
		if errors.Is(err, ErrFriendRequestExists) {
			sendFriendRequestResult(player, false, CodeFriendReqExists, "Friend request already sent")
			return
		}

		log.Printf("sendFriendRequestHandler: %v", err)
		sendFriendRequestResult(player, false, CodeFriendReqError, "Error creating friend request")
		return
	}

	sendFriendRequestResult(player, true, CodeFriendReqSent, "Friend request sent")

	activePlayersLock.RLock()
	friend, ok := activePlayers[friendID]
	activePlayersLock.RUnlock()
	if !ok {
		log.Println("sendFriendRequestHandler: Friend not online")
		return
	}

	sendResponse(friend, FriendRequestReceivedResponse{
		BaseResponse: newBaseResponse(ResponseFriendRequestReceived),
		Player:       player.toDTO(),
	})
}

func sendFriendRequestResult(player *Player, success bool, code MsgCode, message string) {
	sendResponse(player, FriendRequestSentResponse{
		BaseResponse: newBaseResponse(ResponseFriendRequestSent),
		Success:      success,
		Message:      message,
		Code:         code,
	})
}

func acceptFriendRequestHandler(player *Player, msg AcceptFriendRequestRequest) {
	answerFriendRequest(player, msg.FriendID, msg.AcceptRequest)
}

// answerFriendRequest: player nimmt die Anfrage von friendID an oder lehnt sie ab.
func answerFriendRequest(player *Player, friendID string, acceptRequest bool) {
	playerID := player.ID
	if err := handleFriendRequest(friendID, playerID, acceptRequest); err != nil {
		sendCodeError(player, CodeFriendHandleError, "Error handling friend request", nil)
		log.Printf("answerFriendRequest: %v", err)
		return
	}

	friend, friendOk := getActivePlayer(friendID)
	pendingFriendRequestsPlayer := getPendingFriendRequests(playerID)
	pendingFriendRequestsResponsePlayer := PendingFriendRequestsResponse{
		BaseResponse:          newBaseResponse(ResponsePendingFriendRequests),
		PendingFriendRequests: pendingFriendRequestsPlayer,
	}
	sendResponse(player, pendingFriendRequestsResponsePlayer)
	if acceptRequest {
		friendsListResponse := FriendsListResponse{
			BaseResponse: newBaseResponse(ResponseFriendsList),
			FriendsList:  getFriendsWithOnlineStatus(playerID),
		}
		sendResponse(player, friendsListResponse)
	}

	if !friendOk {
		log.Println("answerFriendRequest: Friend not online")
		return
	}
	pendingFriendRequestsFriend := getPendingFriendRequests(friendID)
	pendingFriendRequestsResponseFriend := PendingFriendRequestsResponse{
		BaseResponse:          newBaseResponse(ResponsePendingFriendRequests),
		PendingFriendRequests: pendingFriendRequestsFriend,
	}
	sendResponse(friend, pendingFriendRequestsResponseFriend)

	if acceptRequest && friendOk {
		friendRequestAcceptedResponse := FriendRequestAcceptedResponse{
			BaseResponse: newBaseResponse(ResponseFriendRequestAccepted),
			Friend:       FriendDTO{PlayerDTO: player.toDTO(), IsOnline: true},
		}
		sendResponse(friend, friendRequestAcceptedResponse)
	}
}

func pingAllFriendsOnlineStatusHandler(playerID string, isOnline bool) {
	player, err := getPlayerByID(playerID)
	if err != nil {
		log.Printf("pingAllFriendsHandler: Error getting player by ID: %v", err)
		return
	}
	friendsList := getFriendsWithOnlineStatus(playerID)
	friendCameOnline := FriendOnlineStatusResponse{
		BaseResponse: newBaseResponse(ResponseFriendOnlineStatus),
		Friend:       FriendDTO{PlayerDTO: PlayerDTO{ID: player.ID, Name: player.Username, Avatar: player.Avatar}, IsOnline: isOnline},
	}

	for _, friend := range friendsList {
		activePlayersLock.RLock()
		friend, ok := activePlayers[friend.ID]
		activePlayersLock.RUnlock()
		if ok {
			sendResponse(friend, friendCameOnline)
		}
	}
}

func getFriendsWithOnlineStatus(playerID string) []FriendDTO {
	friendsList := getFriendsList(playerID)
	friendsListWithOnlineStatus := make([]FriendDTO, len(friendsList))
	for i, f := range friendsList {
		activePlayersLock.RLock()
		_, isOnline := activePlayers[f.ID]
		activePlayersLock.RUnlock()
		friendsListWithOnlineStatus[i] = FriendDTO{PlayerDTO: f, IsOnline: isOnline}
	}
	return friendsListWithOnlineStatus
}

func removeFriendHandler(player *Player, msg RemoveFriendRequest) {
	if err := removeFriend(player.ID, msg.FriendID); err != nil {
		log.Printf("removeFriendHandler: %v", err)
		sendCodeError(player, CodeFriendRemoveError, "Error removing friend", nil)
		return
	}
	sendResponse(player, FriendRemovedResponse{
		BaseResponse: newBaseResponse(ResponseFriendRemoved),
		FriendID:     msg.FriendID,
	})
	if friend, friendOnline := getActivePlayer(msg.FriendID); friendOnline {
		sendResponse(friend, FriendsListResponse{
			BaseResponse: newBaseResponse(ResponseFriendsList),
			FriendsList:  getFriendsWithOnlineStatus(msg.FriendID),
		})
	}
}
