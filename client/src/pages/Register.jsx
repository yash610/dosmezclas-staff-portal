import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import AuthPage from '../components/AuthPage.jsx';

export default function Register() {
  const { user, register } = useAuth();
  const [role, setRole] = useState('employee');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      await register({ full_name: fullName, email, password, role, admin_code: adminCode });
    } catch (e) {
      setErr(e.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPage title="Create your account" subtitle="Join the Dos Mezclas staff portal">
          {/* Role toggle */}
          <div className="flex rounded-2xl bg-charcoal-600 p-1 mb-5">
            <button
              type="button"
              onClick={() => setRole('employee')}
              className={`flex-1 py-2 rounded-xl text-sm font-semibold transition ${
                role === 'employee'
                  ? 'bg-accent-orange text-white'
                  : 'text-cream/60 hover:text-cream'
              }`}
            >
              Staff member
            </button>
            <button
              type="button"
              onClick={() => setRole('admin')}
              className={`flex-1 py-2 rounded-xl text-sm font-semibold transition ${
                role === 'admin'
                  ? 'bg-accent-orange text-white'
                  : 'text-cream/60 hover:text-cream'
              }`}
            >
              Manager
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="text-cream/70 text-sm font-medium block mb-1">Full name</label>
              <input
                className="input" type="text" autoComplete="name" placeholder="Maria Lopez"
                value={fullName} onChange={(e) => setFullName(e.target.value)} required
              />
            </div>
            <div>
              <label className="text-cream/70 text-sm font-medium block mb-1">Email</label>
              <input
                className="input" type="email" autoComplete="email" placeholder="you@dosmezclas.com"
                value={email} onChange={(e) => setEmail(e.target.value)} required
              />
            </div>
            <div>
              <label className="text-cream/70 text-sm font-medium block mb-1">Password</label>
              <input
                className="input" type="password" autoComplete="new-password" placeholder="Min 8 characters"
                value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8}
              />
            </div>
            {role === 'admin' && (
              <div>
                <label className="text-cream/70 text-sm font-medium block mb-1">Manager access code</label>
                <input
                  className="input" type="password" placeholder="Provided by the restaurant owner"
                  value={adminCode} onChange={(e) => setAdminCode(e.target.value)} required
                />
                <p className="text-cream/60 text-xs mt-1">
                  Ask the restaurant owner for this code.
                </p>
              </div>
            )}

            {err && <div className="text-red-300 text-sm">{err}</div>}

            <button className="btn-primary w-full" disabled={loading}>
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        <div className="mt-6 text-cream/80 text-[15px]">
          Already have an account?{' '}
          <Link to="/login" className="text-accent-light font-semibold hover:underline">
            Sign in
          </Link>
        </div>
    </AuthPage>
  );
}
