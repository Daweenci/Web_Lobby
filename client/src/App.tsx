import { useEffect, useState, type CSSProperties } from 'react';
import { Menu } from 'lucide-react';
import { MainMenu } from './pages/MainMenu';
import { LobbyScreen } from './pages/LobbyScreen';
import { GameScreen } from './game/GameScreen';
import { SensesScreen } from './senses/SensesScreen';
import { BlackoutScreen } from './blanked/BlackoutScreen';
import { BarkBoomScreen } from './barkboom/BarkBoomScreen';
import { useGame } from './game/gameStore';
import { Page } from './structs';
import { useT } from './i18n';
import { useWebSocket } from './useWebSocket';
import { Toaster } from 'sonner';
import { Auth } from './pages/Auth';
import { useStore } from './store';
import type { CustomBotConfig } from './structs';
import { Sidebar } from '@/components/Sidebar';
import { ProfileModal } from '@/components/ProfileModal';
import { SettingsModal } from '@/components/SettingsModal';
import { PrivateChat } from '@/components/PrivateChat';
import { CountBadge } from '@/components/CountBadge';

// So breit wie die Mitspieler-Spalte, damit Meldungen nie das Chatfeld verdecken
const TOAST_STYLE = {
  '--width': '16rem',
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--foreground)',
  '--normal-border': 'var(--border)',
  fontFamily: 'inherit',
} as CSSProperties;

