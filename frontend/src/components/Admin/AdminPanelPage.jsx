import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, MoreHorizontal, RefreshCw, Search, ShieldAlert, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import {
  getAdminStats,
  getAdminUsers,
  updateAdminUserStatus,
  clearServerCache,
  getAdminAuditLog,
} from '@/services/api';
import { Badge } from '@/components/ui/badge';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Spinner } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/sonner';
import { EmptyState, Hint, Metric, MetricGrid, PageHeader, SkeletonRows } from '@/components/shared';

function InfoRow({ label, value, valueClassName }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={valueClassName ?? 'font-medium'}>{value}</span>
    </div>
  );
}

export default function AdminPanelPage({ user, onBack }) {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'metrics' | 'audit'
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [clearing, setClearing] = useState(false);

  const isAdmin = user?.role === 'admin' || user?.email === 'admin517@gmail.com';
  useAssistantSurface('admin', isAdmin ? { controls: {
    tab: field(activeTab, ['users', 'metrics', 'audit'], setActiveTab),
  }, read: () => loading ? 'Admin metrics are loading.' : `Admin console · ${activeTab} tab.` } : {});

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [statsData, usersData, auditData] = await Promise.all([
        getAdminStats().catch(() => null),
        getAdminUsers(1, 100).catch(() => ({ users: [] })),
        getAdminAuditLog(1, 50).catch(() => ({ logs: [] })),
      ]);
      setStats(statsData);
      setUsers(usersData?.users || []);
      setAuditLogs(auditData?.logs || []);
    } catch {
      setErrorMsg('Failed to load administrative console data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleUserStatus = async (targetUser) => {
    const newStatus = !targetUser.is_active;
    try {
      await updateAdminUserStatus(targetUser.id, newStatus);
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, is_active: newStatus } : u)));
      toast.success(`User ${targetUser.username} ${newStatus ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update user status.');
    }
  };

  const handleClearCache = async () => {
    try {
      setClearing(true);
      const res = await clearServerCache();
      toast.success(res?.message || 'Server cache cleared.');
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to clear cache.');
    } finally {
      setClearing(false);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!userSearch) return users;
    const q = userSearch.toLowerCase();
    return users.filter(
      (u) =>
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.full_name && u.full_name.toLowerCase().includes(q))
    );
  }, [users, userSearch]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title="Access restricted"
            description="This console is for administrators. Sign in with an admin account to continue."
            action={
              onBack && (
                <Button variant="outline" size="sm" onClick={onBack}>
                  <ArrowLeft />
                  Back to dashboard
                </Button>
              )
            }
          />
        </Card>
      </div>
    );
  }

  const totalUsers = stats?.total_users || users.length || 0;
  const activeUsers = stats?.active_users || users.filter((u) => u.is_active).length || 0;
  const serverStatus = stats?.server_status || 'OPERATIONAL';

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        icon={ShieldCheck}
        title="Admin console"
        description="Users, system health and audit trail."
        actions={
          <>
            {onBack && (
              <Button variant="outline" size="sm" onClick={onBack}>
                <ArrowLeft />
                Back
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              {loading ? <Spinner className="size-3.5" /> : <RefreshCw />}
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleClearCache} disabled={clearing} className="text-loss hover:text-loss">
              <Trash2 />
              Clear cache
            </Button>
          </>
        }
      />

      {errorMsg && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border bg-loss-soft px-3 py-2 text-[13px] text-loss">
          <span>{errorMsg}</span>
          <Button variant="link" size="xs" className="text-loss" onClick={() => setErrorMsg('')}>
            Dismiss
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="pt-5">
          <MetricGrid cols={4}>
            <Metric label="Users" hint="admin_total_users" value={totalUsers.toLocaleString()} />
            <Metric label="Active" hint="admin_active_users" value={activeUsers.toLocaleString()} />
            <Metric label="Watchlists" hint="admin_watchlists" value={(stats?.total_watchlists || 0).toLocaleString()} />
            <Metric
              label="Cache entries"
              hint="admin_cache_entries"
              value={(stats?.in_memory_cache_entries || 0).toLocaleString()}
              sub={serverStatus}
            />
          </MetricGrid>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-5">
        <TabsList variant="line">
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="metrics">System</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Card>
            <CardHeader className="flex-wrap items-center">
              <div>
                <CardTitle>
                  Accounts <span className="font-normal text-muted-foreground">{filteredUsers.length}</span>
                </CardTitle>
                <CardDescription>Enable or disable user access.</CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search users"
                  placeholder="Search name or email"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="h-8 pl-8"
                />
              </div>
            </CardHeader>
            <CardContent className="px-2">
              {loading && users.length === 0 ? (
                <SkeletonRows rows={5} className="px-3" />
              ) : filteredUsers.length === 0 ? (
                <EmptyState title="No users found" description={userSearch ? 'Try a different search.' : undefined} className="py-10" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>User</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead numeric>Watchlists</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium">{u.full_name || u.username}</span>
                            <span className="text-[11px] text-muted-foreground">@{u.username}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{u.email}</TableCell>
                        <TableCell>
                          <Badge variant={u.role === 'admin' ? 'default' : 'outline'} className="capitalize">
                            {u.role || 'user'}
                          </Badge>
                        </TableCell>
                        <TableCell numeric className="text-muted-foreground">
                          {u.watchlists_count ?? '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={u.is_active ? 'gain' : 'loss'}>{u.is_active ? 'Active' : 'Disabled'}</Badge>
                        </TableCell>
                        <TableCell className="w-10 text-right">
                          <DropdownMenu>
                            <Hint label="User actions">
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${u.username}`}>
                                  <MoreHorizontal />
                                </Button>
                              </DropdownMenuTrigger>
                            </Hint>
                            <DropdownMenuContent align="end">
                              {u.is_active ? (
                                <DropdownMenuItem variant="destructive" onSelect={() => handleToggleUserStatus(u)}>
                                  <UserX />
                                  Disable user
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onSelect={() => handleToggleUserStatus(u)}>
                                  <UserCheck />
                                  Enable user
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metrics">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Database & cache</CardTitle>
              </CardHeader>
              <CardContent className="divide-y">
                <InfoRow label="Primary database" value="Supabase (PostgreSQL)" />
                <InfoRow label="Local fallback" value="SQLite 3 (database.db)" />
                <InfoRow
                  label={<Hint id="admin_cache_entries">Cache entries</Hint>}
                  value={`${(stats?.in_memory_cache_entries || 0).toLocaleString()} items`}
                  valueClassName="font-mono font-medium tabular-nums"
                />
                <InfoRow
                  label={<Hint id="admin_server_status">Server status</Hint>}
                  value={serverStatus}
                  valueClassName="font-medium text-gain"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Cache maintenance</CardTitle>
                  <CardDescription>
                    Clearing the server cache makes the next requests fetch fresh quotes and price history.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <Button variant="outline" size="sm" onClick={handleClearCache} disabled={clearing}>
                  {clearing ? <Spinner className="size-3.5" /> : <Trash2 />}
                  Clear server cache
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Audit log</CardTitle>
                <CardDescription>Administrative actions, newest first.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="px-2">
              {auditLogs.length === 0 ? (
                <EmptyState title="No actions logged yet" className="py-10" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Time</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Admin</TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead>IP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-[12px] text-muted-foreground">
                          {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                        </TableCell>
                        <TableCell className="font-medium">{log.action}</TableCell>
                        <TableCell className="font-mono text-[11px] text-muted-foreground">{log.admin_user_id || 'System'}</TableCell>
                        <TableCell className="text-muted-foreground">{log.target_user_id || log.target_resource || '—'}</TableCell>
                        <TableCell className="font-mono text-[12px] text-muted-foreground">{log.ip_address || '127.0.0.1'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
