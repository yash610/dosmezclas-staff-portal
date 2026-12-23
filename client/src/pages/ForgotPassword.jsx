import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import AuthPage from '../components/AuthPage.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr(''); setLoading(true);
    try {
      await api.post('/api/auth/forgot-password', { email });
      setSent(true);
    } catch (e) {
      setErr(e.message || 'Could not send the email');
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <AuthPage title="Check your email">
        <p className="text-cream/80 text-sm text-center">
          If <strong className="break-words">{email}</strong> has an account, we sent it a link to choose a new password. The link works for 1 hour.
        </p>
        <p className="text-cream/60 text-sm text-center mt-3">Nothing after a few minutes? Check your spam folder.</p>
        <Link to="/login" className="btn-primary w-full mt-6">Back to sign in</Link>
      </AuthPage>
    );
  }

  return (
    <AuthPage title="Forgot your password?" subtitle="Enter your email and we'll send you a reset link">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="text-cream/70 text-sm font-medium block mb-1">Email</label>
          <input
            id="email" className="input" type="email" autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} required
          />
        </div>
        {err && <div className="text-red-300 text-sm">{err}</div>}
        <button className="btn-primary w-full" disabled={loading}>{loading ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <div className="text-center mt-4">
        <Link to="/login" className="text-cream/70 text-sm font-semibold hover:underline">Back to sign in</Link>
      </div>
    </AuthPage>
  );
}
