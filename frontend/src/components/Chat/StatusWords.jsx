import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/** Words for each stage of an answer, shown one after another while the analyst works. */
const WORDS = {
  thinking: ['Thinking', 'Reading your question', 'Planning the approach', 'Weighing it up'],
  tool: ['Fetching market data', 'Analyzing', 'Crunching the numbers', 'Checking the indicators', 'Cross-checking'],
  writing: ['Writing the answer', 'Summarizing', 'Putting it together'],
};

/** Which stage the streaming assistant message is in, from its last part. */
export function phaseOf(message) {
  const last = message?.parts?.[message.parts.length - 1];
  if (!last || last.type === 'reasoning') return 'thinking';
  if (last.type === 'tool') return 'tool';
  return 'writing';
}

/** A shimmering status line that cycles through words for the current stage, like “Analyzing…”. */
export function StatusWords({ phase = 'thinking', className }) {
  const words = WORDS[phase] || WORDS.thinking;
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setIndex(0);
    const timer = setInterval(() => setIndex(i => (i + 1) % words.length), 2200);
    return () => clearInterval(timer);
  }, [words]);
  const word = words[index % words.length];
  return (
    <span className={cn('inline-flex min-w-0', className)} role="status" aria-live="polite">
      <span key={word} className="text-shimmer truncate animate-in fade-in-0 slide-in-from-bottom-1 duration-300">{word}…</span>
    </span>
  );
}
