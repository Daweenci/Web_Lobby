import { create } from 'zustand';
import { resolveAvatar } from './avatars';
import type { Bot, BotPreset, broadcastedLobby, ChatMessage, Friend, friendRequest, LobbyInvite, PageType, Player, PrivateMessage, TypingPlayer, yourLobby } from './structs';
import { Page } from './structs';
import { useGame } from './game/gameStore';

// Fehler, die erst der Server feststellt und die unter dem Feld stehen
export type FormErrors = { friendName: string; joinPassword: string; apiKey: string };

const MAX_PRIVATE_MESSAGES = 100; // wie auf dem Server

export interface Store {
    player: Player;
    broadcastedLobbies: broadcastedLobby[];
    lobby: yourLobby;
    pendingFriendRequests: friendRequest[];
    friendsList: Friend[];
    currentPage: PageType;
    pendingInvites: LobbyInvite[];
    chatMessages: ChatMessage[];
    typingPlayers: TypingPlayer[];
    botCreating: boolean;
    hasApiKey: boolean; // den Key selbst kennt nur der Server
    keySaver: boolean; // schont Gemini-Quota (keine ungeprompteten Bot-Kommentare)
    ownPicture: string; // zuletzt hochgeladenes Bild oder ''
    memberAvatars: Record<string, string>; // alle, die in dieser Lobby waren, für den Chat

    typingFriends: string[]; // IDs, für die privaten Chats
    privateChats: Record<string, PrivateMessage[]>; // je Freund, nur geladene
    unreadMessages: Record<string, number>; // je Freund
    botPresets: BotPreset[];
    formErrors: FormErrors;

    setPlayer: (player: Player) => void;
    setBroadcastedLobbies: (lobbies: broadcastedLobby[]) => void;
    upsertBroadcastedLobby: (lobby: broadcastedLobby) => void;
    removeBroadcastedLobby: (lobbyID: string) => void;
    setLobby: (lobby: yourLobby) => void;
    setPendingFriendRequests: (requests: friendRequest[]) => void;
    setFriendsList: (friends: Friend[]) => void;
    setPage: (page: PageType) => void;
    setPendingInvites: (invites: LobbyInvite[]) => void;
    setChatMessages: (messages: ChatMessage[]) => void;
    setTypingPlayers: (players: TypingPlayer[]) => void;

    enterLobby: (data: { lobby: yourLobby; chatMessages?: ChatMessage[] }) => void;
    resetLobbyState: (page: PageType) => void;
    resetSession: () => void;

    addPendingFriendRequest: (request: friendRequest) => void;
    removePendingFriendRequest: (id: string) => void;

    addFriend: (friend: Friend) => void;
    updateFriendStatus: (friend: Friend) => void;

    addInvite: (invite: LobbyInvite) => void;
    removeInvite: (lobbyID: string) => void;

    addChatMessage: (msg: ChatMessage) => void;
    clearChat: () => void;

    addTypingPlayer: (player: TypingPlayer) => void;
    removeTypingPlayer: (playerID: string) => void;
    clearTypingPlayers: () => void;

    setBotCreating: (creating: boolean) => void;
    setHasApiKey: (hasApiKey: boolean) => void;
    setKeySaver: (keySaver: boolean) => void;
    setOwnPicture: (ownPicture: string) => void;
    changeAvatar: (playerID: string, avatar: string) => void;
    addBot: (bot: Bot) => void;
    removeBot: (botID: string) => void;

    removeFriend: (friendID: string) => void;

    setFriendTyping: (friendID: string, isTyping: boolean) => void;
    resetPrivateChats: (unreadMessages: Record<string, number>) => void;
    setPrivateChat: (friendID: string, messages: PrivateMessage[]) => void;
    addPrivateMessage: (friendID: string, message: PrivateMessage) => void;
    markChatRead: (friendID: string) => void;
    setBotPresets: (presets: BotPreset[]) => void;
    setFormError: (field: keyof FormErrors, message: string) => void;
}

