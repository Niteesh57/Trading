import { useId, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/shared/Hint';
import { cn } from '@/lib/utils';

/* Pure-CSS sign-in panel. Keyframes and colour fields live in styles/app.css (--animate-hero-*, .hero-*).
   One price line draws itself, three levels settle onto it, then a soft light keeps flowing along the line
   over a slowly turning aurora. Every animated element carries PAUSE so the pause button freezes the scene. */
const PAUSE = 'group-data-[paused=true]/hero:[animation-play-state:paused]';

const W = 600;
const H = 300;
// A calm uptrend with two pullbacks, in chart units (0 = bottom, 100 = top).
const POINTS = [18, 24, 21, 30, 36, 31, 27, 38, 47, 44, 52, 61, 56, 50, 58, 69, 76, 72, 83, 90];
const px = (i) => 8 + (i / (POINTS.length - 1)) * (W - 32);
const py = (v) => H - 24 - (v / 100) * (H - 64);

/** Catmull-Rom spline through the points, as cubic Bezier segments. */
function smoothPath() {
  const p = POINTS.map((v, i) => [px(i), py(v)]);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i - 1] ?? p[i];
    const [x1, y1] = p[i];
    const [x2, y2] = p[i + 1];
    const [x3, y3] = p[i + 2] ?? p[i + 1];
    const c1 = [x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6];
    const c2 = [x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return d;
}

const LINE = smoothPath();
const AREA = `${LINE} L${W} ${H} L0 ${H} Z`;
const END = { x: px(POINTS.length - 1), y: py(POINTS[POINTS.length - 1]) };

// Levels the AI would find on this line: support, the breakout level and resistance.
const LEVELS = [
  { label: 'Support', value: 26, tone: 'gain' },
  { label: 'Breakout', value: 52, tone: 'info' },
  { label: 'Resistance', value: 76, tone: 'muted' },
];
const TONE = {
  gain: { line: 'stroke-gain', text: 'text-gain' },
  info: { line: 'stroke-info', text: 'text-info' },
  muted: { line: 'stroke-muted-foreground', text: 'text-muted-foreground' },
};

const FEATURES = ['AI levels', 'Premium strategies', 'Backtests', 'Super Assistant'];

/** `compact` is the short banner shown above the form on phones and tablets. */
export function AuthHero({ className, compact = false }) {
  const [paused, setPaused] = useState(false);
  const uid = useId().replace(/:/g, '');
  const ids = { grid: `${uid}-grid`, area: `${uid}-area`, stroke: `${uid}-stroke` };

  return (
    <div
      data-paused={paused}
      className={cn('group/hero relative isolate flex-col overflow-hidden rounded-2xl border bg-card', className)}
    >
      {/* Atmosphere: a slow aurora, a breathing glow and a grid that fades toward the edges */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
        <div className={cn('hero-aurora absolute top-1/2 left-1/2 size-[160%] -translate-x-1/2 -translate-y-1/2 opacity-40 blur-3xl', PAUSE)}>
          <div className={cn('hero-aurora size-full animate-hero-aurora', PAUSE)} />
        </div>
        <div className={cn('absolute bottom-[18%] left-[62%] size-72 rounded-full bg-info-soft blur-3xl animate-hero-breathe', PAUSE)} />
        <svg className="hero-grid-fade absolute inset-0 size-full" preserveAspectRatio="none">
          <defs>
            <pattern id={ids.grid} width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M48 0H0V48" fill="none" className="stroke-border" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${ids.grid})`} />
        </svg>
      </div>

      {/* Headline */}
      <div className={cn('relative z-10 flex flex-col', compact ? 'gap-2 p-5' : 'gap-4 p-8 xl:p-12')}>
        <h2 className={cn('leading-[1.04] font-semibold tracking-tight', compact ? 'text-3xl' : 'text-5xl xl:text-6xl')}>
          <span className={cn('block animate-hero-rise [animation-delay:150ms]', PAUSE)}>Formulate first.</span>
          <span className={cn('block animate-hero-rise [animation-delay:450ms]', PAUSE)}>
            <span className={cn('hero-sheen-text block animate-hero-sheen [animation-delay:3s]', PAUSE)}>Then trade.</span>
          </span>
        </h2>
        <p className={cn(compact ? 'hidden' : 'max-w-sm text-sm', 'leading-relaxed text-muted-foreground animate-hero-rise [animation-delay:800ms]', PAUSE)}>
          Charts, levels, strategies and backtests for the US markets, in one calm place.
        </p>
        <ul className={cn('flex-wrap gap-x-4 gap-y-1.5 pt-1', compact ? 'hidden' : 'flex')}>
          {FEATURES.map((f, i) => (
            <li
              key={f}
              style={{ '--i': i }}
              className={cn('flex items-center gap-1.5 text-xs font-medium text-muted-foreground animate-hero-rise [animation-delay:calc(1.1s+var(--i)*120ms)]', PAUSE)}
            >
              <span aria-hidden="true" className="size-1 rounded-full bg-info" />
              {f}
            </li>
          ))}
        </ul>
      </div>

      {/* The chart: area, levels, the line drawing itself, light flowing along it */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio={compact ? 'xMidYMax slice' : 'xMidYMax meet'}
        className={cn('absolute inset-x-0 bottom-0 z-0 w-full', compact ? 'h-[70%]' : 'h-[60%]')}
      >
        <defs>
          <linearGradient id={ids.area} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" className="[stop-color:var(--info)] [stop-opacity:0.28]" />
            <stop offset="1" className="[stop-color:var(--info)] [stop-opacity:0]" />
          </linearGradient>
          <linearGradient id={ids.stroke} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" className="[stop-color:var(--info)] [stop-opacity:0.2]" />
            <stop offset="0.6" className="[stop-color:var(--info)]" />
            <stop offset="1" className="[stop-color:var(--gain)]" />
          </linearGradient>
        </defs>

        <path d={AREA} fill={`url(#${ids.area})`} className={cn('animate-in fade-in-0 duration-1000 [animation-delay:1.6s] [animation-fill-mode:backwards]', PAUSE)} />

        {LEVELS.map((l, i) => (
          <g
            key={l.label}
            style={{ '--i': i }}
            className={cn('origin-left [transform-box:fill-box] animate-hero-level [animation-delay:calc(1.4s+var(--i)*220ms)]', PAUSE)}
          >
            <line x1="0" x2={W} y1={py(l.value)} y2={py(l.value)} strokeWidth="1" strokeDasharray="4 6" className={cn(TONE[l.tone].line, 'opacity-60')} />
            <text x="12" y={py(l.value) - 6} className={cn('fill-current font-mono text-[11px]', TONE[l.tone].text)}>
              {l.label}
            </text>
          </g>
        ))}

        <path
          d={LINE}
          pathLength="1"
          fill="none"
          stroke={`url(#${ids.stroke})`}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="1"
          className={cn('animate-hero-draw', PAUSE)}
        />
        {/* A short bright segment that keeps travelling along the line once it is drawn */}
        <path
          d={LINE}
          pathLength="1"
          fill="none"
          strokeLinecap="round"
          strokeWidth="5"
          strokeDasharray="0.12 1.13"
          className={cn('stroke-gain [filter:blur(1.5px)] animate-hero-flow [animation-delay:2.8s]', PAUSE)}
        />

        <g className={cn('animate-in fade-in-0 zoom-in-50 duration-500 [animation-delay:2.6s] [animation-fill-mode:backwards]', PAUSE)}>
          <circle cx={END.x} cy={END.y} r="10" className={cn('origin-center fill-gain/30 [transform-box:fill-box] animate-ping', PAUSE)} />
          <circle cx={END.x} cy={END.y} r="5" className="fill-gain stroke-card" strokeWidth="2" />
        </g>
      </svg>

      <div className={cn('absolute z-20', compact ? 'top-3 right-3' : 'right-4 bottom-4')}>
        <Hint label={paused ? 'Play animation' : 'Pause animation'} asChild>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label={paused ? 'Play animation' : 'Pause animation'}
            className="bg-card/70 backdrop-blur-md"
          >
            {paused ? <Play /> : <Pause />}
          </Button>
        </Hint>
      </div>
    </div>
  );
}

export default AuthHero;
