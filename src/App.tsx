import { lazy, Suspense } from 'react';
import { GamePage } from './pages/GamePage';

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

export function App() {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/admin') {
    return (
      <Suspense fallback={<p style={{ padding: 20 }}>Loading admin…</p>}>
        <AdminPage />
      </Suspense>
    );
  }
  return <GamePage />;
}
