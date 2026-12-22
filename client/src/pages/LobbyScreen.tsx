import { useState } from 'react';
import {
  Bot, Check, Crown, DoorOpen, LoaderCircle, Lock, Play, Settings, SlidersHorizontal, X,
} from 'lucide-react';
import type { Bot as BotInfo, CustomBotConfig, LobbyPlayer, LobbySettings, SensesConfig } from '@/structs';
import { LEVELS } from '@/components/botLevels';
import { resolveAvatar } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useStore, type Store } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { CustomBotModal } from '@/components/CustomBotModal';
import { SKILL_HINT, skillName } from '@/components/skills';
import { Trophy } from 'lucide-react';
import { LobbyChat } from '@/components/LobbyChat';
import { LobbyForm } from '@/components/LobbyForm';
import { StartCountdown } from '@/components/StartCountdown';
import { GamePicker } from '@/components/GamePicker';
import { SensesSettingsModal } from '@/components/SensesSettings';
import { Modal } from '@/components/ui/modal';
import { gameInfo } from '@/games';

type LobbyScreenProps = {
  startGame: () => void;
  cancelGame: () => void;
  leaveLobby: () => void;
  returnToGame: () => void;
  addBotToLobby: () => void;
  removeBotFromLobby: (botID: string) => void;
  sendLobbyChatMessage: (content: string) => void;
  startedTyping: () => void;
  stoppedTyping: () => void;
  createCustomBot: (cfg: CustomBotConfig) => void;
  shareApiKey: (enabled: boolean) => void;
  updateLobby: (settings: LobbySettings) => boolean;
  kickPlayer: (playerID: string) => void;
  transferAdmin: (playerID: string) => void;
  selectGame: (game: string) => void;
  setSensesConfig: (config: SensesConfig) => void;
};