const withMembers = (known: Record<string, string>, lobby: yourLobby) => ({
    ...known,
    ...Object.fromEntries((lobby.players ?? []).map((p) => [p.id, resolveAvatar(p.id, p.avatar)])),
    ...Object.fromEntries((lobby.bots ?? []).map((b) => [b.id, b.avatar])),
});

export const useStore = create<Store>((set, get, api) => ({
    player: {} as Player,
    broadcastedLobbies: [],
    lobby: {} as yourLobby,
    pendingFriendRequests: [],
    friendsList: [],
    currentPage: Page.Auth,
    pendingInvites: [],
    chatMessages: [],
    typingPlayers: [],
    botCreating: false,
    hasApiKey: false,
    keySaver: false,
    ownPicture: '',
    memberAvatars: {},
    typingFriends: [],
    privateChats: {},
    unreadMessages: {},
    botPresets: [],
    formErrors: { friendName: '', joinPassword: '', apiKey: '' },

    setPlayer: (player) => set({ player }),
    setBroadcastedLobbies: (lobbies) => set({ broadcastedLobbies: lobbies }),

    upsertBroadcastedLobby: (lobby) =>
        set((state) => ({
        broadcastedLobbies: state.broadcastedLobbies.some((l) => l.id === lobby.id)
            ? state.broadcastedLobbies.map((l) => (l.id === lobby.id ? lobby : l))
            : [...state.broadcastedLobbies, lobby],
        })),

    removeBroadcastedLobby: (lobbyID) =>
        set((state) => ({
        broadcastedLobbies: state.broadcastedLobbies.filter((l) => l.id !== lobbyID),
        })),

    setLobby: (lobby) => set((state) => ({ lobby, memberAvatars: withMembers(state.memberAvatars, lobby) })),
    setPendingFriendRequests: (requests) => set({ pendingFriendRequests: requests }),
    // Mit einer Freundschaft endet auch der Chat
    setFriendsList: (friends) =>
        set((state) => {
        const isFriend = ([id]: [string, unknown]) => friends.some((f) => f.id === id);
        return {
            friendsList: friends,
            privateChats: Object.fromEntries(Object.entries(state.privateChats).filter(isFriend)),
            unreadMessages: Object.fromEntries(Object.entries(state.unreadMessages).filter(isFriend)),
        };
        }),
    setPage: (page) => set({ currentPage: page }),
    setPendingInvites: (invites) => set({ pendingInvites: invites }),
    setChatMessages: (messages) => set({ chatMessages: messages }),
    setTypingPlayers: (players) => set({ typingPlayers: players }),

    enterLobby: ({
        lobby,
        chatMessages,
        }: {
        lobby: yourLobby;
        chatMessages?: ChatMessage[];
        }) => {
        useGame.getState().reset(); // läuft ein Spiel, schickt der Server es gleich danach
        set({
            lobby,
            memberAvatars: withMembers({}, lobby),
            chatMessages: chatMessages ?? [],
            typingPlayers: [],
            botCreating: false,
            currentPage: Page.InLobby,
        });
        },

    resetLobbyState: (page: PageType) => {
        useGame.getState().reset();
        set({
            lobby: {} as yourLobby,
            chatMessages: [],
            typingPlayers: [],
            botCreating: false,
            currentPage: page,
        });
    },

    // Alles zurück auf Anfang, damit der nächste Login keine Daten des vorigen Kontos sieht
    resetSession: () => {
        useGame.getState().reset();
        set(api.getInitialState(), true);
    },

    addPendingFriendRequest: (request) =>
        set((state) => ({
        pendingFriendRequests: [...state.pendingFriendRequests.filter((r) => r.id !== request.id), request],
        })),

    removePendingFriendRequest: (id) =>
        set((state) => ({
        pendingFriendRequests: state.pendingFriendRequests.filter((r) => r.id !== id),
        })),

    addFriend: (friend) =>
        set((state) => ({
        friendsList: [...state.friendsList.filter((f) => f.id !== friend.id), friend],
        })),

    updateFriendStatus: (friend) =>
        set((state) => ({
        friendsList: state.friendsList.map((f) =>
            f.id === friend.id ? friend : f
        ),
        })),

    addInvite: (invite) =>
        set((state) => ({
        pendingInvites: [...state.pendingInvites, invite],
        })),

    removeInvite: (lobbyID) =>
        set((state) => ({
        pendingInvites: state.pendingInvites.filter((i) => i.lobbyID !== lobbyID),
        })),

    addChatMessage: (msg) =>
        set((state) => ({
        chatMessages: [...state.chatMessages, msg],
        })),

    clearChat: () => set({ chatMessages: [] }),

    addTypingPlayer: (player) =>
        set((state) => {
        if (state.typingPlayers.find((p) => p.playerID === player.playerID)) {
            return state;
        }
        return {
            typingPlayers: [...state.typingPlayers, player],
        };
        }),

    removeTypingPlayer: (playerID) =>
        set((state) => ({
        typingPlayers: state.typingPlayers.filter((p) => p.playerID !== playerID),
        })),

    clearTypingPlayers: () => set({ typingPlayers: [] }),

    setBotCreating: (creating) => set({ botCreating: creating }),
    setHasApiKey: (hasApiKey) => set({ hasApiKey }),
    setKeySaver: (keySaver) => set({ keySaver }),
    setOwnPicture: (ownPicture) => set({ ownPicture }),

    // Die Lobby schickt der Server in so einem Fall selbst neu
    changeAvatar: (playerID, avatar) =>
        set((state) => ({
        player: state.player.id === playerID ? { ...state.player, avatar } : state.player,
        friendsList: state.friendsList.map((f) => (f.id === playerID ? { ...f, avatar } : f)),
        })),

    addBot: (bot) =>
        set((state) => {
        if (!state.lobby) return state;
        return {
            lobby: {
            ...state.lobby,
            bots: [...state.lobby.bots, bot],
            },
        };
        }),

    removeBot: (botID) =>
        set((state) => {
            if (!state.lobby) return state;
            return {
                lobby: {
                ...state.lobby,
                bots: state.lobby.bots.filter((b) => b.id !== botID),
                },
            };
        }),

    removeFriend: (friendID) =>
        get().setFriendsList(get().friendsList.filter((f) => f.id !== friendID)),

    setFriendTyping: (friendID, isTyping) =>
        set((state) => {
        if (state.typingFriends.includes(friendID) === isTyping) return state;
        const others = state.typingFriends.filter((id) => id !== friendID);
        return { typingFriends: isTyping ? [...others, friendID] : others };
        }),

    resetPrivateChats: (unreadMessages) => set({ privateChats: {}, unreadMessages }),

    setPrivateChat: (friendID, messages) =>
        set((state) => ({ privateChats: { ...state.privateChats, [friendID]: messages } })),

    addPrivateMessage: (friendID, message) =>
        set((state) => {
        const chat = state.privateChats[friendID];
        // Beim Laden kann dieselbe Nachricht schon im Verlauf stehen
        if (chat?.some((m) => m.id === message.id)) return state;
        return {
            privateChats: chat
                ? { ...state.privateChats, [friendID]: [...chat, message].slice(-MAX_PRIVATE_MESSAGES) }
                : state.privateChats,
            unreadMessages: message.senderID === friendID
                ? { ...state.unreadMessages, [friendID]: (state.unreadMessages[friendID] ?? 0) + 1 }
                : state.unreadMessages,
        };
        }),

    markChatRead: (friendID) =>
        set((state) => ({ unreadMessages: { ...state.unreadMessages, [friendID]: 0 } })),

    setBotPresets: (botPresets) => set({ botPresets }),

    setFormError: (field, message) =>
        set((state) => ({ formErrors: { ...state.formErrors, [field]: message } })),
}));