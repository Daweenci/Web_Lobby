import { toast } from 'sonner';
import { t, tServer } from '@/i18n';
import { useStore } from '@/store';
import { MessageTypes, type Player } from '@/structs';
import type { Handlers, Send } from './types';

// Freunde: Anfragen, Liste, wer online ist, und die privaten Chats

// Wer tippt, meldet sich alle zwei Sekunden. Bleibt das aus, verschwindet die Anzeige
const TYPING_TIMEOUT = 5000;
const typingTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

function showFriendTyping(friendID: string, isTyping: boolean) {
  const { setFriendTyping } = useStore.getState();
  clearTimeout(typingTimeouts.get(friendID));
  if (isTyping) typingTimeouts.set(friendID, setTimeout(() => setFriendTyping(friendID, false), TYPING_TIMEOUT));
  setFriendTyping(friendID, isTyping);
}

const stillListed = (prev: Player[], next: Player[]) => prev.filter((p) => !next.some((n) => n.id === p.id));

export const friendHandlers: Handlers = {
  [MessageTypes.ResponsePendingFriendRequests]: (data) => {
    const stillPending: Player[] = data.pendingFriendRequests;
    stillListed(useStore.getState().pendingFriendRequests, stillPending)
      .forEach((r) => toast.dismiss(`friend-request-${r.id}`));
    useStore.getState().setPendingFriendRequests(stillPending);
  },

  [MessageTypes.ResponseFriendsList]: (data) => {
    useStore.getState().setFriendsList(data.friendsList);
  },

  [MessageTypes.ResponseFriendRequestSent]: (data) => {
    const msg = tServer(data.code, data.params, data.message);
    if (data.success) toast(msg);
    else useStore.getState().setFormError('friendName', msg);
  },

  [MessageTypes.ResponseFriendRequestReceived]: (data) => {
    useStore.getState().addPendingFriendRequest(data.player);

    // Beantwortet wird in der Seitenleiste
    toast(t('toast.friendRequestReceived', { name: data.player.name }), {
      id: `friend-request-${data.player.id}`,
    });
  },

  [MessageTypes.ResponseFriendRequestAccepted]: (data) => {
    useStore.getState().addFriend(data.friend);
    toast(t('toast.friendAccepted', { name: data.friend.name }));
  },

  [MessageTypes.ResponseFriendOnlineStatus]: (data) => {
    useStore.getState().updateFriendStatus(data.friend);
    toast(data.friend.isOnline
      ? t('toast.friendOnline', { name: data.friend.name })
      : t('toast.friendOffline', { name: data.friend.name }));
  },

  [MessageTypes.ResponseFriendRemoved]: (data) => {
    const friend = useStore.getState().friendsList.find((f) => f.id === data.friendID);
    useStore.getState().removeFriend(data.friendID);
    toast(t('toast.friendRemoved', { name: friend?.name ?? '' }));
  },

  [MessageTypes.ResponsePrivateChat]: (data) => {
    useStore.getState().setPrivateChat(data.friendID, data.messages);
  },

  [MessageTypes.ResponsePrivateMessage]: (data) => {
    useStore.getState().addPrivateMessage(data.friendID, data.message);
    if (data.message.senderID === data.friendID) showFriendTyping(data.friendID, false);
  },

  [MessageTypes.ResponseFriendTyping]: (data) => {
    showFriendTyping(data.friendID, data.isTyping);
  },
};

export const friendRequests = (sendMessage: Send) => ({
  addFriend: (friendName: string) =>
    sendMessage({ type: MessageTypes.RequestAddFriend, friendName }),

  removeFriend: (friendID: string) =>
    sendMessage({ type: MessageTypes.RequestRemoveFriend, friendID }),

  acceptFriendRequest: (friendID: string, acceptRequest: boolean) =>
    sendMessage({ type: MessageTypes.RequestAcceptFriendRequest, friendID, acceptRequest }),

  sendPrivateMessage: (friendID: string, content: string) =>
    sendMessage({ type: MessageTypes.RequestSendPrivateMessage, friendID, content }),

  openPrivateChat: (friendID: string) =>
    sendMessage({ type: MessageTypes.RequestOpenPrivateChat, friendID }),

  sendPrivateTyping: (friendID: string, isTyping: boolean) =>
    sendMessage({ type: MessageTypes.RequestPrivateTyping, friendID, isTyping }),

  readPrivateChat: (friendID: string) => {
    useStore.getState().markChatRead(friendID);
    return sendMessage({ type: MessageTypes.RequestReadPrivateChat, friendID });
  },
});
