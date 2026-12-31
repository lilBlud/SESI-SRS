import React, { useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { loginDirect, signupDirect } from '../../utils/supabaseClient';
import { API_BASE, IS_LOCAL_SSMS, getGateToken } from '../../services/apiConfig';
import { DEMO_USER } from '../../utils/rbac';
import { EASE_OUT_EXPO, ERROR_SHAKE } from '../../utils/motionConfig';
import { SlidingPill } from '../../components/ui';
import { useTheme } from '../../context';

const DIVISIONS = [
  'Chief Executive Officer (CEO) Office',
  'Single Buyer',
  'Grid System Operator',
  'Major Project',
  'Operating',
  'Generation',
  'Transmission',
  'Distribution',
  'Retail',
  'Strategy & Sustainability',
  'Corporate Services',
  'Corporate Communication',
  'Finance',
  'Human Resources',
  'Information & Digital',
  'Procurement'
];

export default function LoginPage({ onLogin }) {
  const { isDark, toggleTheme } = useTheme();
  const isCloudNormalAuth = !IS_LOCAL_SSMS;
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [preferredName, setPreferredName] = useState('');
  const [division, setDivision] = useState('');
  const [staffId, setStaffId] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleDemoLogin = async () => {
    if (!IS_LOCAL_SSMS) {
      if (onLogin) onLogin({ ...DEMO_USER });
      return;
    }

    const gateToken = getGateToken();
    if (!gateToken) {
      setErrorMsg('Session expired. Please sign in with your Sabah Electricity Staff Portal credentials.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/demo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${gateToken}` },
      });
      if (!res.ok) {
        setErrorMsg('Demo access is currently unavailable. Please sign in with your Sabah Electricity Staff Portal credentials.');
        return;
      }
      const data = await res.json();
      if (data?.token && onLogin) {
        onLogin({ ...DEMO_USER, token: data.token });
      } else {
        setErrorMsg('Unable to start demo session.');
      }
    } catch {
      setErrorMsg('Unable to reach server to start demo session.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');

    const cleanId = identifier.trim();
    if (isCloudNormalAuth && isSignUp) {
      if (!fullName.trim()) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (!cleanId || !cleanId.includes('@')) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
      if (password.length < 4) {
        setErrorMsg('Password must be at least 4 characters.');
        return;
      }
    } else if (!cleanId || !password) {
      setErrorMsg('Please enter your Staff ID / Email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const loggedUser =
        isCloudNormalAuth && isSignUp
          ? await signupDirect({
              fullName: fullName.trim(),
              preferredName: preferredName.trim(),
              email: cleanId,
              password,
              division,
              staffId: staffId.trim(),
            })
          : await loginDirect(cleanId, password);

      if (loggedUser && onLogin) {
        onLogin(loggedUser);
      }
    } catch (error) {
      setErrorMsg(error?.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleThemeSwitch = (targetDark) => {
    if (targetDark !== isDark) {
      toggleTheme({ skipViewTransition: true });
    }
  };

  const inputClass =
    'login-theme-surface block w-full pl-10 pr-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 text-[13px]';

  return (
    <div
      className={`login-theme-surface relative app-shell-frame min-h-[100dvh] lg:h-[100dvh] overflow-hidden flex flex-col lg:grid lg:grid-cols-12 font-sans ${
        isDark ? 'bg-[#080d16]' : 'bg-[#f4f8f7]'
      }`}
    >
      {/* ─── Floating Light / Dark Theme Switcher ─── */}
      <div
        className={`login-theme-surface absolute top-4 right-4 sm:top-5 sm:right-6 z-30 inline-flex items-center p-1 rounded-full border backdrop-blur-md shadow-sm ${
          isDark
            ? 'bg-slate-900/75 border-white/12'
            : 'bg-white/85 border-slate-200/80'
        }`}
        role="group"
        aria-label="Theme mode"
      >
        <button
          type="button"
          onClick={() => handleThemeSwitch(false)}
          aria-label="Switch to light mode"
          aria-pressed={!isDark}
          className={`login-theme-surface flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
            !isDark
              ? 'bg-white text-amber-600 shadow-xs'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <span>Light</span>
        </button>
        <button
          type="button"
          onClick={() => handleThemeSwitch(true)}
          aria-label="Switch to dark mode"
          aria-pressed={isDark}
          className={`login-theme-surface flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
            isDark
              ? 'bg-slate-700 text-amber-300 shadow-xs'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
          <span>Dark</span>
        </button>
      </div>

      {/* ─── LEFT PANEL: Brand Showcase (Desktop Split + Mobile Hero) ─── */}
      <div
        className={`login-theme-surface relative isolate lg:col-span-6 xl:col-span-7 flex flex-col justify-between px-6 pt-14 pb-8 lg:p-12 xl:p-16 overflow-hidden shrink-0 ${
          isDark ? 'bg-[#080d16] text-white' : 'bg-[#f4f8f7] text-slate-900'
        }`}
      >
        {/* Stacked Pair A 3D Topographic Hero Backgrounds with Smooth Cross-Fade */}
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden pointer-events-none select-none"
        >
          <img
            src="/assets/login-hero-light.jpg"
            alt=""
            decoding="async"
            className="login-hero-bg-layer absolute inset-0 w-full h-full object-cover object-right"
            style={{
              opacity: isDark ? 0 : 1,
              transform: isDark ? 'scale(1.035)' : 'scale(1)',
            }}
          />
          <img
            src="/assets/login-hero-dark.jpg"
            alt=""
            decoding="async"
            className="login-hero-bg-layer absolute inset-0 w-full h-full object-cover object-right"
            style={{
              opacity: isDark ? 1 : 0,
              transform: isDark ? 'scale(1)' : 'scale(1.035)',
            }}
          />
          {/* Light Mode Readability Scrim */}
          <div
            className="login-hero-bg-layer absolute inset-0 pointer-events-none"
            style={{
              opacity: isDark ? 0 : 1,
              background:
                'linear-gradient(100deg, rgba(248,250,252,0.88) 0%, rgba(248,250,252,0.58) 46%, rgba(248,250,252,0.06) 100%)',
            }}
          />
          {/* Dark Mode Readability Scrim */}
          <div
            className="login-hero-bg-layer absolute inset-0 pointer-events-none"
            style={{
              opacity: isDark ? 1 : 0,
              background:
                'linear-gradient(100deg, rgba(8,13,22,0.86) 0%, rgba(8,13,22,0.52) 48%, rgba(8,13,22,0.08) 100%)',
            }}
          />
        </div>

        {/* Center Narrative (Full on Desktop, Compact on Mobile) */}
        <div className="relative z-10 mt-1 lg:my-auto max-w-xl">
          <h1
            className={`login-theme-surface text-2xl sm:text-3xl lg:text-4xl xl:text-[42px] font-black tracking-tight leading-[1.15] ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            Regulatory intelligence &amp; performance for{' '}
            <span className={`login-theme-surface ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
              Sabah&apos;s grid.
            </span>
          </h1>
          <p
            className={`login-theme-surface text-xs sm:text-sm lg:text-base mt-3 lg:mt-4 leading-relaxed max-w-md ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Energising Sabah with reliability, safety, and pride. Access IBR standards, monthly knowledge challenges, and corporate KPIs in one unified portal.
          </p>

          {/* Desktop Feature Highlights */}
          <div className="hidden lg:grid grid-cols-1 sm:grid-cols-3 gap-3 mt-10">
            <div
              className={`login-theme-surface backdrop-blur-md rounded-2xl border p-4 ${
                isDark
                  ? 'bg-[#0b1320]/65 border-white/12 shadow-lg shadow-black/20'
                  : 'bg-white/75 border-slate-200/80 shadow-xs'
              }`}
            >
              <div
                className={`login-theme-surface w-8 h-8 rounded-lg flex items-center justify-center mb-2.5 ${
                  isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
              </div>
              <div className={`login-theme-surface text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                IBR Dictionary
              </div>
              <p className={`login-theme-surface text-[11px] mt-1 leading-snug ${isDark ? 'text-slate-300/85' : 'text-slate-500'}`}>
                Formulas, notations &amp; regulatory terms
              </p>
            </div>
            <div
              className={`login-theme-surface backdrop-blur-md rounded-2xl border p-4 ${
                isDark
                  ? 'bg-[#0b1320]/65 border-white/12 shadow-lg shadow-black/20'
                  : 'bg-white/75 border-slate-200/80 shadow-xs'
              }`}
            >
              <div
                className={`login-theme-surface w-8 h-8 rounded-lg flex items-center justify-center mb-2.5 ${
                  isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
              </div>
              <div className={`login-theme-surface text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Knowledge Hub
              </div>
              <p className={`login-theme-surface text-[11px] mt-1 leading-snug ${isDark ? 'text-slate-300/85' : 'text-slate-500'}`}>
                Monthly quizzes &amp; division standings
              </p>
            </div>
            <div
              className={`login-theme-surface backdrop-blur-md rounded-2xl border p-4 ${
                isDark
                  ? 'bg-[#0b1320]/65 border-white/12 shadow-lg shadow-black/20'
                  : 'bg-white/75 border-slate-200/80 shadow-xs'
              }`}
            >
              <div
                className={`login-theme-surface w-8 h-8 rounded-lg flex items-center justify-center mb-2.5 ${
                  isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <div className={`login-theme-surface text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Grid Metrics
              </div>
              <p className={`login-theme-surface text-[11px] mt-1 leading-snug ${isDark ? 'text-slate-300/85' : 'text-slate-500'}`}>
                Historical trends &amp; Future Gen 2026
              </p>
            </div>
          </div>
        </div>

        {/* Desktop Footer */}
        <div
          className={`login-theme-surface hidden lg:flex items-center justify-between text-xs relative z-10 border-t pt-5 ${
            isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/80 text-slate-500'
          }`}
        >
          <span>Internal Staff Portal</span>
          <span className={`login-theme-surface font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
            Sabah Electricity
          </span>
        </div>
      </div>

      {/* ─── RIGHT PANEL: Auth Form (Centered Card on Desktop, Bottom Sheet on Mobile) ─── */}
      <div className="login-theme-surface relative z-20 flex-1 lg:col-span-6 xl:col-span-5 bg-white dark:bg-slate-900 lg:bg-slate-50 lg:dark:bg-slate-950 rounded-t-[2rem] lg:rounded-none px-6 pt-5 pb-8 lg:p-10 flex flex-col lg:items-center overflow-y-auto scroll-container">
        {/* Mobile Drag Handle */}
        <div className="lg:hidden w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-5 shrink-0" />

        <div className="w-full max-w-md mx-auto lg:my-auto flex flex-col items-center">
        {/* Brand Logo Lockup (Outside Card Box) */}
        <div className="flex flex-col items-center text-center mb-7 shrink-0">
          <div className="login-theme-surface w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white border border-slate-200/90 dark:border-slate-700 p-3 shadow-md flex items-center justify-center mb-3.5">
            <img src="/assets/logo.png" alt="SESI Logo" className="w-full h-full object-contain" />
          </div>
          <span className="login-theme-surface text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white leading-none">
            SESI INSIGHT
          </span>
          <span className="login-theme-surface text-sm sm:text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5">
            Sabah Electricity Supply Industry
          </span>
        </div>

        <div className="login-theme-surface w-full bg-transparent lg:bg-white lg:dark:bg-slate-900 lg:border lg:border-slate-200/90 lg:dark:border-slate-800 lg:rounded-2xl lg:p-7 lg:shadow-xl">
          {/* Card Heading */}
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                {isCloudNormalAuth && isSignUp ? 'Create Staff Profile' : 'Staff Sign In'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {isCloudNormalAuth
                  ? (isSignUp
                      ? 'Register or set a password for your SESI portal account'
                      : 'Sign in with your SESI portal credentials')
                  : 'Sign in with your SESB Active Directory credentials'}
              </p>
            </div>
            {!isCloudNormalAuth && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                AD Connected
              </span>
            )}
          </div>

          {isCloudNormalAuth && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="flex bg-slate-100 dark:bg-slate-800/70 p-1 rounded-xl mb-5 border border-slate-200/70 dark:border-slate-700/60"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isSignUp}
                onClick={() => { setIsSignUp(false); setErrorMsg(''); }}
                className={`relative flex-1 py-2 text-xs font-bold rounded-lg transition-colors duration-150 flex items-center justify-center gap-1.5 ${
                  !isSignUp
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {!isSignUp && (
                  <SlidingPill
                    layoutId="auth-mode-pill"
                    className="rounded-lg bg-white dark:bg-slate-700 shadow-xs"
                  />
                )}
                <span className="relative z-10">Sign In</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isSignUp}
                onClick={() => { setIsSignUp(true); setErrorMsg(''); }}
                className={`relative flex-1 py-2 text-xs font-bold rounded-lg transition-colors duration-150 flex items-center justify-center gap-1.5 ${
                  isSignUp
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {isSignUp && (
                  <SlidingPill
                    layoutId="auth-mode-pill"
                    className="rounded-lg bg-white dark:bg-slate-700 shadow-xs"
                  />
                )}
                <span className="relative z-10">New Staff Sign Up</span>
              </button>
            </div>
          )}

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <AnimatePresence initial={false}>
              {isCloudNormalAuth && isSignUp && (
                <m.div
                  key="signup-fields"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.14, ease: EASE_OUT_EXPO } }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="flex flex-col gap-4"
                >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </div>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => { setFullName(e.target.value); if (errorMsg) setErrorMsg(''); }}
                      className={inputClass}
                      placeholder="e.g. Norain Jailani"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Display Name <span className="text-[10.5px] text-slate-400 font-normal">(max 10)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                        </svg>
                      </div>
                      <input
                        type="text"
                        value={preferredName}
                        onChange={(e) => setPreferredName(e.target.value)}
                        maxLength={10}
                        className={inputClass}
                        placeholder="e.g. Norain"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Staff ID <span className="text-[10.5px] text-slate-400 font-normal">(optional)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0" />
                        </svg>
                      </div>
                      <input
                        type="text"
                        value={staffId}
                        onChange={(e) => setStaffId(e.target.value)}
                        className={inputClass}
                        placeholder="e.g. 90003508"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Division
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    </div>
                    <select
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                      className={`${inputClass} pr-9 appearance-none`}
                    >
                      <option value="" disabled>Select your division</option>
                      {DIVISIONS.map(div => (
                        <option key={div} value={div}>{div}</option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                      <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
                </m.div>
              )}
            </AnimatePresence>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {isCloudNormalAuth ? (isSignUp ? 'Email' : 'Email or Staff ID') : 'Staff ID or Email'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0" />
                  </svg>
                </div>
                <input
                  type={isCloudNormalAuth && isSignUp ? 'email' : 'text'}
                  required
                  autoComplete={isCloudNormalAuth && isSignUp ? 'email' : 'username'}
                  value={identifier}
                  onChange={(e) => { setIdentifier(e.target.value); if (errorMsg) setErrorMsg(''); }}
                  className={inputClass}
                  placeholder={isCloudNormalAuth ? 'e.g. name@sesb.com.my' : 'e.g. 90003508 or name@sesb.com.my'}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {isCloudNormalAuth && isSignUp ? 'Create Password' : 'Password'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isCloudNormalAuth && isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); if (errorMsg) setErrorMsg(''); }}
                  className={`${inputClass} pr-10`}
                  placeholder={isCloudNormalAuth && isSignUp ? 'Minimum 4 characters' : 'Enter your password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 focus:outline-none"
                >
                  {showPassword ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {errorMsg && (
                <m.div
                  key={errorMsg}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0, ...ERROR_SHAKE }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.12, ease: EASE_OUT_EXPO } }}
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{errorMsg}</span>
                </m.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 mt-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold text-sm shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-[transform,background-color,box-shadow,opacity] flex justify-center items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  <span>{isCloudNormalAuth && isSignUp ? 'Creating Account...' : 'Signing In...'}</span>
                </>
              ) : (
                <span>{isCloudNormalAuth && isSignUp ? 'Create Account & Enter SESI' : 'Sign In'}</span>
              )}
            </button>
          </form>

          <div className="my-4 flex items-center justify-center">
            <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
            <span className="px-3 text-[11px] text-slate-400 font-semibold uppercase tracking-wider">or</span>
            <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs active:scale-[0.98] transition-all flex justify-center items-center gap-2 border border-slate-200/80 dark:border-slate-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            <span>Quick Demo Login</span>
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
