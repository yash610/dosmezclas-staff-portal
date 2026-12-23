import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import AuthPage from '../components/AuthPage.jsx';

export default function ResetPassword() {
  const { logout } = useAuth();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  // Take the token out of the address bar and browser history.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (password !== confirmPassword) { setErr('The passwords do not match.'); return; }
    setLoading(true);
    try {
      await api.post('/api/auth/reset-password', { token, password });
      logout();
      setDone(true);
    } catch (e) {
      setErr(e.message || 'Could not change the password');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <AuthPage title="Password changed" subtitle="You can sign in with your new password now">
        <Link to="/login" className="btn-primary w-full">Sign in</Link>
      </AuthPage>
    );
  }

  if (!token) {
    return (
      <AuthPage title="Link not valid" subtitle="Open the link from your email again, or request a new one">
        <Link to="/forgot-password" className="btn-primary w-full">Request a new link</Link>
      </AuthPage>
    );
  }

  return (
    <AuthPage title="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="password" className="text-cream/70 text-sm font-medium block mb-1">New password</label>
          <input
            id="password" className="input" type="password" autoComplete="new-password" placeholder="Min 8 characters"
            value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8}
          />
        </div>
        <div>
          <label htmlFor="confirm" className="text-cream/70 text-sm font-medium block mb-1">Confirm new password</label>
          <input
            id="confirm" className="input" type="password" autoComplete="new-password"
            value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required
          />
        </div>
        {err && <div className="text-red-300 text-sm">{err}</div>}
        <button className="btn-primary w-full" disabled={loading}>{loading ? 'Saving…' : 'Change password'}</button>
      </form>
      <div className="text-center mt-4">
        <Link to="/forgot-password" className="text-cream/70 text-sm font-semibold hover:underline">Request a new link</Link>
      </div>
    </AuthPage>
  );
}
