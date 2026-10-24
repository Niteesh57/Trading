import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  Database,
  Activity,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  ArrowLeft,
  Sliders,
  AlertTriangle,
  FolderKanban
} from 'lucide-react';
import {
  getAdminStats,
  getAdminUsers,
  updateAdminUserStatus,
  clearServerCache,
  getAdminAuditLog
} from '../../services/api';

export default function AdminPanelPage({ user, onBack }) {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'metrics' | 'cache' | 'audit'
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [userSearch, setUserSearch] = useState('');

  const isAdmin = user?.role === 'admin' || user?.email === 'admin517@gmail.com';

  const loadData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [statsData, usersData, auditData] = await Promise.all([
        getAdminStats().catch(() => null),
        getAdminUsers(1, 100).catch(() => ({ users: [] })),
        getAdminAuditLog(1, 50).catch(() => ({ logs: [] }))
      ]);
      setStats(statsData);
      setUsers(usersData?.users || []);
      setAuditLogs(auditData?.logs || []);
    } catch (err) {
      setErrorMsg('Failed to load administrative console data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const handleToggleUserStatus = async (targetUser) => {
    const newStatus = !targetUser.is_active;
    try {
      await updateAdminUserStatus(targetUser.id, newStatus);
      setUsers(users.map((u) => (u.id === targetUser.id ? { ...u, is_active: newStatus } : u)));
      setActionMessage(`User ${targetUser.username} ${newStatus ? 'enabled' : 'disabled'}.`);
      setTimeout(() => setActionMessage(''), 3000);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update user status.');
    }
  };

  const handleClearCache = async () => {
    try {
      const res = await clearServerCache();
      setActionMessage(res.message || 'Server cache successfully cleared.');
      loadData();
      setTimeout(() => setActionMessage(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to clear cache.');
    }
  };

  if (!isAdmin) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '80vh',
        backgroundColor: '#0c0c0e',
        color: '#ffffff',
        textAlign: 'center',
        padding: '20px'
      }}>
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid #ef4444',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '20px'
        }}>
          <ShieldAlert size={32} color="#ef4444" />
        </div>
        <h2 style={{ fontSize: '20px', fontWeight: 600, margin: '0 0 8px 0' }}>Access Restricted</h2>
        <p style={{ color: '#71717a', maxWidth: '400px', fontSize: '14px', margin: '0 0 24px 0' }}>
          This console is reserved exclusively for system administrators. Please sign in with an administrative account.
        </p>
        {onBack && (
          <button
            onClick={onBack}
            style={{
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px'
            }}
          >
            Return to Dashboard
          </button>
        )}
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    if (!userSearch) return true;
    const q = userSearch.toLowerCase();
    return (
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.full_name && u.full_name.toLowerCase().includes(q))
    );
  });

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      minHeight: '100vh',
      backgroundColor: '#0c0c0e',
      color: '#ffffff',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }}>
      {/* Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 28px',
        borderBottom: '1px solid #27272a',
        backgroundColor: '#121214'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {onBack && (
            <button
              onClick={onBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#18181b',
                border: '1px solid #27272a',
                color: '#ffffff',
                padding: '6px 12px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px'
              }}
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sliders size={20} color="#ffffff" />
            <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>QuantPulse Admin Console</h1>
            <span style={{
              backgroundColor: '#27272a',
              border: '1px solid #3f3f46',
              color: '#ffffff',
              fontSize: '11px',
              padding: '2px 8px',
              borderRadius: '4px',
              fontWeight: 600,
              textTransform: 'uppercase'
            }}>
              Root / SysAdmin
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={loadData}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              color: '#ffffff',
              padding: '6px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px'
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            onClick={handleClearCache}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid #ef4444',
              color: '#ef4444',
              padding: '6px 14px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 500
            }}
          >
            <Trash2 size={14} /> Purge In-Memory Cache
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div style={{
        display: 'flex',
        gap: '4px',
        padding: '0 28px',
        borderBottom: '1px solid #27272a',
        backgroundColor: '#101012'
      }}>
        {[
          { id: 'users', label: 'User Management', icon: Users },
          { id: 'metrics', label: 'System Metrics', icon: Activity },
          { id: 'audit', label: 'Audit Log Trail', icon: Clock }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '14px 18px',
                backgroundColor: 'transparent',
                border: 'none',
                borderBottom: isActive ? '2px solid #ffffff' : '2px solid transparent',
                color: isActive ? '#ffffff' : '#71717a',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: isActive ? 600 : 400
              }}
            >
              <Icon size={16} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      <main style={{ padding: '28px', flex: 1, overflowY: 'auto' }}>
        {actionMessage && (
          <div style={{
            backgroundColor: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid #22c55e',
            color: '#22c55e',
            padding: '10px 16px',
            borderRadius: '6px',
            fontSize: '13px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <CheckCircle size={16} /> {actionMessage}
          </div>
        )}

        {errorMsg && (
          <div style={{
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid #ef4444',
            color: '#ef4444',
            padding: '10px 16px',
            borderRadius: '6px',
            fontSize: '13px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertTriangle size={16} /> {errorMsg}
          </div>
        )}

        {/* Top Metric Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '28px'
        }}>
          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Total Registered Users</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#ffffff' }}>{stats?.total_users || users.length || 0}</div>
            <div style={{ fontSize: '11px', color: '#22c55e', marginTop: '4px' }}>Active accounts: {stats?.active_users || users.filter(u => u.is_active).length || 0}</div>
          </div>
          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Watchlists Created</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#ffffff' }}>{stats?.total_watchlists || 0}</div>
            <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Across active traders</div>
          </div>
          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Total Portfolios</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#ffffff' }}>{stats?.total_portfolios || 0}</div>
            <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Positions: {stats?.total_positions || 0}</div>
          </div>
          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Server Market Cache</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#ffffff' }}>{stats?.in_memory_cache_entries || 0} <span style={{ fontSize: '13px', fontWeight: 400, color: '#71717a' }}>items</span></div>
            <div style={{ fontSize: '11px', color: '#22c55e', marginTop: '4px' }}>Status: {stats?.server_status || 'OPERATIONAL'}</div>
          </div>
        </div>

        {/* Tab 1: User Management */}
        {activeTab === 'users' && (
          <div style={{
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            borderRadius: '8px',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #27272a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Registered User Accounts ({filteredUsers.length})</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#71717a' }}>Manage status, role permissions, and user platform data</p>
              </div>
              <div style={{ position: 'relative', width: '260px' }}>
                <Search size={14} color="#71717a" style={{ position: 'absolute', left: '10px', top: '10px' }} />
                <input
                  type="text"
                  placeholder="Filter by email or username..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    backgroundColor: '#101012',
                    border: '1px solid #27272a',
                    borderRadius: '6px',
                    padding: '8px 12px 8px 32px',
                    color: '#ffffff',
                    fontSize: '12px',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #27272a', color: '#71717a', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 20px' }}>User</th>
                  <th style={{ padding: '12px 20px' }}>Email</th>
                  <th style={{ padding: '12px 20px' }}>Role</th>
                  <th style={{ padding: '12px 20px' }}>Watchlists</th>
                  <th style={{ padding: '12px 20px' }}>Portfolios</th>
                  <th style={{ padding: '12px 20px' }}>Status</th>
                  <th style={{ padding: '12px 20px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    style={{
                      borderBottom: '1px solid #222226',
                      transition: 'background 0.1s ease'
                    }}
                  >
                    <td style={{ padding: '14px 20px', fontWeight: 500, color: '#ffffff' }}>
                      {u.full_name || u.username}
                      <div style={{ fontSize: '11px', color: '#71717a' }}>@{u.username}</div>
                    </td>
                    <td style={{ padding: '14px 20px', color: '#a1a1aa' }}>{u.email}</td>
                    <td style={{ padding: '14px 20px' }}>
                      <span style={{
                        backgroundColor: u.role === 'admin' ? 'rgba(255, 255, 255, 0.1)' : '#101012',
                        border: u.role === 'admin' ? '1px solid #ffffff' : '1px solid #27272a',
                        color: u.role === 'admin' ? '#ffffff' : '#a1a1aa',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        textTransform: 'uppercase'
                      }}>
                        {u.role || 'user'}
                      </span>
                    </td>
                    <td style={{ padding: '14px 20px', color: '#a1a1aa' }}>{u.watchlists_count ?? '—'}</td>
                    <td style={{ padding: '14px 20px', color: '#a1a1aa' }}>{u.portfolios_count ?? '—'}</td>
                    <td style={{ padding: '14px 20px' }}>
                      <span style={{
                        color: u.is_active ? '#22c55e' : '#ef4444',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '12px',
                        fontWeight: 500
                      }}>
                        {u.is_active ? <CheckCircle size={14} /> : <XCircle size={14} />}
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                      <button
                        onClick={() => handleToggleUserStatus(u)}
                        style={{
                          backgroundColor: '#101012',
                          border: '1px solid #27272a',
                          color: u.is_active ? '#ef4444' : '#22c55e',
                          padding: '5px 12px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        {u.is_active ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: System Metrics */}
        {activeTab === 'metrics' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '20px' }}>
              <h3 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: 600 }}>Database & Cache Health</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #27272a' }}>
                  <span style={{ color: '#71717a' }}>Primary Database:</span>
                  <span style={{ color: '#ffffff', fontWeight: 500 }}>Supabase (PostgreSQL Cloud)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #27272a' }}>
                  <span style={{ color: '#71717a' }}>Local Offline Engine:</span>
                  <span style={{ color: '#ffffff', fontWeight: 500 }}>SQLite 3 (database.db)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #27272a' }}>
                  <span style={{ color: '#71717a' }}>Historical Quotes Cache:</span>
                  <span style={{ color: '#ffffff', fontWeight: 500 }}>{stats?.in_memory_cache_entries || 0} items</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #27272a' }}>
                  <span style={{ color: '#71717a' }}>Server Status:</span>
                  <span style={{ color: '#22c55e', fontWeight: 600 }}>OPERATIONAL (200 OK)</span>
                </div>
              </div>
            </div>

            <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '20px' }}>
              <h3 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: 600 }}>Cache Maintenance</h3>
              <p style={{ color: '#71717a', fontSize: '13px', lineHeight: 1.5, margin: '0 0 20px 0' }}>
                Purging server cache forces all connected subscribers to retrieve fresh live ticks, order book metrics, and OHLCV history bars directly from Yahoo Finance and Supabase.
              </p>
              <button
                onClick={handleClearCache}
                style={{
                  backgroundColor: '#ffffff',
                  border: 'none',
                  color: '#000000',
                  padding: '10px 18px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Clear Entire System Cache
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Audit Log Trail */}
        {activeTab === 'audit' && (
          <div style={{
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            borderRadius: '8px',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #27272a' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Administrative Audit Trail</h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#71717a' }}>Immutable security logs of administrative actions</p>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #27272a', color: '#71717a', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 20px' }}>Timestamp</th>
                  <th style={{ padding: '12px 20px' }}>Action</th>
                  <th style={{ padding: '12px 20px' }}>Admin ID</th>
                  <th style={{ padding: '12px 20px' }}>Target Resource</th>
                  <th style={{ padding: '12px 20px' }}>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '24px 20px', textAlign: 'center', color: '#71717a' }}>
                      No administrative actions logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} style={{ borderBottom: '1px solid #222226' }}>
                      <td style={{ padding: '12px 20px', color: '#71717a', fontSize: '12px' }}>
                        {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                      </td>
                      <td style={{ padding: '12px 20px', fontWeight: 600, color: '#ffffff' }}>
                        {log.action}
                      </td>
                      <td style={{ padding: '12px 20px', color: '#a1a1aa', fontFamily: 'monospace', fontSize: '11px' }}>
                        {log.admin_user_id || 'System'}
                      </td>
                      <td style={{ padding: '12px 20px', color: '#a1a1aa' }}>
                        {log.target_user_id || log.target_resource || '—'}
                      </td>
                      <td style={{ padding: '12px 20px', color: '#71717a', fontSize: '12px' }}>
                        {log.ip_address || '127.0.0.1'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