export function App() {
  const t = useT();

  const lobby = useStore((state) => (state.lobby));
  const currentPage = useStore((state) => (state.currentPage));
  const playing = useGame((state) => state.view !== null);
  const sensing = useGame((state) => state.senses !== null);
  const blanking = useGame((state) => state.blanked !== null);
  const barking = useGame((state) => state.bark !== null);
  const watching = useGame((state) => state.watching !== null);
  const notifications = useStore((state) =>
    state.pendingFriendRequests.length + state.pendingInvites.length
    + Object.values(state.unreadMessages).reduce((sum, count) => sum + count, 0));
  const [menuOpen, setMenuOpen] = useState(false);
  const [openModal, setOpenModal] = useState<'profile' | 'settings' | null>(null);
  const [chatFriendID, setChatFriendID] = useState<string | null>(null);
  const chatFriend = useStore((state) => state.friendsList.find((f) => f.id === chatFriendID));
  const {
    connect,
    createLobby,
    startGame,
    cancelGame,
    leaveLobby,
    joinLobby,
    removeFriend,
    logout,
    addFriend,
    acceptFriendRequest,
    inviteToLobby,
    declineInvite,
    addBotToLobby,
    removeBotFromLobby,
    sendLobbyChatMessage,
    startedTyping,
    stoppedTyping,
    createCustomBot,
    setApiKey,
    setKeySaver,
    setAvatar,
    setTheme,
    shareApiKey,
    updateLobby,
    kickPlayer,
    transferAdmin,
    selectGame,
    setSensesConfig,
    setBarkConfig,
    sendPrivateMessage,
    openPrivateChat,
    readPrivateChat,
    sendPrivateTyping,
    playCard,
    newHand,
    sendSensesGuess,
    submitBlanked,
    judgeBlanked,
    voteBlankedRedraw,
    barkPlay,
    barkDraw,
    barkNope,
    barkPassNope,
    barkFavorGive,
    barkInsert,
    barkDismissPeek,
    barkSetNopeMode,
    sendEmote,
    leaveGame,
    returnToGame,
    watchGame,
    stopWatching,
  } = useWebSocket();

  const handleConnectWebSocket = (isNewPlayer = false) => { connect(isNewPlayer); };
  const handleStartGame = () => startGame(lobby.id);
  const handleCancelGame = () => cancelGame(lobby.id);
  const handleLeaveLobby = () => leaveLobby(lobby.id);
  const handleAddBotToLobby = () => addBotToLobby(lobby.id);
  const handleRemoveBotFromLobby = (botID: string) => removeBotFromLobby(lobby.id, botID);
  const handleSendLobbyChatMessage = (content: string) => sendLobbyChatMessage(lobby.id, content);
  const handleStartedTyping = () => startedTyping(lobby.id);
  const handleStoppedTyping = () => stoppedTyping(lobby.id);
  const handleCreateCustomBot = (config: CustomBotConfig) => createCustomBot(lobby.id, config);

  // Wer den Platz wechselt, will das Menü auf dem Handy nicht mehr sehen. Und nach
  // dem Logout darf der Nächste nichts davon offen vorfinden
  useEffect(() => {
    setMenuOpen(false);
    if (currentPage !== Page.Auth) return;
    setOpenModal(null);
    setChatFriendID(null);
  }, [currentPage]);

  return (
    <>
      <Toaster style={TOAST_STYLE} mobileOffset={{ bottom: 80 }} />
      {currentPage === Page.Auth ? (
        <Auth connectWebSocket={handleConnectWebSocket} />
      ) : barking && (currentPage === Page.InLobby || watching) ? (
        <BarkBoomScreen
          playCards={(cards, target, wanted) => barkPlay(lobby.id, cards, target, wanted)}
          drawCard={() => barkDraw(lobby.id)}
          playNope={() => barkNope(lobby.id)}
          passNope={() => barkPassNope(lobby.id)}
          giveFavor={(card) => barkFavorGive(lobby.id, card)}
          insertBoom={(index) => barkInsert(lobby.id, index)}
          dismissPeek={() => barkDismissPeek(lobby.id)}
          setNopeMode={(mode) => barkSetNopeMode(lobby.id, mode)}
          sendEmote={(emote) => sendEmote(useGame.getState().watching ?? lobby.id, emote)}
          leaveGame={currentPage === Page.InLobby ? () => leaveGame(lobby.id) : stopWatching}
          sendLobbyChatMessage={(content) => sendLobbyChatMessage(lobby.id, content, true)}
          startedTyping={() => startedTyping(lobby.id, true)}
          stoppedTyping={() => stoppedTyping(lobby.id, true)}
          inGame
        />
      ) : blanking && (currentPage === Page.InLobby || watching) ? (
        <BlackoutScreen
          submitCards={(cards) => submitBlanked(lobby.id, cards)}
          pickWinner={(entry) => judgeBlanked(lobby.id, entry)}
          voteRedraw={(yes) => voteBlankedRedraw(lobby.id, yes)}
          sendEmote={(emote) => sendEmote(useGame.getState().watching ?? lobby.id, emote)}
          leaveGame={currentPage === Page.InLobby ? () => leaveGame(lobby.id) : stopWatching}
          sendLobbyChatMessage={(content) => sendLobbyChatMessage(lobby.id, content, true)}
          startedTyping={() => startedTyping(lobby.id, true)}
          stoppedTyping={() => stoppedTyping(lobby.id, true)}
          inGame
        />
      ) : sensing && (currentPage === Page.InLobby || watching) ? (
        <SensesScreen
          sendGuess={(color, lock) => sendSensesGuess(lobby.id, color, lock)}
          sendEmote={(emote) => sendEmote(useGame.getState().watching ?? lobby.id, emote)}
          leaveGame={currentPage === Page.InLobby ? () => leaveGame(lobby.id) : stopWatching}
          sendLobbyChatMessage={(content) => sendLobbyChatMessage(lobby.id, content, true)}
          startedTyping={() => startedTyping(lobby.id, true)}
          stoppedTyping={() => stoppedTyping(lobby.id, true)}
          inGame
        />
      ) : playing && (currentPage === Page.InLobby || watching) ? (
        <GameScreen
          playCard={(move) => playCard(lobby.id, move)}
          newHand={() => newHand(lobby.id)}
          sendEmote={(emote) => sendEmote(useGame.getState().watching ?? lobby.id, emote)}
          leaveGame={currentPage === Page.InLobby ? () => leaveGame(lobby.id) : stopWatching}
          sendLobbyChatMessage={(content) => sendLobbyChatMessage(lobby.id, content, true)}
          startedTyping={() => startedTyping(lobby.id, true)}
          stoppedTyping={() => stoppedTyping(lobby.id, true)}
          inGame
        />
      ) : (
        <div className="flex h-dvh">
          <Sidebar
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            activeFriendID={chatFriendID}
            onOpenChat={(friendID) => { setChatFriendID(friendID); setMenuOpen(false); }}
            onOpenProfile={() => { setOpenModal('profile'); setMenuOpen(false); }}
            onOpenSettings={() => { setOpenModal('settings'); setMenuOpen(false); }}
            onLogout={logout}
            onAddFriend={addFriend}
            onAcceptFriendRequest={acceptFriendRequest}
            onRemoveFriend={removeFriend}
            onInviteToLobby={(friendID) => inviteToLobby(lobby.id, friendID)}
            onJoinLobby={(lobbyID) => joinLobby(lobbyID, '')}
            onDeclineInvite={declineInvite}
          />
          <main className="flex min-w-0 flex-1 flex-col">
            <button
              onClick={() => setMenuOpen(true)}
              className="flex h-12 shrink-0 items-center gap-3 bg-sidebar px-4 font-bold md:hidden"
            >
              <Menu className="size-5" /> Web Lobby
              <CountBadge count={notifications} label={t('sidebar.notifications')} />
            </button>
            {currentPage === Page.InLobby ? (
              <LobbyScreen
                startGame={handleStartGame}
                cancelGame={handleCancelGame}
                leaveLobby={handleLeaveLobby}
                returnToGame={() => returnToGame(lobby.id)}
                addBotToLobby={handleAddBotToLobby}
                removeBotFromLobby={handleRemoveBotFromLobby}
                sendLobbyChatMessage={handleSendLobbyChatMessage}
                startedTyping={handleStartedTyping}
                stoppedTyping={handleStoppedTyping}
                createCustomBot={handleCreateCustomBot}
                shareApiKey={(enabled) => shareApiKey(lobby.id, enabled)}
                updateLobby={(settings) => updateLobby(lobby.id, settings)}
                kickPlayer={(playerID) => kickPlayer(lobby.id, playerID)}
                transferAdmin={(playerID) => transferAdmin(lobby.id, playerID)}
                selectGame={(game) => selectGame(lobby.id, game)}
                setSensesConfig={(config) => setSensesConfig(lobby.id, config)}
                setBarkConfig={(config) => setBarkConfig(lobby.id, config)}
              />
            ) : (
              <MainMenu createLobby={createLobby} joinLobby={joinLobby} watchGame={watchGame} />
            )}
          </main>
          {chatFriend && (
            <PrivateChat
              key={chatFriend.id}
              friend={chatFriend}
              onClose={() => setChatFriendID(null)}
              onLoad={openPrivateChat}
              onRead={readPrivateChat}
              onSend={sendPrivateMessage}
              onTyping={sendPrivateTyping}
            />
          )}
          {openModal === 'profile' && (
            <ProfileModal onClose={() => setOpenModal(null)} onSetAvatar={setAvatar} />
          )}
          {openModal === 'settings' && (
            <SettingsModal
              onClose={() => setOpenModal(null)}
              onSetTheme={setTheme}
              onSetApiKey={setApiKey}
              onSetKeySaver={setKeySaver}
            />
          )}
        </div>
      )}
    </>
  );
}
