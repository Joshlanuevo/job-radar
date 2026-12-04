import { useEffect, useState } from 'react';
import { getMe, type User } from './api';
import { JobsPage } from './pages/JobsPage';
import { LoginPage } from './pages/LoginPage';

export default function App() {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => setUser(null)); // 401 = no valid session
  }, []);

  if (user === undefined) {
    return <div className="grid min-h-screen place-items-center text-slate-500">Loading…</div>;
  }
  if (!user) return <LoginPage onLogin={setUser} />;
  return <JobsPage user={user} onLogout={() => setUser(null)} />;
}