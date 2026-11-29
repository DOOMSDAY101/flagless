'use client';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import Logo from './Logo';

export default function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const isSignup = mode === 'signup';
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Already signed in? Go straight to the dashboard.
  useEffect(() => {
    api('/auth/me')
      .then(() => router.replace('/dashboard'))
      .catch(() => {});
  }, [router]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api(isSignup ? '/auth/signup' : '/auth/login', { method: 'POST', body: { email, password } });
      router.push('/dashboard');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth-side">
        <Logo light />
        <div>
          <h1 className="auth-headline">Change your site without changing your code.</h1>
          <p className="auth-copy">
            Paste one line into Webflow or Framer. Then click anything on your page to change it, hide it, or test it
            against a new version.
          </p>
        </div>
        <div className="auth-switch" aria-hidden="true">
          <span />
        </div>
      </aside>

      <main className="auth-main">
        <form className="auth-form" onSubmit={submit}>
          <h2>{isSignup ? 'Create your account' : 'Welcome back'}</h2>
          <p className="muted">{isSignup ? 'It takes a minute. No card needed.' : 'Sign in to your dashboard.'}</p>

          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              required
              minLength={isSignup ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
            />
          </div>

          {error && <div className="alert alert-bad" role="alert">{error}</div>}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'One moment' : isSignup ? 'Create account' : 'Sign in'}
          </button>

          <p className="auth-alt">
            {isSignup ? 'Already have an account?' : 'New here?'}{' '}
            <Link href={isSignup ? '/login' : '/signup'}>{isSignup ? 'Sign in' : 'Create an account'}</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
