/* Line-art figures for the desk grid (drawn here, engraving style with construction lines and one flare dot). Strokes draw in on reveal. */

const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.2, vectorEffect: "non-scaling-stroke" as const, className: "draw", pathLength: 1 };
const G = { fill: "none", stroke: "currentColor", strokeWidth: 0.6, opacity: 0.4, strokeDasharray: "3 4" };
const Dot = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r={7} fill="none" stroke="#ccff00" strokeWidth={1} />
    <circle cx={x} cy={y} r={3} fill="#ccff00" />
  </g>
);

export function FigTree() {
  // a sealed envelope over a Merkle tree
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M60 30h120v60H60z M60 30l60 36 60-36" {...P} />
      <path d="M120 90v18 M80 120h80 M80 120v14 M160 120v14 M60 140h40 M140 140h40" {...P} />
      {[60, 100, 140, 180].map((x) => <rect key={x} x={x - 6} y={136} width="12" height="10" {...P} />)}
      <Dot x={120} y={66} />
    </svg>
  );
}
export function FigBook() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M40 40c30-10 60-10 80 6 20-16 50-16 80-6v96c-30-10-60-10-80 6-20-16-50-16-80-6z M120 46v96" {...P} />
      {[60, 72, 84, 96, 108].map((y) => <path key={y} d={`M52 ${y}h50 M138 ${y}h50`} {...P} />)}
      <Dot x={180} y={84} />
    </svg>
  );
}
export function FigVessels() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M40 40h50v100H40z M150 40h50v100h-50z M90 120h60" {...P} />
      <path d="M40 90h50 M150 70h50" {...P} />
      <path d="M100 60c10-12 30-12 40 0 M134 54l6 6-8 3" {...P} />
      <Dot x={120} y={120} />
    </svg>
  );
}
export function FigFolder() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M50 50h50l12 12h78v78H50z M50 76h140" {...P} />
      <path d="M70 96h60 M70 110h80 M70 124h40" {...P} />
      <Dot x={170} y={110} />
    </svg>
  );
}
export function FigLens() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M30 120h30v-16h30v16h30v-16h30v16h30" {...P} />
      <circle cx="140" cy="62" r="36" {...P} />
      <path d="M166 88l34 34" {...P} strokeWidth={3} />
      <circle cx="140" cy="62" r="46" {...G} />
      <Dot x={140} y={62} />
    </svg>
  );
}
export function FigScale() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M120 30v110 M90 140h60 M50 50h140 M50 50l-24 52h48z M190 50l-24 52h48z" {...P} />
      <path d="M26 102c0 14 48 14 48 0 M166 102c0 14 48 14 48 0" {...P} />
      <line x1="120" y1="18" x2="120" y2="150" {...G} />
      <Dot x={120} y={50} />
    </svg>
  );
}
export function FigLeaves() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={24 + i * 25} y={110} width="17" height="17" {...P} />)}
      <path d="M32 110v-14h25v14 M82 110v-14h25v14 M132 110v-14h25v14 M182 110v-14h25v14 M44 96v-18h50v18 M144 96v-18h50v18 M69 78v-18h100v18 M120 60v-22" {...P} />
      <Dot x={120} y={34} />
    </svg>
  );
}
export function FigKey() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <circle cx="80" cy="80" r="30" {...P} />
      <path d="M110 80h90 M170 80v20 M188 80v14" {...P} />
      <path d="M60 60l40 40 M100 60l-40 40" {...P} strokeWidth={1.6} />
      <Dot x={200} y={80} />
    </svg>
  );
}
export function FigBrowser() {
  return (
    <svg viewBox="0 0 240 160" aria-hidden="true">
      <line x1="10" y1="150" x2="230" y2="150" {...G} />
      <path d="M40 34h160v100H40z M40 52h160" {...P} />
      <circle cx="52" cy="43" r="3" {...P} />
      <circle cx="62" cy="43" r="3" {...P} />
      <path d="M100 80h40v34h-40z M108 80v-10a12 12 0 0 1 24 0v10" {...P} />
      <Dot x={120} y={97} />
    </svg>
  );
}
