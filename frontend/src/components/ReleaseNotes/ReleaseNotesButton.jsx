import { lazy, Suspense, useCallback, useState } from 'react';
import { Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/shared/Hint';
import { RELEASE } from '@/releases/currentRelease';

const ReleaseNotesDialog = lazy(() => import('./ReleaseNotesDialog'));

const SEEN_KEY = 'quantpulse_release_seen';

function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === RELEASE.version;
  } catch {
    return false;
  }
}

/** Navbar entry for the release notes. Shows a dot until the current version has been opened once. */
export default function ReleaseNotesButton() {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);

  const openDialog = useCallback(() => {
    setOpen(true);
    setSeen(true);
    try {
      localStorage.setItem(SEEN_KEY, RELEASE.version);
    } catch {
      /* storage unavailable */
    }
  }, []);

  return (
    <>
      <Hint label={`Release notes · v${RELEASE.version}`} asChild>
        <Button variant="ghost" size="sm" onClick={openDialog} aria-label={`Release notes, version ${RELEASE.version}`} className="relative gap-1.5 px-2 max-md:w-8 max-md:px-0">
          <Gift />
          <span className="hidden text-xs font-medium 2xl:inline">Release notes</span>
          <span className="hidden rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground md:inline">v{RELEASE.version}</span>
          {!seen && <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-gain ring-2 ring-background" />}
        </Button>
      </Hint>
      {open && (
        <Suspense fallback={null}>
          <ReleaseNotesDialog open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  );
}
