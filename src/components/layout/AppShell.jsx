import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FilePlus2,
  ShieldCheck,
  Building2,
  Menu,
  X,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLiveStream } from '../../context/LiveStreamContext.jsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx';
import './AppShell.css';

const NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['support', 'admin', 'super_admin'],
  },
  {
    to: '/submit',
    label: 'Submit Issue',
    icon: FilePlus2,
    roles: ['focal_person', 'trainer', 'support', 'admin'],
  },
  {
    to: '/admin',
    label: 'Admin Panel',
    icon: ShieldCheck,
    roles: ['admin', 'super_admin'],
    end: true,
  },
  {
    to: '/admin/facilities',
    label: 'Facilities',
    icon: Building2,
    roles: ['super_admin'],
  },
];

const ROUTE_TITLES = {
  '/dashboard': 'Support Dashboard',
  '/submit': 'Facility Issue Portal',
  '/admin': 'Admin Account Management',
  '/admin/facilities': 'Facilities Management',
};

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  support: 'Support Staff',
  trainer: 'Trainer',
  focal_person: 'Focal Person',
};

export function AppShell() {
  const { user, logout } = useAuth();
  const { connectionStatus } = useLiveStream();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const location = useLocation();

  const wsLabel =
    connectionStatus === 'connected'
      ? 'Live'
      : connectionStatus === 'reconnecting' || connectionStatus === 'connecting'
        ? 'Reconnecting…'
        : 'Offline';
  const pageTitle = ROUTE_TITLES[location.pathname] || 'QMER EMR Issue Tracker';

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !user || item.roles.includes(user.role)
  );

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  return (
    <div className="app-shell">
      {drawerOpen && (
        <div
          className="app-shell__backdrop"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-shell__sidebar ${drawerOpen ? 'app-shell__sidebar--open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="app-shell__brand">
          <div className="app-shell__brand-identity">
            <img
              src="/qmer-logo.png"
              alt="QMeR logo"
              className="app-shell__brand-logo"
            />
            <div className="app-shell__brand-text">
              <span className="app-shell__brand-name">QMeR EMR</span>
              <span className="app-shell__brand-sub">Issue Tracker</span>
            </div>
          </div>
          <button
            type="button"
            className="app-shell__close-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="app-shell__nav">
          {visibleNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `app-shell__nav-link ${isActive ? 'app-shell__nav-link--active' : ''}`
              }
            >
              <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="app-shell__sidebar-footer">
          <div className="app-shell__session-slot">
            <span className="app-shell__session-name">
              {user?.full_name || user?.username || 'Signed In'}
            </span>
            <span className="app-shell__session-meta">
              {user?.username ? `@${user.username}` : ''}
            </span>
          </div>

          <div className="app-shell__session-actions">
            <Link to="/change-password" className="app-shell__footer-btn">
              <KeyRound size={14} aria-hidden="true" />
              <span>Password</span>
            </Link>
            <button
              type="button"
              onClick={() => setConfirmSignOutOpen(true)}
              className="app-shell__footer-btn"
            >
              <LogOut size={14} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="app-shell__main-column">
        <header className="app-shell__topbar">
          <div className="app-shell__topbar-left">
            <button
              type="button"
              className="app-shell__menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
            >
              <Menu size={20} />
            </button>
            <h1 className="app-shell__page-title">{pageTitle}</h1>
          </div>

          <div className="app-shell__topbar-right">
            <span
              className={`app-shell__ws-pill app-shell__ws-pill--${connectionStatus}`}
              title={`Real-time connection: ${wsLabel}`}
            >
              <span className="app-shell__ws-dot" aria-hidden="true" />
              <span>{wsLabel}</span>
            </span>
            {user?.role && (
              <span className="app-shell__role-pill">
                {ROLE_LABELS[user.role] || user.role}
              </span>
            )}
          </div>
        </header>

        <main className="app-shell__content">
          <Outlet />
        </main>
      </div>

      <ConfirmDialog
        isOpen={confirmSignOutOpen}
        title="Sign out"
        confirmLabel="Sign Out"
        confirmVariant="danger"
        onCancel={() => setConfirmSignOutOpen(false)}
        onConfirm={() => {
          setConfirmSignOutOpen(false);
          setDrawerOpen(false);
          logout();
        }}
      >
        Are you sure you want to sign out of your QMeR account
        {user?.username ? (
          <>
            {' '}
            (<span className="mono">@{user.username}</span>)
          </>
        ) : (
          ''
        )}
        ?
      </ConfirmDialog>
    </div>
  );
}
