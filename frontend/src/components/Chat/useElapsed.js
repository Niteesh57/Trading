import { useEffect, useState } from 'react';

/** Seconds since `startedAt`, re-rendering twice a second while `running`. */
export function useElapsed(startedAt, running) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);
  return startedAt ? Math.max(0, now - startedAt) / 1000 : 0;
}

