import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Archive,
  ClipboardList,
  Download,
  LayoutDashboard,
  FilePlus2,
  ShieldCheck,
  Stethoscope,
  Building2,
  Menu,
  X,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { promptInstallApp, subscribeInstallPrompt } from '../../utils/pwa.js';
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx';
import { NotificationBell } from './NotificationBell.jsx';
import './AppShell.css';

const NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['trainer', 'support', 'admin', 'super_admin'],
  },
  {
    to: '/archived',
    label: 'Archived Issues',
    icon: Archive,
    roles: ['trainer', 'support', 'admin', 'super_admin'],
  },
  {
    to: '/submit',
    label: 'Submit Issue',
    icon: FilePlus2,
    roles: ['focal_person', 'trainer', 'support', 'admin'],
  },
  {
    to: '/my-issues',
    label: 'My Submissions',
    icon: ClipboardList,
    roles: ['focal_person', 'trainer', 'support', 'admin'],
  },
  {
    to: '/ask-dr-q',
    label: 'Ask Dr. Q',
    icon: Stethoscope,
    roles: ['focal_person', 'trainer', 'support', 'admin', 'super_admin'],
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
  '/archived': 'Archived Issues',
  '/submit': 'Submit Issue',
  '/my-issues': 'My Submissions',
  '/ask-dr-q': 'Ask Dr. Q',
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [canInstallApp, setCanInstallApp] = useState(false);
  const location = useLocation();
  const pageTitle = ROUTE_TITLES[location.pathname] || 'QMER EMR Issue Tracker';

  useEffect(() => subscribeInstallPrompt(setCanInstallApp), []);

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
              src="/qmer-system-support-logo.png"
              alt="QMeR System Support logo"
              className="app-shell__brand-logo"
            />
            <div className="app-shell__brand-text">
              <span className="app-shell__brand-name">QMeR</span>
              <span className="app-shell__brand-sub">System Support</span>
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
          <div className="app-shell__session-actions">
            {canInstallApp && (
              <button
                type="button"
                className="app-shell__footer-btn"
                onClick={() => promptInstallApp()}
              >
                <Download size={14} aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}
            <Link to="/change-password" className="app-shell__footer-btn">
              <KeyRound size={14} aria-hidden="true" />
              <span>Change Password</span>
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
            <NotificationBell />
            <div className="app-shell__user-summary">
              <span className="app-shell__user-name">
                {user?.full_name || user?.username || 'Signed In'}
              </span>
              {user?.role && (
                <span className="app-shell__user-role">
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              )}
            </div>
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
