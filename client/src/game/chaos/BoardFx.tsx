import { useState } from 'react';
import { useGame } from '@/game/gameStore';
import { BOARD } from '@/game/geometry';
import { pointOfField, useChaos } from './store';
import { MiniBomb, Potato, PotatoZone } from './fx/bombs';
import { Boom, Poof, Swirl } from './fx/bursts';
import { Chest, Heat } from './fx/chest';
import { Crown, GoldAura } from './fx/crown';
import { Fog, Haze } from './fx/fog';
import { Follow } from './fx/Follow';
import { Nuke } from './fx/nuke';
import { TopLayer } from './fx/util';
import { Rails, Train } from './fx/train';
import { Drop, Tornado } from './fx/weather';

// Alles, was die Events auf dem Brett zeigen. Liegt als zweites SVG mit demselben
// Koordinatensystem genau über dem Brett. Grundsatz: nichts deckt ein anderes Feld zu.

export function BoardFx() {
  const fx = useChaos((s) => s.fx);
  const pick = useChaos((s) => s.pick);
  const heat = useChaos((s) => s.heat);
  const view = useGame((s) => s.view);
  const [top, setTop] = useState<SVGGElement | null>(null);
  if (!view) return null;
  return (
    <TopLayer.Provider value={top}>
      <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="chaos-fx" aria-hidden>
        <defs>
          {/* Nebel und Wind bleiben auf dem Brett */}
          <clipPath id="chaos-board-clip"><rect x="-18" y="-18" width={BOARD + 36} height={BOARD + 36} rx="28" /></clipPath>
          <radialGradient id="chaos-bomb-body" cx=".35" cy=".3" r=".75">
            <stop offset="0" stopColor="#7d8596" /><stop offset=".35" stopColor="#3a3f4b" /><stop offset="1" stopColor="#0d0f14" />
          </radialGradient>
        </defs>
        {fx.chest && heat && <Heat scores={fx.chest.scores} view={view} />}
        {fx.train && <Rails train={fx.train} view={view} />}
        {fx.chest && <Chest chest={fx.chest} view={view} />}
        {fx.potato && <PotatoZone potato={fx.potato} view={view} />}
        {fx.bombs.map((b) => <MiniBomb key={b.id} bomb={b} view={view} />)}
        {fx.drops.map((d) => <Drop key={d.id} drop={d} view={view} />)}
        {fx.train && <Train train={fx.train} view={view} />}
        {fx.golds.map((g) => <Follow key={g.id} seat={g.seat} figure={g.figure}><GoldAura until={g.until} /></Follow>)}
        {fx.crown && <Follow seat={fx.crown.seat} figure={fx.crown.figure} body><Crown key={fx.crown.hop} /></Follow>}
        {fx.potato && <Follow seat={fx.potato.seat} figure={fx.potato.figure} body><Potato key={fx.potato.hop} potato={fx.potato} /></Follow>}
        {fx.swirls.map((s) => <Swirl key={s.id} a={s.a} b={s.b} />)}
        {fx.fog && (view.you < 0 ? <Haze leaving={!!fx.fog.leaving} /> : <Fog leaving={!!fx.fog.leaving} view={view} />)}
        {fx.tornado && <Tornado tornado={fx.tornado} view={view} />}
        {fx.nuke && <Nuke nuke={fx.nuke} />}
        {fx.booms.map((b) => <Boom key={b.id} at={b.at} size={b.size} />)}
        {fx.poofs.map((p) => <Poof key={p.id} at={p.at} color={p.color} />)}
        {pick?.type === 'figure' && pick.options.map((o) => (
          <Follow key={`${o.seat}-${o.figure}`} seat={o.seat} figure={o.figure}>
            <circle r="50" cy="-8" className="chaos-pick" onClick={() => { useChaos.setState({ pick: null }); pick.done(o); }} />
          </Follow>
        ))}
        {pick?.type === 'field' && pick.fields.map((f) => {
          const p = pointOfField(view, f);
          return (
            <circle
              key={f} cx={p.x} cy={p.y} r="44" className="chaos-pick chaos-pick-field"
              onClick={() => { useChaos.setState({ pick: null }); pick.done(f); }}
            />
          );
        })}
      </svg>
      <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="chaos-fx chaos-fx-top" aria-hidden><g ref={setTop} /></svg>
    </TopLayer.Provider>
  );
}
