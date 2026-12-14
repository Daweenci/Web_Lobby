package main

import (
	"fmt"
	"testing"
	"time"
)

func unread(welcome message, friendID string) int {
	n, _ := welcome["unreadMessages"].(map[string]any)[friendID].(float64)
	return int(n)
}

func (c *client) openChat(friendID string) []any {
	c.t.Helper()
	c.send("open_private_chat", message{"friendID": friendID})
	return c.expect("private_chat")["messages"].([]any)
}

func TestPrivateMessageReachesBoth(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	a.send("send_private_message", message{"friendID": b.id, "content": " hi "})
	for receiver, friend := range map[*client]*client{a: b, b: a} {
		m := receiver.expect("private_message")
		msg := m["message"].(map[string]any)
		if m["friendID"] != friend.id || msg["senderID"] != a.id || msg["content"] != "hi" {
			t.Errorf("%s got %v", receiver.name, m)
		}
	}
}

func TestOfflineFriendSeesMessagesLater(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	b.conn.Close()
	a.expect("friend_online_status")
	for i := range 3 {
		a.send("send_private_message", message{"friendID": b.id, "content": fmt.Sprint(i)})
		a.expect("private_message")
	}

	b2, welcome := b.reconnect()
	if n := unread(welcome, a.id); n != 3 {
		t.Errorf("%d unread messages, want 3", n)
	}
	chat := b2.openChat(a.id)
	if len(chat) != 3 || chat[0].(map[string]any)["content"] != "0" {
		t.Errorf("wrong chat: %v", chat)
	}

	b2.send("read_private_chat", message{"friendID": a.id})
	b2.expectAlive()
	_, welcome = b2.reconnect()
	if n := unread(welcome, a.id); n != 0 {
		t.Errorf("%d unread messages after reading, want 0", n)
	}
	// Eigene Nachrichten zählen für den Absender nie als ungelesen
	if _, welcome = a.reconnect(); unread(welcome, b.id) != 0 {
		t.Error("sender has unread messages")
	}
}

func TestOnlyFriendsCanWrite(t *testing.T) {
	a, b := newUser(t), newUser(t)
	a.send("send_private_message", message{"friendID": b.id, "content": "hi"})
	a.expect("error")
	b.expectNone("private_message")
	if chat := a.openChat(b.id); len(chat) != 0 {
		t.Errorf("chat with a stranger: %v", chat)
	}
}

func TestPrivateChatKeepsLastMessages(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	for i := range maxPrivateMessages + 5 {
		if _, err := savePrivateMessage(a.id, b.id, fmt.Sprint(i)); err != nil {
			t.Fatal(err)
		}
	}
	chat := b.openChat(a.id)
	if len(chat) != maxPrivateMessages || chat[0].(map[string]any)["content"] != "5" {
		t.Errorf("%d messages, first %v", len(chat), chat[0])
	}
}

func TestRemovingFriendDeletesChat(t *testing.T) {
	a, b := newUser(t), newUser(t)
	befriend(a, b)
	a.send("send_private_message", message{"friendID": b.id, "content": "hi"})
	b.expect("private_message")
	a.send("remove_friend", message{"friendID": b.id})
	if a.find("friend_removed", 3*time.Second) == nil {
		t.Fatal("friend with chat can't be removed")
	}
	befriend(a, b)
	if chat := a.openChat(b.id); len(chat) != 0 {
		t.Errorf("old chat is back: %v", chat)
	}
}

func TestOnlyFriendsSeeTyping(t *testing.T) {
	a, b, stranger := newUser(t), newUser(t), newUser(t)
	befriend(a, b)
	stranger.send("private_typing", message{"friendID": b.id, "isTyping": true})
	stranger.expectAlive()
	a.send("private_typing", message{"friendID": b.id, "isTyping": true})
	if m := b.expect("friend_typing"); m["friendID"] != a.id || m["isTyping"] != true {
		t.Errorf("got %v", m)
	}
}
