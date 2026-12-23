import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import AuthPage from '../components/AuthPage.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submit(e) {
    e.preventDefault();
    setErr(''); setLoading(true);
    try {
      await login(email, password);
    } catch (e) {
      setErr(e.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPage title="Welcome back" subtitle="Sign in to see your shifts.">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="text-cream/70 text-sm font-medium block mb-1">Email</label>
              <input
                className="input" type="email" autoComplete="email"
                value={email} onChange={(e)=>setEmail(e.target.value)} required
              />
            </div>
            <div>
              <label className="text-cream/70 text-sm font-medium block mb-1">Password</label>
              <input
                className="input" type="password" autoComplete="current-password"
                value={password} onChange={(e)=>setPassword(e.target.value)} required
              />
            </div>
            <div className="text-right">
              <Link to="/forgot-password" className="text-accent-light text-sm font-semibold hover:underline">Forgot password?</Link>
            </div>
            {err && <div className="text-red-300 text-sm">{err}</div>}
            <button className="btn-primary w-full" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        <div className="mt-6 text-cream/80 text-[15px]">
          Don't have an account?{' '}
          <Link to="/register" className="text-accent-light font-semibold hover:underline">
            Create one
          </Link>
        </div>
    </AuthPage>
  );
}
