import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  LogOut,
  KeyRound,
  LogIn,
  ChevronDown,
  Star,
  Briefcase,
  TrendingUp,
  Sliders,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function UserProfileMenu({ onOpenUserModal, onNavigateAccount, onNavigateView }) {
  const { user, isAuthenticated, logout, openAuthModal, openChangePassword } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  const isAdmin = user?.role === 'admin' || user?.email === 'admin517@gmail.com';

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectSection = (sectionTab) => {
    setIsOpen(false);
    if (onNavigateAccount) {
      onNavigateAccount(sectionTab);
    } else if (onOpenUserModal) {
      onOpenUserModal(sectionTab);
    }
  };

  if (!isAuthenticated || !user) {
    return (
      <button
        onClick={() => openAuthModal('login')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          backgroundColor: '#242424',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '999px',
          color: '#ffffff',
          fontSize: '0.82rem',
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.15s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = '#2a2a2a';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = '#242424';
        }}
      >
        <LogIn size={14} color="#ffffff" />
        <span>Sign In</span>
      </button>
    );
  }

  const initial = (user.username || user.email || 'U')[0].toUpperCase();

  return (
    <div ref={menuRef} style={{ position: 'relative' }}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '4px 10px 4px 5px',
          backgroundColor: '#1c1c1c',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '999px',
          color: '#ffffff',
          cursor: 'pointer',
          transition: 'all 0.15s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = '#242424';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = '#1c1c1c';
        }}
      >
        {/* Monochromatic Institutional Avatar Badge (Zero Blue) */}
        <div style={{
          width: '26px',
          height: '26px',
          borderRadius: '50%',
          backgroundColor: '#2e2e2e',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          fontSize: '0.75rem',
          fontWeight: 700
        }}>
          {initial}
        </div>
        <span style={{
          fontSize: '0.82rem',
          fontWeight: 600,
          maxWidth: '110px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          color: '#ffffff'
        }}>
          {user.username || user.email}
        </span>
        <ChevronDown size={14} style={{ color: '#94a3b8', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
      </button>

      {/* Pure Institutional Dark Dropdown Menu (Zero Blue) */}
      {isOpen && (
        <div style={{
          position: 'absolute',
          right: 0,
          top: 'calc(100% + 8px)',
          width: '230px',
          backgroundColor: '#181818',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '12px',
          padding: '6px',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.75)',
          zIndex: 9999
        }}>
          {/* User Info (NO 'AUTHENTICATED' badge as requested) */}
          <div style={{
            padding: '10px 10px 8px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            marginBottom: '4px'
          }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#ffffff' }}>
              {user.full_name || user.username}
            </div>
            <div style={{
              fontSize: '0.74rem',
              color: '#94a3b8',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              marginTop: '2px'
            }}>
              {user.email}
            </div>
          </div>

          {/* Quick-Access Platform Features */}
          <button
            onClick={() => handleSelectSection('watchlists')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#e2e8f0',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.12s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#242424'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <Star size={14} color="#94a3b8" />
            <span>My Watchlists</span>
          </button>

          <button
            onClick={() => handleSelectSection('portfolios')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#e2e8f0',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.12s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#242424'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <Briefcase size={14} color="#94a3b8" />
            <span>My Portfolios</span>
          </button>

          <button
            onClick={() => handleSelectSection('monthly-pnl')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#e2e8f0',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.12s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#242424'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <TrendingUp size={14} color="#94a3b8" />
            <span>Monthly Gains & Losses</span>
          </button>

          {/* Strategy Presets */}
          <button
            onClick={() => {
              setIsOpen(false);
              if (onNavigateView) onNavigateView('strategies');
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#e2e8f0',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.12s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#242424'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <Sliders size={14} color="#94a3b8" />
            <span>Strategy Presets</span>
          </button>

          <div style={{ height: '1px', backgroundColor: 'rgba(255, 255, 255, 0.08)', margin: '4px 0' }} />

          {/* Change Password - Dedicated Screen */}
          <button
            onClick={() => {
              setIsOpen(false);
              if (onNavigateView) onNavigateView('change-password');
              else openChangePassword();
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#e2e8f0',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.12s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#242424'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <KeyRound size={14} color="#94a3b8" />
            <span>Change Password</span>
          </button>

          {/* Admin Console (Admin Only) */}
          {isAdmin && (
            <button
              onClick={() => {
                setIsOpen(false);
                if (onNavigateView) onNavigateView('admin');
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 10px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
                marginTop: '4px',
                transition: 'background-color 0.12s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#2c2c2e'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)'; }}
            >
              <ShieldCheck size={14} color="#ffffff" />
              <span>Admin Console</span>
            </button>
          )}

          {/* Sign Out */}
          <button
            onClick={() => {
              setIsOpen(false);
              logout();
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#ef4444',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.12s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.12)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <LogOut size={14} color="#ef4444" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );
}
