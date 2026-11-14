import { useMemo, useState } from 'react';
import { Activity, FlaskConical, Flame, Layers, Pause, Play, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/shared/Hint';
import { cn } from '@/lib/utils';

/* Pure-CSS animated panel for the sign-in screen. Keyframes live in styles/app.css (--animate-hero-*).
   Every animated element carries PAUSE so the pause button can freeze the whole scene. */
const PAUSE = 'group-data-[paused=true]/hero:[animation-play-state:paused]';

const W = 400;
const H = 240;
const STEP = 20;
const X0 = 20;
const CLOSES = [40, 44, 41, 47, 50, 46, 52, 55, 51, 58, 62, 57, 64, 67, 63, 70, 74, 78];
const y = (v) => H - 20 - v * 2;

function buildSeries() {
  return CLOSES.map((close, i) => {
    const open = i === 0 ? 38 : CLOSES[i - 1];
    const wick = 3 + ((i * 7) % 4);
    const cx = X0 + i * STEP;
    return {
      cx,
      up: close >= open,
      top: y(Math.max(open, close)),
      bodyH: Math.max(Math.abs(y(open) - y(close)), 2),
      wickTop: y(Math.max(open, close) + wick),
      wickBottom: y(Math.min(open, close) - wick),
      lineY: y(close),
    };
  });
}

const CHIPS = [
  { label: 'Live quotes', icon: Activity, pos: 'top-[33%] left-[7%]' },
  { label: 'Strategy builder', icon: SlidersHorizontal, pos: 'top-[27%] right-[8%]' },
  { label: 'Backtesting', icon: FlaskConical, pos: 'top-[43%] left-[31%]' },
  { label: 'Morning scanner', icon: Flame, pos: 'top-[39%] right-[20%]' },
  { label: 'Options chains', icon: Layers, pos: 'top-[29%] left-[40%]' },
];

export function AuthHero({ className }) {
  const [paused, setPaused] = useState(false);
  const series = useMemo(buildSeries, []);
  const linePath = useMemo(() => series.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.cx} ${c.lineY}`).join(' '), [series]);
  const last = series[series.length - 1];

  return (
    <div
      data-paused={paused}
      className={cn('group/hero relative isolate flex-col overflow-hidden rounded-2xl border bg-muted', className)}
    >
      {/* Atmosphere */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-br from-info-soft via-transparent to-gain-soft" />
      <div aria-hidden="true" className={cn('absolute -top-24 -left-24 -z-10 size-96 rounded-full bg-info-soft blur-3xl animate-hero-drift', PAUSE)} />
      <div
        aria-hidden="true"
        className={cn('absolute -right-24 bottom-1/4 -z-10 size-96 rounded-full bg-gain-soft blur-3xl animate-hero-drift [animation-direction:alternate-reverse]', PAUSE)}
      />
      <svg aria-hidden="true" className="absolute inset-0 -z-10 size-full" preserveAspectRatio="none">
        <defs>
          <pattern id="auth-hero-grid" width="44" height="44" patternUnits="userSpaceOnUse">
            <path d="M44 0H0V44" fill="none" className="stroke-border" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#auth-hero-grid)" className="opacity-60" />
      </svg>
      <span
        aria-hidden="true"
        className={cn('absolute -top-10 -right-4 -z-10 font-mono text-[22rem] leading-none font-bold text-foreground/5 select-none animate-hero-float', PAUSE)}
      >
        Σ
      </span>

      {/* Headline */}
      <div className="relative z-10 flex flex-col gap-3 p-8 xl:p-12">
        <h2 className="text-4xl leading-[1.08] font-semibold tracking-tight xl:text-5xl">
          <span className="block animate-in fade-in-0 slide-in-from-bottom-3 duration-700 [animation-fill-mode:backwards]">Formulate first.</span>
          <span className="block animate-in fade-in-0 slide-in-from-bottom-3 duration-700 [animation-delay:350ms] [animation-fill-mode:backwards]">
            Then trade.
          </span>
        </h2>
        <p className="max-w-xs animate-in fade-in-0 text-[13px] leading-relaxed text-muted-foreground duration-700 [animation-delay:700ms] [animation-fill-mode:backwards]">
          Charts, strategies and backtests for the US markets, in one place.
        </p>
      </div>

      {/* Floating feature chips */}
      {CHIPS.map(({ label, icon: Icon, pos }, i) => (
        <div
          key={label}
          style={{ '--i': i }}
          className={cn(
            'absolute z-10 hidden items-center gap-1.5 rounded-full border bg-card/80 px-3 py-1.5 text-xs font-medium shadow-float backdrop-blur-md [@media(min-height:680px)]:flex',
            'animate-hero-float [animation-delay:calc(var(--i)*-1.4s)]',
            PAUSE,
            pos
          )}
        >
          <Icon className="size-3.5 text-info" />
          {label}
        </div>
      ))}

      {/* Candles + trend line */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax meet"
        className="absolute inset-x-0 bottom-0 z-0 h-[46%] w-full"
      >
        {series.map((c, i) => (
          <g
            key={c.cx}
            style={{ '--i': i }}
            className={cn(
              'origin-bottom [transform-box:fill-box] animate-hero-candle [animation-delay:calc(var(--i)*170ms)]',
              PAUSE,
              c.up ? 'fill-gain stroke-gain' : 'fill-loss stroke-loss'
            )}
          >
            <line x1={c.cx} x2={c.cx} y1={c.wickTop} y2={c.wickBottom} strokeWidth="1.5" strokeLinecap="round" />
            <rect x={c.cx - 5} y={c.top} width="10" height={c.bodyH} rx="1.5" stroke="none" />
          </g>
        ))}
        <path
          d={linePath}
          pathLength="1"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1"
          className={cn('stroke-info animate-hero-line', PAUSE)}
        />
        <circle cx={last.cx} cy={last.lineY} r="3.5" className="fill-info" />
        <circle
          cx={last.cx}
          cy={last.lineY}
          r="3.5"
          className={cn('origin-center fill-info [transform-box:fill-box] animate-ping', PAUSE)}
        />
      </svg>

      {/* Pause / play, like the reference sign-in page */}
      <div className="absolute right-4 bottom-4 z-20">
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
