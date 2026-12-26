# DimaagLagaa design guide

Retro arcade meets code editor. Inspired by the look of jules.google, rebuilt for a live game: our own colour roles, our own logo and avatars, and rules for the screens a marketing page never needs.

**One test for every screen:** can a player find the time left, the question and the submit button in one second? If decoration slows that down, remove it.

## Tokens

Tailwind v4. Put this in `client/src/index.css`. Dark only.

```css
@import "tailwindcss";
@import "@fontsource/silkscreen";
@import "@fontsource-variable/jetbrains-mono";

@theme {
  --color-canvas: #1a0b2e;   /* page */
  --color-surface: #0d0618;  /* cards, editor */
  --color-raised: #231540;   /* hover, modals, selected */
  --color-line: #7a5aa8;     /* borders */
  --color-ink: #e8e0f0;      /* text */
  --color-muted: #a090b8;    /* secondary text */

  --color-action: #ffbe0b;   /* the one main button, always dark text */
  --color-info: #4deeea;     /* you, links, focus, selected option */
  --color-correct: #3ddc97;  /* accepted, ready, connected */
  --color-wrong: #ff5c8a;    /* wrong, errors, last 10 seconds */

  --font-display: "Silkscreen", monospace;
  --font-mono: "JetBrains Mono Variable", monospace;
  --radius-card: 4px;
}

body { background: var(--color-canvas); color: var(--color-ink); font-family: var(--font-mono); }
:focus-visible { outline: 2px dashed var(--color-info); outline-offset: 3px; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
```

Install: `npm i -w client @fontsource/silkscreen @fontsource-variable/jetbrains-mono`

## Colour rules

- One yellow button per screen: Create room, Start, Submit, Play again. Everything else is outlined.
- Pink means wrong or urgent, and nothing else. Never use it for a normal button.
- Never rely on colour alone. Pair it with a word or icon: `✓ Accepted`, `✗ Wrong answer`.
- Text on yellow, cyan, green or pink is `surface`, never white.
- `line` is for borders only. It is too dim for text.

## Type

| Use | Font | Size | Weight |
|---|---|---|---|
| Logo, round name, final rank | Silkscreen | 32 to 48px | 400 |
| Timer | JetBrains Mono, `tabular-nums` | 32px | 700 |
| Section heading | JetBrains Mono | 20px | 700 |
| Question prompt | JetBrains Mono | 18px, line height 1.6 | 400 |
| Body, buttons | JetBrains Mono | 16px | 400 / 700 |
| Labels, metadata | JetBrains Mono | 14px | 400 |
| Code | JetBrains Mono | 15px, line height 1.6 | 400 |

Silkscreen is for a few words at a time. Never use it for a prompt, code, an error or anything under 16px. Keep prompts under about 70 characters a line.

## Shape and space

- 4px spacing grid: 8 inside controls, 16 between items, 24 inside cards, 48 between sections.
- Cards: `surface` fill, 1px `line` border, 4px radius. No gradients, blur or soft shadows.
- Buttons get a hard pixel edge that presses down:

```css
.btn { padding: 12px 20px; font-weight: 700; border-radius: 2px; border: 1px solid var(--color-line); }
.btn-main { background: var(--color-action); color: var(--color-surface); border-color: transparent; box-shadow: 0 4px 0 #a87800; }
.btn-main:active { transform: translateY(4px); box-shadow: none; }
.btn:disabled { opacity: .5; box-shadow: none; cursor: not-allowed; }
```

## Screens

**Login and home.** The most decorated screens: large logo, sparse pixel stars, one pixel band. Home shows XP and tier, then Create room (yellow), then Join with a six-box code field.

**Lobby.** Room code is the largest thing on the page, with a Copy button. Player cards show avatar, name, host tag and `Ready` or `Not ready`. Empty seats are dashed outlines.

**Match (desktop).** No decoration here.

```
+----------------------------------------------------------+
| ROUND 3/7  BUG HUNTER                2:14      You: 200  |
+---------------------------+------------------------------+
| Prompt                    | locked code (dimmed)         |
| Sample tests              | YOUR EDIT (cyan left border) |
| Attempts left: 2          | locked code (dimmed)         |
|                           | verdict line       [ SUBMIT ]|
+---------------------------+------------------------------+
| player_two  Submitted     player_three  Solving          |
+----------------------------------------------------------+
```

