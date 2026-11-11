#!/usr/bin/env node
/**
 * Style guard for the design system (see .kiro/steering/frontend-ui.md).
 * Fails when components use:
 *  - inline style objects that set anything other than CSS custom properties (--foo)
 *  - hex / rgb() / rgba() / hsl() colour literals
 *  - !important
 *  - JS hover styling (onMouseEnter/onMouseLeave that touch .style)
 *  - removed libraries (MUI, Emotion, framer-motion)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SCAN_DIRS = ['components', 'App.jsx'];
const EXTS = /\.(jsx?|tsx?)$/;

const RULES = [
  { name: 'hex colour', re: /(?<![\w&/-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b(?![\w-])/g },
  { name: 'rgb()/hsl() colour', re: /\b(?:rgba?|hsla?)\(/g },
  { name: '!important', re: /!important/g },
  { name: 'JS hover styling', re: /onMouse(?:Enter|Leave)=\{[^}]*\.style\./g },
  { name: 'removed library import', re: /from\s+['"](?:@mui\/|@emotion\/|framer-motion)/g },
];

function walk(p, out) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const f of readdirSync(p)) walk(join(p, f), out);
  } else if (EXTS.test(p)) {
    out.push(p);
  }
  return out;
}

/** Returns the text of each `style={{ ... }}` object (balanced braces). */
function styleObjects(src) {
  const found = [];
  let i = src.indexOf('style={{');
  while (i !== -1) {
    let depth = 0;
    let j = i + 'style={'.length;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    found.push({ index: i, text: src.slice(i + 'style={{'.length, j) });
    i = src.indexOf('style={{', j);
  }
  return found;
}

function lineOf(src, index) {
  return src.slice(0, index).split('\n').length;
}

const files = SCAN_DIRS.flatMap((d) => walk(join(ROOT, d), []));
const problems = [];

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const rel = relative(join(ROOT, '..'), file);

  for (const rule of RULES) {
    for (const m of src.matchAll(rule.re)) {
      // Allow colour literals inside comments.
      const lineStart = src.lastIndexOf('\n', m.index) + 1;
      const line = src.slice(lineStart, src.indexOf('\n', m.index) === -1 ? undefined : src.indexOf('\n', m.index));
      const before = line.slice(0, m.index - lineStart);
      if (before.includes('//') || /^\s*\*/.test(line) || before.includes('/*')) continue;
      problems.push(`${rel}:${lineOf(src, m.index)}  ${rule.name}: ${m[0]}`);
    }
  }

  for (const { index, text } of styleObjects(src)) {
    // Every top-level key must be a quoted CSS custom property: '--name': value
    const keys = [...text.matchAll(/(?:^|,)\s*(['"]?)([\w-]+)\1\s*:/g)].map((k) => k[2]);
    const bad = keys.filter((k) => !k.startsWith('--'));
    if (bad.length || keys.length === 0) {
      problems.push(`${rel}:${lineOf(src, index)}  inline style with non-variable keys: ${bad.join(', ') || '(spread or computed)'}`);
    }
  }
}

if (problems.length) {
  console.error(`Style check failed (${problems.length}):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`Style check passed (${files.length} files).`);
