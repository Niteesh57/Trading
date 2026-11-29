import { useLayoutEffect, useRef } from 'react';

export function WorkspaceGuide({ target }) {
  const box = useRef(null);
  const lastPoint = useRef(null);
  useLayoutEffect(() => {
    if (!target) { lastPoint.current = null; return undefined; }
    const { node } = target;
    const overlay = box.current;
    const origin = lastPoint.current;
    let frame, motion, previous = '', entered = false;
    // Follow scroll containers, virtualized rows and responsive layouts for the life of this passage.
    const ancestors = [];
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const css = getComputedStyle(parent);
      if (/(auto|scroll|hidden|clip)/.test(css.overflow + css.overflowX + css.overflowY)) ancestors.push(parent);
    }
    function position() {
      if (!node.isConnected) { overlay.hidden = true; return; }
      const bounds = node.getBoundingClientRect();
      let left = Math.max(6, bounds.left - 3), right = Math.min(innerWidth - 6, bounds.right + 3);
      let top = Math.max(6, bounds.top - 3), bottom = Math.min(innerHeight - 6, bounds.bottom + 3);
      for (const parent of ancestors) {
        const b = parent.getBoundingClientRect();
        left = Math.max(left, b.left); right = Math.min(right, b.right);
        top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom);
      }
      const panel = document.querySelector('[data-assistant-transcript][data-state="open"]');
      if (panel) right = Math.min(right, panel.getBoundingClientRect().left - 4);
      const rect = [left, top, right - left, bottom - top].map(Math.round);
      overlay.hidden = rect[2] < 6 || rect[3] < 6;
      if (rect.join() !== previous) {
        ['--guide-x', '--guide-y', '--guide-w', '--guide-h'].forEach((key, i) => overlay.style.setProperty(key, rect[i] + 'px'));
        previous = rect.join();
      }
      if (!overlay.hidden) {
        if (!entered && origin && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          motion = overlay.firstElementChild.animate([
            { transform: `translate(${origin.x - rect[0]}px, ${origin.y - rect[1]}px)` },
            { transform: 'translate(0, 0)' },
          ], { duration: 200, easing: 'ease-out' });
        }
        entered = true;
        lastPoint.current = { x: rect[0], y: rect[1] };
      }
      frame = requestAnimationFrame(position);
    }
    position();
    return () => { cancelAnimationFrame(frame); motion?.cancel(); };
  }, [target]);
  if (!target) return null;
  return <div ref={box} aria-hidden="true" data-assistant-highlight={target.id}
    className="pointer-events-none fixed top-0 left-0 z-40 h-(--guide-h) w-(--guide-w) translate-x-(--guide-x) translate-y-(--guide-y) rounded-lg border-2 border-info shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-info)_18%,transparent),0_0_14px_color-mix(in_srgb,var(--color-info)_40%,transparent)]">
    <span className="absolute -top-1.5 left-2 size-2.5 rounded-full bg-info ring-2 ring-background" />
  </div>;
}