**Match (phone).** Sticky header with round and timer, then prompt, editor, submit, players. MCQ options are full-width rows at least 48px tall.

**Round review.** Large `+137` or `+0`, then the solution and explanation, then standings with your row marked in cyan. If there was no speed bonus, say why: "No speed bonus: not everyone solved it."

**Final result.** Pixel art returns: podium for the top three, then the full table, XP earned and Play again.

## States

| State | Look | Words |
|---|---|---|
| Timer, normal | `ink` | `2:14` |
| Timer, last 10 s | `wrong`, one pulse per second | `0:09` |
| Timer at zero | `muted` | `Time's up` |
| MCQ selected | cyan border, `raised` fill | |
| MCQ sent | Options locked | `Answer locked. Result after the round` |
| PENDING | Button disabled, three stepping pixels | `Running tests` |
| ACCEPTED | `correct` | `✓ Accepted` |
| WRONG_ANSWER | `wrong`, failed sample shown | `✗ Wrong answer. 2 attempts left` |
| COMPILE_ERROR | `wrong`, compiler text in a code block | `Doesn't compile` |
| RUNTIME_ERROR | `wrong` | `Your code crashed` |
| TIME_LIMIT | `wrong` | `Too slow. Check for an endless loop` |
| INTERNAL_ERROR | `muted` | `The judge failed. This attempt wasn't counted` |
| Player status | Solving `muted`, Submitted `info` | Never green: that would leak the result |
| Offline | Banner, editor stays visible | `Reconnecting. The clock is still running` |

## Code editor theme

```ts
monaco.editor.defineTheme('dimaaglagaa', {
  base: 'vs-dark', inherit: true,
  rules: [
    { token: 'keyword', foreground: 'FF8AB0' },
    { token: 'string', foreground: 'FFBE0B' },
    { token: 'number', foreground: '4DEEEA' },
    { token: 'comment', foreground: 'A090B8' },
  ],
  colors: {
    'editor.background': '#0D0618', 'editor.foreground': '#E8E0F0',
    'editorLineNumber.foreground': '#A090B8', 'editorCursor.foreground': '#4DEEEA',
    'editor.selectionBackground': '#3B2466',
  },
});
```

Options: `minimap: { enabled: false }`, `fontSize: 15`, `scrollBeyondLastLine: false`, `automaticLayout: true`.

## Pixel avatars

Every player gets a small creature generated from their user ID. No image files, no uploads, and it is ours.

```tsx
const COLORS = ['#ffbe0b', '#4deeea', '#3ddc97', '#c79bf2'];

export function PixelAvatar({ seed, size = 40 }: { seed: string; size?: number }) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13;
  const cells: [number, number][] = [];
  for (let i = 0; i < 15; i++) {
    if (!((h >>> i) & 1)) continue;
    const x = i % 3, y = Math.floor(i / 3);
    cells.push([x, y]);
    if (x < 2) cells.push([4 - x, y]);
  }
  return (
    <svg width={size} height={size} viewBox="-1 -1 7 7" shapeRendering="crispEdges" aria-hidden="true">
      <rect x={-1} y={-1} width={7} height={7} fill="#231540" />
      {cells.map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width={1} height={1} fill={COLORS[(h >>> 16) % 4]} />)}
    </svg>
  );
}
```

## Motion

Keep it short and stepped, like a sprite: `transition: transform 120ms steps(3)`.

- Round start: round name for 1 second, inside the countdown. Round 7 is `FINAL BOSS`, in pink.
- Review: score counts up over 600ms.
- Final result: one burst of pixel confetti for the winner.
- During a round: nothing moves except the timer.

## Do not

- Copy the Jules octopus, logotype or page layout.
- Use ASCII art for the logo. It breaks on phones and screen readers. Set `DIMAAGLAGAA` in Silkscreen: 48px on desktop, 32px on phones, or stacked as `DIMAAG` over `LAGAA`.
- Add a light mode, a third font, or glow effects.

## Build order tonight

1. Tokens, fonts, `.btn`, card (with module A1, about 15 minutes).
2. Match screen, timer and all states (A5, A6).
3. Lobby and avatars (A4).
4. Review and final result (A6, A7).
5. Only if time remains: stars, pixel band, podium, confetti.
