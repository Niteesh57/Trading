import { useMemo, useState } from 'react';
import { MessageSquare, PanelLeftClose, PanelLeftOpen, PenLine, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

/** Server times may come without a zone (SQLite); those are UTC. */
function parseTime(value) {
  if (!value) return 0;
  const s = String(value).replace(' ', 'T');
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
  return Number.isNaN(t) ? 0 : t;
}

const GROUPS = ['Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older'];

function groupOf(time, now = new Date()) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  if (time >= startOfToday) return 'Today';
  if (time >= startOfToday - day) return 'Yesterday';
  if (time >= startOfToday - 7 * day) return 'Previous 7 days';
  if (time >= startOfToday - 30 * day) return 'Previous 30 days';
  return 'Older';
}

/** Asks before deleting. `target` is a session, 'all', or null (closed). */
function ConfirmDelete({ target, onCancel, onConfirm }) {
  const all = target === 'all';
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{all ? 'Clear all chats?' : 'Delete this chat?'}</DialogTitle>
          <DialogDescription>
            {all
              ? 'Every saved Super Formula chat will be permanently deleted from the database. This cannot be undone.'
              : <>“{target?.title}” will be permanently deleted from the database. This cannot be undone.</>}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
          <Button type="button" variant="destructive" onClick={onConfirm}><Trash2 /> {all ? 'Clear all chats' : 'Delete chat'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Narrow strip shown when the chat history is hidden: open it again, or start a new chat. */
export function ChatSidebarRail({ onExpand, onNew, className }) {
  return (
    <div className={cn('flex flex-col items-center gap-1.5 py-3', className)}>
      <Button type="button" variant="ghost" size="icon-sm" onClick={onExpand} aria-label="Show chat history" title="Show chat history">
        <PanelLeftOpen />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" onClick={onNew} aria-label="New chat" title="New chat">
        <PenLine />
      </Button>
    </div>
  );
}

/** ChatGPT-style list of saved chats: new chat at the top, chats grouped by date, delete one or clear all. */
export function ChatSidebar({ sessions, activeId, loading, onNew, onOpen, onDelete, onClearAll, onCollapse, className }) {
  const [confirm, setConfirm] = useState(null);
  const groups = useMemo(() => {
    const now = new Date();
    const byGroup = new Map(GROUPS.map(g => [g, []]));
    [...sessions]
      .sort((a, b) => parseTime(b.updated_at) - parseTime(a.updated_at))
      .forEach(s => byGroup.get(groupOf(parseTime(s.updated_at), now)).push(s));
    return GROUPS.map(g => [g, byGroup.get(g)]).filter(([, list]) => list.length);
  }, [sessions]);

  const confirmDelete = () => {
    if (confirm === 'all') onClearAll();
    else if (confirm) onDelete(confirm.id);
    setConfirm(null);
  };

  return (
    <nav aria-label="Saved chats" className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex shrink-0 items-center gap-1.5 p-3">
        <Button type="button" variant="outline" className="flex-1 justify-start" onClick={onNew}>
          <PenLine /> New chat
        </Button>
        {onCollapse && (
          <Button type="button" variant="ghost" size="icon-sm" onClick={onCollapse} aria-label="Hide chat history" title="Hide chat history">
            <PanelLeftClose />
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loading && !sessions.length ? (
          <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground"><Spinner className="size-3.5" /> Loading chats…</div>
        ) : !sessions.length ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">No saved chats yet. Your conversations will appear here.</p>
        ) : groups.map(([label, list]) => (
          <section key={label} className="mb-3">
            <h2 className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">{label}</h2>
            <ul className="flex flex-col gap-0.5">
              {list.map(s => {
                const active = s.id === activeId;
                return (
                  <li key={s.id} className="group/chat relative">
                    <button type="button" onClick={() => onOpen(s.id)} aria-current={active ? 'true' : undefined} title={s.title}
                      className={cn('flex w-full items-center gap-2 rounded-lg py-2 pr-9 pl-3 text-left text-sm transition-colors hover:bg-accent',
                        active && 'bg-accent font-medium')}>
                      <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{s.title || 'New chat'}</span>
                    </button>
                    <Button type="button" variant="ghost" size="icon-xs" aria-label={`Delete “${s.title}”`} title="Delete chat"
                      onClick={() => setConfirm(s)}
                      className={cn('absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground hover:text-destructive',
                        'opacity-0 group-hover/chat:opacity-100 focus-visible:opacity-100 max-lg:opacity-100', active && 'opacity-100')}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className="shrink-0 border-t p-3">
        <Button type="button" variant="ghost" size="sm" className="w-full justify-start text-muted-foreground hover:text-destructive"
          disabled={!sessions.length} onClick={() => setConfirm('all')}>
          <Trash2 /> Clear all chats
        </Button>
      </div>

      <ConfirmDelete target={confirm} onCancel={() => setConfirm(null)} onConfirm={confirmDelete} />
    </nav>
  );
}
