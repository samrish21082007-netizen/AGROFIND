import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { App as AntdApp, Spin } from 'antd';
import { loginUser, registerUser } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const { loginSession, continueAsGuest } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState('');

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorText('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorText('');

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (mode === 'register' && !cleanName) {
      setErrorText('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorText('Please enter a valid email address.');
      return;
    }
    if (password.length < (mode === 'register' ? 6 : 1)) {
      setErrorText(
        mode === 'register'
          ? 'Password must be at least 6 characters.'
          : 'Please enter your password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data =
        mode === 'register'
          ? await registerUser({ fullName: cleanName, email: cleanEmail, password })
          : await loginUser({ email: cleanEmail, password });

      loginSession({ user: data.user, token: data.token });
      message.success(
        mode === 'register'
          ? `Welcome to AgroFind, ${data.user.full_name}!`
          : `Welcome back, ${data.user.full_name}!`
      );
      navigate('/');
    } catch (err) {
      setErrorText(err.message || 'Authentication failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = () => {
    continueAsGuest();
    message.info('Signed in as Demo Guest — full access enabled.');
    navigate('/');
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md sm:px-page-margin py-gutter-xl flex items-center justify-center">
      <div className="w-full max-w-md rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg shadow-xl">
        {/* Header */}
        <div className="flex flex-col items-center text-center gap-gutter-xs">
          <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center mb-1">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              eco
            </span>
          </div>
          <h1 className="font-headline text-headline-md text-on-surface">
            {mode === 'login' ? 'Sign in to AgroFind' : 'Create your account'}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {mode === 'login'
              ? 'Access biodiversity scans, cluster telemetry, and field reports.'
              : 'Join the Nilgiri Biosphere discovery and verification network.'}
          </p>
        </div>

        {/* Clean Toggle: Sign In / Create Account */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-container-low border border-outline-variant"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`py-2 rounded-full font-label text-label-sm transition-colors duration-state-change ${
              mode === 'login'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`py-2 rounded-full font-label text-label-sm transition-colors duration-state-change ${
              mode === 'register'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {mode === 'register' && (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">Full Name</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Aarav Nair"
                autoComplete="name"
                className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">Email Address</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="researcher@nilgiris.org"
              autoComplete="email"
              className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          {errorText && (
            <div
              role="alert"
              className="rounded-md bg-danger-container border border-danger/40 px-3 py-2 flex items-center gap-2 text-on-danger-container font-body text-label-sm"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                error
              </span>
              <span>{errorText}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-forest-deep hover:text-on-surface transition-colors duration-state-change disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Spin size="small" />
                <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {mode === 'login' ? 'login' : 'person_add'}
                </span>
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-outline-variant" />
          <span className="font-mono text-mono-sm text-on-surface-variant">or</span>
          <div className="flex-1 h-px bg-outline-variant" />
        </div>

        {/* One-click Guest / Demo button */}
        <button
          type="button"
          onClick={handleGuest}
          className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-md bg-surface-container-high border border-outline-variant hover:border-primary text-on-surface font-label text-label-lg transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
            explore
          </span>
          <span>Continue as Guest / Demo User</span>
        </button>

        <p className="text-center font-body text-label-sm text-on-surface-variant">
          Evaluating for OotyHack 2026?{' '}
          <Link to="/" className="text-primary hover:underline font-medium">
            Explore directly
          </Link>
        </p>
      </div>
    </main>
  );
}
