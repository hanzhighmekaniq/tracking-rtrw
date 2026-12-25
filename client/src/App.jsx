import { useEffect, useState } from 'react';
import { api } from './api.js';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';

const CACHED_USER_KEY = 'rtrw_cached_user';

function readCachedUser() {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user) {
  try {
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function App() {
  const [user, setUser] = useState(() => readCachedUser());
  const [checking, setChecking] = useState(() => !readCachedUser());

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (!active) return;
        writeCachedUser(res.user);
        setUser(res.user);
      })
      .catch((err) => {
        if (!active) return;
        // Only drop back to login when session is explicitly unauthorized (401)
        if (err.status === 401) {
          writeCachedUser(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleLoginSuccess(loggedInUser) {
    writeCachedUser(loggedInUser);
    setUser(loggedInUser);
  }

  function handleLoggedOut() {
    writeCachedUser(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
        <div className="h-10 w-44 animate-pulse rounded-lg bg-slate-200" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return <DashboardPage user={user} onLoggedOut={handleLoggedOut} />;
}

export default App;
