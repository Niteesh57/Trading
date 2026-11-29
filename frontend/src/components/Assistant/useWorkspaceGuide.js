import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { currentSurface, useAssistantSurfaces } from './surfaces';
import { targetNode } from './page';

// Match saved passages to the actual reply. Unlinked text still plays in its original order.
function passages(turn) {
  const text = typeof turn === 'string' ? turn : turn?.spoken_reply || turn?.reply || '';
  const parts = [];
  let cursor = 0;
  for (const result of turn?.results || []) {
    if (!result.ok || !result.page) continue;
    for (const step of result.guide || []) {
      const at = text.indexOf(step.text, cursor);
      if (at < 0 || !step.text) continue;
      if (text.slice(cursor, at).trim()) parts.push({ text: text.slice(cursor, at).trim() });
      parts.push({ ...step, page: result.page });
      cursor = at + step.text.length;
    }
  }
  if (text.slice(cursor).trim()) parts.push({ text: text.slice(cursor).trim() });
  return parts;
}

function atPage(here, page) {
  return page && here.view === page.view && (!page.symbol || here.symbol === page.symbol) && (!page.tab || here.tab === page.tab);
}

function verticalSpace(node) {
  let top = 0, bottom = innerHeight;
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(parent).overflowY)) {
      const bounds = parent.getBoundingClientRect();
      top = Math.max(top, bounds.top);
      bottom = Math.min(bottom, bounds.bottom);
    }
  }
  const rect = node.getBoundingClientRect();
  return { visible: Math.min(bottom, rect.bottom) - Math.max(top, rect.top),
    needed: Math.min(rect.height, Math.max(20, (bottom - top) * .7)), rect };
}

export function useWorkspaceGuide(app, uncoverTarget) {
  const registry = useAssistantSurfaces();
  const location = useRef(app);
  const cycle = useRef(0);
  const timer = useRef(null);
  const frame = useRef(null);
  const [target, setTarget] = useState(null);
  useLayoutEffect(() => { location.current = app; }, [app]);
  const destination = useRef(null);
  const invalidate = useCallback(() => {
    cycle.current++;
    destination.current = null;
    clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
  }, []);
  const clear = useCallback(() => {
    invalidate();
    setTarget(null);
    return cycle.current;
  }, [invalidate]);
  useLayoutEffect(() => {
    if (!atPage(location.current, destination.current)) invalidate();
    return () => setTarget(null);
  }, [app.view, app.tab, app.symbol, invalidate]);
  useEffect(() => invalidate, [invalidate]);
  useEffect(() => {
    window.addEventListener('pagehide', clear);
    window.addEventListener('wheel', clear, { passive: true });
    window.addEventListener('touchmove', clear, { passive: true });
    return () => {
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('wheel', clear);
      window.removeEventListener('touchmove', clear);
    };
  }, [clear]);

  function point(part, token) {
    if (cycle.current !== token) return;
    cancelAnimationFrame(frame.current);
    const { page, target: id } = part;
    const here = location.current;
    if (!id || !atPage(here, page)) {
      setTarget(null);
      return;
    }
    const reveal = node => {
      if (cycle.current !== token) return;
      if (!node) { setTarget(null); return; }
      setTarget({ node, id, page, token });
    };
    const node = targetNode(page.view, id);
    if (node || !id.startsWith('stock_')) { reveal(node); return; }
    currentSurface(registry, here.view).revealStock?.(id.slice(6));
    let frames = 0;
    const mounted = () => {
      if (cycle.current !== token) return;
      const row = targetNode(page.view, id);
      if (row || ++frames > 30) reveal(row);
      else frame.current = requestAnimationFrame(mounted);
    };
    frame.current = requestAnimationFrame(mounted);
  }

  function canWalk(parts) {
    const places = parts.filter(p => p.page);
    return places.some(p => atPage(location.current, p.page)) && places.some(p => !atPage(location.current, p.page));
  }

  async function prepare(part, token, walk) {
    if (!part.page || !part.target || cycle.current !== token) return;
    const { view, symbol, tab } = part.page;
    if (!atPage(location.current, part.page)) {
      if (!walk) return;
      // Revisit only destinations inspected in this turn. A replay never runs its saved actions.
      destination.current = part.page;
      location.current.navigate({ view, symbol, tab });
      const deadline = performance.now() + 8000;
      while (cycle.current === token && performance.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 50));
        if (atPage(location.current, part.page) && !location.current.loading) {
          const node = targetNode(view, part.target);
          if (node && node.getAttribute('aria-busy') !== 'true') break;
          const report = currentSurface(registry, view).report;
          if (report && !report.loading && report.reveal) break;
        }
      }
    }
    if (cycle.current !== token || !atPage(location.current, part.page)) return;
    let node = targetNode(view, part.target);
    const report = currentSurface(registry, view).report;
    if (!node && report?.reveal?.(part.target)) {
      for (let i = 0; !node && i < 35 && cycle.current === token; i++) {
        await new Promise(resolve => setTimeout(resolve, 32));
        node = targetNode(view, part.target);
      }
    }
    if (!node && part.target.startsWith('stock_')) {
      currentSurface(registry, view).revealStock?.(part.target.slice(6));
      for (let i = 0; !node && i < 12 && cycle.current === token; i++) {
        await new Promise(resolve => setTimeout(resolve, 30));
        node = targetNode(view, part.target);
      }
    }
    if (!node || cycle.current !== token) return;
    uncoverTarget(node);
    if (node.closest('[data-slot="table-container"]')) node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
    let space = verticalSpace(node);
    if (space.visible >= space.needed - 2) return;
    const block = space.rect.height > innerHeight * .7 ? 'start' : 'center';
    node.scrollIntoView({ block, inline: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    const until = performance.now() + 900;
    while (space.visible < space.needed - 2 && cycle.current === token && performance.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 32));
      space = verticalSpace(node);
    }
    if (cycle.current === token && space.visible < space.needed - 2) {
      node.scrollIntoView({ block, inline: 'nearest', behavior: 'instant' });
    }
  }
  async function narrate(turn, say, signal, live = true) {
    const token = clear();
    const parts = passages(turn);
    const walk = live && canWalk(parts);
    const abort = () => { if (cycle.current === token) clear(); };
    signal.addEventListener('abort', abort, { once: true });
    try {
      for (const part of parts) {
        signal.throwIfAborted();
        await prepare(part, token, walk);
        signal.throwIfAborted();
        await say(part.text, () => point(part, token));
      }
    } finally {
      signal.removeEventListener('abort', abort);
      abort();
    }
  }
  function present(turn) {
    const steps = passages(turn).filter(p => p.page);
    const token = clear();
    const walk = canWalk(steps);
    async function next(i) {
      if (cycle.current !== token) return;
      if (i === steps.length) { clear(); return; }
      await prepare(steps[i], token, walk);
      if (cycle.current !== token) return;
      point(steps[i], token);
      timer.current = setTimeout(() => next(i + 1), Math.min(6500, Math.max(2800, steps[i].text.length * 40)));
    }
    if (steps.length) next(0);
  }
  return { target: atPage(app, target?.page) ? target : null, clear, narrate, present };
}
