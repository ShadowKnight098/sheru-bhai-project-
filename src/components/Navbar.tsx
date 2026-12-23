import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, QrCode, ShieldCheck, Stamp } from 'lucide-react';
import type { User } from '../lib/types';

interface NavbarProps {
  user: User | null;
  onLogout: () => Promise<void>;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const location = useLocation();
  const isAdmin = user?.role === 'admin';

  return (
    <header className="site-header is-wide">
      <div className="header-inner">
        <Link to={user ? (isAdmin ? '/admin' : '/my') : '/'} className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            <Stamp size={19} strokeWidth={2.3} />
          </span>
          <span>Punchly</span>
        </Link>

        <nav className="site-nav" aria-label="Primary">
          <ul className="site-menu" style={{ position: 'static', display: 'flex', border: 0, background: 'transparent', boxShadow: 'none', padding: 0, width: 'auto' }}>
            {user && !isAdmin && (
              <li>
                <Link to="/my" aria-current={location.pathname === '/my' ? 'page' : undefined}>
                  <QrCode size={16} aria-hidden="true" />
                  <span>My Cards</span>
                </Link>
              </li>
            )}
            {user && isAdmin && (
              <li>
                <Link to="/admin" aria-current={location.pathname === '/admin' ? 'page' : undefined}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Admin</span>
                </Link>
              </li>
            )}
          </ul>
        </nav>

        <div className="header-actions">
          {user ? (
            <>
              {user.unique_code && (
                <span className="badge badge-reward mono nav-roll-pill" title="Your unique 5-digit ID">
                  #{user.unique_code}
                </span>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onLogout()}>
                <LogOut size={15} aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
