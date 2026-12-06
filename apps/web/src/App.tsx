import { Toaster } from 'sonner';
import { useAuthStore } from './stores/authStore';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';

export function App() {
  const user = useAuthStore((s) => s.user);

  return (
    <>
      <Toaster position="top-center" richColors closeButton />
      {user ? <HomePage /> : <LoginPage />}
    </>
  );
}
