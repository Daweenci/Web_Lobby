type SpringboardProps = {
  angle: number; // wohin es schleudert
  color: string; // Rahmen in der Farbe des Besitzers
  fired?: boolean;
};

// Eine schlichte Falle: gelbe Platte im Rahmen des Besitzers, die Pfeile zeigen in
// Wurfrichtung. Löst sie aus, schnellt die Platte auf der Feder nach oben.
export const Springboard = ({ angle, color, fired }: SpringboardProps) => (
  <g className={fired ? 'game-spring game-spring-fired' : 'game-spring'}>
    <rect x="-36" y="-36" width="72" height="72" rx="14" fill={frameOf(color)} stroke="#1b1407" strokeWidth="3" />
    <path
      className="game-spring-coil" d="M-13 14h26l-26-7h26l-26-7h26l-26-7h26"
      fill="none" stroke="#dfe6f2" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"
    />
    <g className="game-spring-plate">
      <rect x="-29" y="-29" width="58" height="58" rx="9" fill="#ffc933" />
      <path d="M-29 11v9a9 9 0 0 0 9 9h40a9 9 0 0 0 9-9v-9z" fill="#e8a91c" />
      <g transform={`rotate(${angle})`}>
        <path d="M-4-15 11 0-4 15M-19-15-4 0-19 15" fill="none" stroke="#3a2705" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  </g>
);

// Ein gelber Rahmen ginge auf der gelben Platte unter
const frameOf = (color: string) => (color.toLowerCase() === '#f0b21f' ? '#b77c00' : color);
