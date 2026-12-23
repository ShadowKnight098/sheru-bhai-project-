import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ToastProvider, useToast } from './components/ToastRegion';
import { LoginPage } from './pages/LoginPage';
import { UserDashboardPage } from './pages/UserDashboardPage';
import { ClaimPage } from './pages/ClaimPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { api } from './lib/api';
import { installUserInvalidAriaSync } from './lib/a11y';
import type { User } from './lib/types';

function AppShell() {
  const { pushToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api<{ user: User | null }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
    return installUserInvalidAriaSync();
  }, [refreshMe]);

  const handleAuth = (u: User) => {
    setUser(u);
    if (!u.needs_roll_number) {
      pushToast('success', `Welcome, ${u.name.split(' ')[0]}!`);
    }
  };

  const handleLogout = async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    pushToast('info', 'Signed out');
  };

  if (booting) {
    return (
      <div className="app-shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <span className="spinner spinner-dark" style={{ width: 28, height: 28 }} />
        <span className="text-sm text-muted">Loading Punchly…</span>
      </div>
    );
  }

  const homeTarget = !user
    ? '/login'
    : user.role === 'admin'
      ? '/admin'
      : user.needs_roll_number
        ? '/login'
        : '/my';

  return (
    <div className="app-shell">
      <Navbar user={user} onLogout={handleLogout} />

      <main className="main-content" style={{ paddingBottom: '3rem' }}>
        <Routes>
          <Route path="/" element={<Navigate to={homeTarget} replace />} />
          <Route path="/login" element={<LoginPage user={user} onAuth={handleAuth} />} />
          <Route path="/claim/:code" element={<ClaimPage user={user} />} />
          <Route
            path="/my"
            element={
              user && user.role === 'user' ? (
                <UserDashboardPage user={user} />
              ) : (
                <Navigate to={user?.role === 'admin' ? '/admin' : '/login'} replace />
              )
            }
          />
          <Route
            path="/admin"
            element={
              user && user.role === 'admin' ? (
                <AdminDashboardPage />
              ) : (
                <Navigate to={user ? '/my' : '/login?mode=admin'} replace />
              )
            }
          />
          <Route path="*" element={<Navigate to={homeTarget} replace />} />
        </Routes>
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