export function LobbyScreen({
  startGame,
  cancelGame,
  leaveLobby,
  returnToGame,
  addBotToLobby,
  removeBotFromLobby,
  sendLobbyChatMessage,
  startedTyping,
  stoppedTyping,
  createCustomBot,
  shareApiKey,
  updateLobby,
  kickPlayer,
  transferAdmin,
  selectGame,
  setSensesConfig,
}: LobbyScreenProps) {
  const { lobby, currentPlayer, botCreating, hasApiKey } = useStore(
    useShallow((state: Store) => ({
      lobby: state.lobby,
      currentPlayer: state.player,
      botCreating: state.botCreating,
      hasApiKey: state.hasApiKey,
    }))
  );
  // Der Server kennt den Bereit-Status, ein eigener State würde nach einem Lobby-Wechsel falsch sein
  const isReady = (id: string) => lobby.gameStart?.some((p) => p.playerID === id) ?? false;
  const gameStarting = isReady(currentPlayer.id);
  const isAdmin = lobby.adminID === currentPlayer.id;
  // Während eines Spiels bleibt die Lobby, wie sie ist. Mit Platz geht es zurück, sonst zum Zuschauen
  const playing = lobby.playing;
  const seated = lobby.seated?.includes(currentPlayer.id) ?? false;
  const canManageBots = !playing && (!lobby.botsLocked || isAdmin);
  const [showCustomBot, setShowCustomBot] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGameSettings, setShowGameSettings] = useState(false);

  const handleToggleGameStart = () => {
    if (gameStarting) {
      cancelGame();
    } else {
      startGame();
    }
  };

  const totalOccupied = (lobby.players?.length ?? 0) + (lobby.bots?.length ?? 0);
  const currentGame = gameInfo(lobby.game);
  const notEnoughPlayers = totalOccupied < currentGame.minPlayers;
  const needsBotKey = lobby.botKeyReady === false;
  const startDisabled = !gameStarting && (notEnoughPlayers || needsBotKey);
  const startHint = needsBotKey
    ? `${currentGame.name} requires a Gemini API key when playing with bots`
    : notEnoughPlayers
      ? `You need at least ${currentGame.minPlayers} players or bots`
      : undefined;

  return (
    <>
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 md:px-6">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <span className="truncate">{lobby.name}</span>
            {lobby.isPrivate && <Lock className="size-4 shrink-0 text-highlight" aria-label="Private" />}
          </h1>
        </div>
        {isAdmin && !playing && (
          <Button variant="ghost" onClick={() => setShowSettings(true)} aria-label="Lobby settings" title="Lobby settings">
            <Settings /> <span className="max-sm:hidden">Lobby settings</span>
          </Button>
        )}
        <Button variant="ghost" onClick={leaveLobby}><DoorOpen /> Leave</Button>
        {playing ? (
          <Button onClick={returnToGame}><Play /> {seated ? 'Back to game' : 'Watch game'}</Button>
        ) : (
          <Button
            variant={gameStarting ? 'soft' : 'default'}
            onClick={handleToggleGameStart}
            disabled={startDisabled}
            title={startHint}
          >
            {gameStarting ? <X /> : <Play />}
            {gameStarting ? 'Cancel start' : 'Start game'} ({lobby.gameStart?.length ?? 0}/{totalOccupied})
          </Button>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        <LobbyChat
          sendLobbyChatMessage={sendLobbyChatMessage}
          startedTyping={startedTyping}
          stoppedTyping={stoppedTyping}
        />

        {/* Mitspieler */}
        <aside className="flex max-h-[45%] shrink-0 flex-col gap-5 overflow-y-auto bg-sidebar p-3 lg:max-h-none lg:w-72">
          <div>
            <GamePicker selected={lobby.game} canChoose={isAdmin && !playing} onSelect={selectGame} />
            {lobby.game === 'sense-check' && (
              <Button
                size="sm"
                variant="soft"
                className="mt-2 h-7 px-2.5 text-xs"
                onClick={() => setShowGameSettings(true)}
              >
                <Settings className="size-3.5" />
                Settings
              </Button>
            )}
          </div>
          {needsBotKey && !playing && (
            <p className="-mt-3 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-2 text-xs leading-snug text-highlight">
              {isAdmin
                ? `${currentGame.name} needs your Gemini API key in Settings to start with bots (or remove the bots to play human-only).`
                : `${currentGame.name} needs the lobby admin to add a Gemini API key in Settings to start with bots.`}
            </p>
          )}

          <div>
            <h2 className="mb-1.5 px-2 text-sm font-semibold text-muted-foreground">
              Players ({totalOccupied}/{lobby.maxPlayers})
            </h2>
            <ul className="flex flex-col gap-0.5">
              {lobby.players?.map((player) => (
                <PlayerRow
                  key={player.id}
                  player={player}
                  isAdmin={player.id === lobby.adminID}
                  ready={isReady(player.id)}
                  canManage={isAdmin && !playing && player.id !== currentPlayer.id}
                  onMakeAdmin={() => transferAdmin(player.id)}
                  onKick={() => kickPlayer(player.id)}
                />
              ))}
              {lobby.bots?.map((bot) => (
                <li key={bot.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                  <Avatar avatar={bot.avatar} name={bot.name} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate font-medium">{bot.name}</p>
                    <MemberStatus ready={isReady(bot.id)} prefix={bot.archetype ? `${bot.archetype} · ` : 'Bot · '} />
                    <BotStats bot={bot} />
                  </div>
                  {canManageBots && (
                    <button
                      onClick={() => removeBotFromLobby(bot.id)}
                      className={cn(rowButton, 'hover:text-destructive')}
                      title="Remove bot"
                      aria-label={`Remove ${bot.name}`}
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </li>
              ))}
              {Array.from({ length: Math.max(0, lobby.maxPlayers - totalOccupied) }, (_, i) => (
                <li key={`free-${i}`} className="flex items-center gap-3 px-2 py-1.5 text-muted-foreground">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/40">
                    {botCreating && i === 0 && <LoaderCircle className="size-5 animate-spin" />}
                  </span>
                  {botCreating && i === 0 ? 'Adding bot...' : 'Free seat'}
                </li>
              ))}
            </ul>
          </div>

          {playing ? (
            <p className="px-2 text-sm text-muted-foreground">A game is running. Players, bots and settings can change again after it.</p>
          ) : !canManageBots && totalOccupied < lobby.maxPlayers ? (
            <p className="px-2 text-sm text-muted-foreground">Only the lobby admin can add bots.</p>
          ) : totalOccupied < lobby.maxPlayers && (
            <div className="flex gap-2 px-2">
              <Button size="sm" variant="secondary" className="flex-1" disabled={botCreating} onClick={addBotToLobby}>
                <Bot /> Random bot
              </Button>
              <Button size="sm" variant="secondary" className="flex-1" disabled={botCreating} onClick={() => setShowCustomBot(true)}>
                <SlidersHorizontal /> Custom bot
              </Button>
            </div>
          )}

          {/* Wessen Gemini-Key die Bots bezahlt */}
          <div className="flex flex-col gap-2 px-2 text-sm text-muted-foreground">
            {isAdmin && (
              <Label className="cursor-pointer leading-snug text-foreground">
                <Checkbox
                  checked={lobby.shareAdminKey}
                  disabled={playing || (!hasApiKey && !lobby.shareAdminKey)}
                  title={hasApiKey ? undefined : 'Add your Gemini API key in the settings first'}
                  onCheckedChange={(checked) => shareApiKey(checked === true)}
                />
                Turn on bot replies for everyone
              </Label>
            )}
            {lobby.shareAdminKey ? (
              <p>{isAdmin ? 'Bots answer everyone. All replies run on your Gemini quota.' : 'The lobby admin turned on bot replies for everyone.'}</p>
            ) : hasApiKey ? (
              <p>Bots answer your messages. The replies run on your Gemini quota.</p>
            ) : (
              <p className="text-highlight">
                Bots won't answer you yet. Add your Gemini API key in the settings
                {isAdmin ? ' to change that.' : ', or ask the lobby admin to turn on bot replies for everyone.'}
              </p>
            )}
          </div>
        </aside>
      </div>

      {lobby.startsIn && <StartCountdown startsIn={lobby.startsIn} onCancel={cancelGame} />}
      {showCustomBot && (
        <CustomBotModal onClose={() => setShowCustomBot(false)} onCreate={createCustomBot} />
      )}
      {showGameSettings && lobby.game === 'sense-check' && (
        <SensesSettingsModal
          config={lobby.sensesConfig}
          canEdit={isAdmin && !playing}
          onClose={() => setShowGameSettings(false)}
          onSave={setSensesConfig}
        />
      )}
      {showSettings && isAdmin && (
        <Modal title="Lobby settings" onClose={() => setShowSettings(false)}>
          <LobbyForm
            initial={lobby}
            occupiedSeats={totalOccupied}
            hasPassword={lobby.isPrivate}
            submitLabel="Save"
            onCancel={() => setShowSettings(false)}
            onSubmit={(settings) => { if (updateLobby(settings)) setShowSettings(false); }}
          />
        </Modal>
      )}
    </>
  );
}

const rowButton = 'rounded-md p-1 text-muted-foreground transition hover:bg-accent';

// Die Regler des Bots, nur zum Ansehen. Was sie bedeuten, steht beim Drüberfahren.
function BotStats({ bot }: { bot: BotInfo }) {
  // Die Spielstärke steht vorn, wie die anderen Werte fest seit dem Erstellen
  const stats = [{ key: 'skill' as const, label: `Skill · ${skillName(bot.skill)}`, icon: Trophy, hint: SKILL_HINT }, ...LEVELS];
  return (
    <div className="relative mt-1 flex gap-3 text-xs text-muted-foreground">
      {stats.map(({ key, label, icon: Icon, hint }) => (
        <span key={key} tabIndex={0} className="group/stat flex cursor-default items-center gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Icon className="size-3.5" aria-label={label} />
          <span className="w-2 font-semibold tabular-nums text-foreground">{bot[key]}</span>
          {/* Hängt an der ganzen Zeile, damit es nicht über den Rand der Liste ragt */}
          <span
            role="tooltip"
            className="pointer-events-none invisible absolute bottom-full left-0 z-20 mb-2 w-56 translate-y-1 rounded-lg border bg-popover p-2.5 text-foreground opacity-0 shadow-xl transition duration-100 group-hover/stat:visible group-hover/stat:translate-y-0 group-hover/stat:opacity-100 group-focus-visible/stat:visible group-focus-visible/stat:translate-y-0 group-focus-visible/stat:opacity-100"
          >
            <span className="mb-1 flex items-center gap-1.5 font-semibold">
              <Icon className="size-4 text-highlight" />
              {label}
              <span className="ml-auto flex gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={cn('h-1.5 w-3 rounded-full', n <= bot[key] ? 'bg-highlight' : 'bg-muted')} />
                ))}
              </span>
            </span>
            <span className="block leading-snug text-muted-foreground">{hint}</span>
          </span>
        </span>
      ))}
    </div>
  );
}

function MemberStatus({ ready, prefix = '' }: { ready: boolean; prefix?: string }) {
  return (
    <p className="flex items-center text-xs whitespace-pre text-muted-foreground">
      {prefix}
      {ready ? (
        <span className="flex items-center gap-1 font-semibold text-online"><Check className="size-3.5" strokeWidth={3} /> Ready</span>
      ) : 'Not ready'}
    </p>
  );
}

type PlayerRowProps = {
  player: LobbyPlayer;
  isAdmin: boolean;
  ready: boolean;
  canManage: boolean; // der eigene Spieler ist Admin und das ist jemand anderes
  onMakeAdmin: () => void;
  onKick: () => void;
};

function PlayerRow({ player, isAdmin, ready, canManage, onMakeAdmin, onKick }: PlayerRowProps) {
  const [confirm, setConfirm] = useState<'admin' | 'kick' | null>(null);

  if (canManage && confirm) {
    return (
      <li className="flex flex-col gap-2 rounded-md bg-card p-2.5 text-sm">
        <span className="break-words">
          {confirm === 'kick' ? `Kick ${player.name}?` : `Make ${player.name} the admin? You lose the role.`}
        </span>
        <div className="flex gap-2">
          {confirm === 'kick' ? (
            <Button size="sm" variant="destructive" className="flex-1" onClick={onKick}>Kick</Button>
          ) : (
            <Button size="sm" className="flex-1" onClick={() => { onMakeAdmin(); setConfirm(null); }}>Make admin</Button>
          )}
          <Button size="sm" variant="soft" className="flex-1" onClick={() => setConfirm(null)}>Cancel</Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 rounded-md px-2 py-1.5">
      <Avatar avatar={resolveAvatar(player.id, player.avatar)} name={player.name} online={player.connected} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-center gap-1.5">
          <span className="truncate font-medium">{player.name}</span>
          {isAdmin && <Crown className="size-4 shrink-0 text-highlight" aria-label="Admin" />}
        </p>
        {player.connected ? <MemberStatus ready={ready} /> : <p className="text-xs text-highlight">Reconnecting...</p>}
      </div>
      {canManage && (
        <div className="flex">
          <button
            onClick={() => setConfirm('admin')}
            className={cn(rowButton, 'hover:text-highlight')}
            title="Make admin"
            aria-label={`Make ${player.name} admin`}
          >
            <Crown className="size-4" />
          </button>
          <button
            onClick={() => setConfirm('kick')}
            className={cn(rowButton, 'hover:text-destructive')}
            title="Kick player"
            aria-label={`Kick ${player.name}`}
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </li>
  );
}
