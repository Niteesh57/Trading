import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Crown, Search, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/sonner';
import { EmptyState, ErrorState, Hint, PageHeader, SkeletonRows } from '@/components/shared';
import { getAdminUsers, updateAdminUserPlan } from '@/services/api';

const isAdminUser = (u) => u?.role === 'admin' || u?.email === 'admin517@gmail.com';

/** Admin: every user with a plan dropdown (Free / Premium). Admins always have premium. */
export default function UsersPage({ user, onBack }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState(null);

  const allowed = isAdminUser(user);
  useAssistantSurface('users', allowed ? {
    controls: { search: field(search, null, setSearch) },
    read: () => loading ? 'User counts are loading.' : `Accounts displayed in this directory: ${users.length}.`,
  } : {});

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError('');
    try {
      const data = await getAdminUsers(1, 200);
      setUsers(data?.users || []);
    } catch (err) {
      setError(err?.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, [allowed]);

  useEffect(() => {
    load();
  }, [load]);

  const changePlan = async (target, plan) => {
    const previous = target.plan || 'free';
    if (plan === previous) return;
    setSavingId(target.id);
    setUsers((list) => list.map((u) => (u.id === target.id ? { ...u, plan } : u)));
    try {
      await updateAdminUserPlan(target.id, plan);
      toast.success(`${target.username} is now on the ${plan} plan.`);
    } catch (err) {
      setUsers((list) => list.map((u) => (u.id === target.id ? { ...u, plan: previous } : u)));
      toast.error(err?.message || 'Could not change the plan.');
    } finally {
      setSavingId(null);
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => `${u.username || ''} ${u.email || ''} ${u.full_name || ''}`.toLowerCase().includes(q));
  }, [users, search]);

  const premiumCount = useMemo(() => users.filter((u) => isAdminUser(u) || u.plan === 'premium').length, [users]);

  if (!allowed) {
    return (
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title="Access restricted"
            description="This page is for administrators."
            action={
              onBack && (
                <Button variant="outline" size="sm" onClick={onBack}>
                  <ArrowLeft />
                  Back
                </Button>
              )
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-3">
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 w-fit">
            <ArrowLeft /> Back
          </Button>
        )}
        <PageHeader
          title="Users"
          description={loading ? 'Loading users…' : `${users.length} users · ${premiumCount} on premium`}
          actions={
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search users"
                aria-label="Search users"
                className="h-8 w-56 pl-8 text-[13px]"
              />
            </div>
          }
        />
      </div>

      <Card>
        <CardContent className="px-2">
          {error ? (
            <ErrorState description={error} onRetry={load} />
          ) : loading && users.length === 0 ? (
            <SkeletonRows rows={6} className="px-3" />
          ) : visible.length === 0 ? (
            <EmptyState title="No users found" description={search ? 'Try a different search.' : undefined} className="py-10" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>User</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-40">
                    <Hint id="users_plan">Plan</Hint>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((u) => {
                  const admin = isAdminUser(u);
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">{u.full_name || u.username}</span>
                          <span className="text-[11px] text-muted-foreground">@{u.username}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant={admin ? 'default' : 'outline'} className="capitalize">
                          {admin ? 'admin' : u.role || 'user'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.is_active ? 'gain' : 'loss'}>{u.is_active ? 'Active' : 'Disabled'}</Badge>
                      </TableCell>
                      <TableCell>
                        {admin ? (
                          <Badge variant="info">
                            <Crown /> Premium · admin
                          </Badge>
                        ) : (
                          <Select value={u.plan || 'free'} onValueChange={(v) => changePlan(u, v)} disabled={savingId === u.id}>
                            <SelectTrigger size="sm" className="w-32" aria-label={`Plan for ${u.username}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="free">Free</SelectItem>
                              <SelectItem value="premium">Premium</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
