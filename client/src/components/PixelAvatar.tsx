const COLORS = ['#ffbe0b', '#4deeea', '#3ddc97', '#c79bf2'] as const;

export function PixelAvatar({ seed, size = 40 }: { seed: string; size?: number }) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;

  const cells: [number, number][] = [];
  for (let i = 0; i < 15; i++) {
    if (!((h >>> i) & 1)) continue;
    const x = i % 3;
    const y = Math.floor(i / 3);
    cells.push([x, y]);
    if (x < 2) cells.push([4 - x, y]);
  }

  const fill = COLORS[(h >>> 16) % 4] ?? COLORS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="-1 -1 7 7"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0 rounded-[2px] border border-line"
    >
      <rect x={-1} y={-1} width={7} height={7} fill="#231540" />
      {cells.map(([x, y]) => (
        <rect key={`${x}${y}`} x={x} y={y} width={1} height={1} fill={fill} />
      ))}
    </svg>
  );
}
