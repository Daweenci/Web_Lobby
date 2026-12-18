import { useCallback, useEffect, useRef, useState } from 'react';
import { Toaster } from 'sonner';
import { SkillPicker } from '@/components/BotSkill';
import { SEAT_COLORS } from '@/game/colors';
import { GameScreen } from '@/game/GameScreen';
import { useGame } from '@/game/gameStore';
import { gameHandlers } from '@/socket/game';
import type { Data } from '@/socket/types';

// Allein gegen 1 bis 3 Bots. Die exe (cmd/rushhome) spricht dieselben Spielnachrichten
// wie der richtige Server, nur ohne Lobby: solo_start startet ein Spiel.

type Status = 'connecting' | 'open' | 'closed';

export function SoloApp() {
  const playing = useGame((state) => state.view !== null);
  const [players, setPlayers] = useState(4);
  const [skill, setSkill] = useState(3);
  const [status, setStatus] = useState<Status>('connecting');
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    socket.current = ws;
    ws.onopen = () => setStatus('open');
    ws.onclose = () => { setStatus('closed'); useGame.getState().reset(); };
    ws.onmessage = (e) => {
      const data: Data = JSON.parse(e.data);
      gameHandlers[data.type]?.(data);
    };
    return () => ws.close();
  }, []);

  const send = useCallback((msg: Record<string, unknown>) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  }, []);

  return (
    <>
      <Toaster theme="dark" />
      {playing ? (
        <GameScreen
          playCard={(move) => send({ type: 'play_card', ...move })}
          newHand={() => send({ type: 'new_hand' })}
          sendEmote={(emote) => send({ type: 'emote', emote })}
          leaveGame={() => send({ type: 'leave_game' })}
          sendLobbyChatMessage={() => {}} startedTyping={() => {}} stoppedTyping={() => {}}
          noChat
        />
      ) : (
        <Start players={players} setPlayers={setPlayers} skill={skill} setSkill={setSkill} status={status} onStart={() => send({ type: 'solo_start', players, skill })} />
      )}
    </>
  );
}

type StartProps = {
  players: number; setPlayers: (n: number) => void;
  skill: number; setSkill: (n: number) => void;
  status: Status; onStart: () => void;
};

function Start({ players, setPlayers, skill, setSkill, status, onStart }: StartProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,#1d2550,#0b0e1f_70%)] p-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-8 shadow-2xl backdrop-blur">
        <h1 className="text-center text-4xl font-extrabold tracking-tight">Rush Home</h1>
        <p className="mt-2 text-center text-white/60">Race your four figures home. Play against bots.</p>

        <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-white/70 uppercase">Players</h2>
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Players">
          {[2, 3, 4].map((n) => (
            <button
              key={n} role="radio" aria-checked={players === n} onClick={() => setPlayers(n)}
              className={`rounded-xl border px-3 py-4 transition ${players === n ? 'border-white/60 bg-white/15' : 'border-white/10 bg-white/[0.03] hover:bg-white/10'}`}
            >
              <span className="block text-3xl font-extrabold tabular-nums">{n}</span>
              <span className="mt-2 flex justify-center gap-1" aria-hidden>
                {SEAT_COLORS.slice(0, n).map((c) => <i key={c.main} className="size-2.5 rounded-full" style={{ background: c.main }} />)}
              </span>
              <span className="mt-2 block text-xs text-white/60">You + {n - 1} {n === 2 ? 'bot' : 'bots'}</span>
            </button>
          ))}
        </div>

        <h2 className="mt-6 mb-3 text-sm font-semibold tracking-wide text-white/70 uppercase">Bot skill</h2>
        <SkillPicker value={skill} onChange={setSkill} dark />

        <button
          className="mt-8 w-full rounded-xl bg-[#f3c65a] py-3.5 text-lg font-extrabold text-[#1a1530] shadow-[0_6px_24px_rgb(243_198_90/0.35)] transition hover:brightness-110 active:translate-y-px disabled:bg-white/15 disabled:text-white/60 disabled:shadow-none"
          disabled={status !== 'open'} onClick={onStart}
        >
          {status === 'open' ? 'Play' : status === 'connecting' ? 'Connecting …' : 'Game closed, restart the app'}
        </button>
      </div>
    </main>
  );
}
