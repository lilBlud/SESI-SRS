import React, { useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { loginDirect, signupDirect } from '../../utils/supabaseClient';
import { API_BASE, IS_LOCAL_SSMS, getGateToken } from '../../services/apiConfig';
import { DEMO_USER } from '../../utils/rbac';
import { EASE_OUT_EXPO, ERROR_SHAKE } from '../../utils/motionConfig';
import { SlidingPill } from '../../components/ui';
import { useTheme } from '../../context';

const LAST_IDENTIFIER_KEY = 'sesi_last_identifier';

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

function readLastIdentifier() {
  try {
    return localStorage.getItem(LAST_IDENTIFIER_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastIdentifier(value) {
  try {
    const clean = String(value || '').trim();
    if (clean) localStorage.setItem(LAST_IDENTIFIER_KEY, clean);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export default function LoginPage({ onLogin }) {
  const { isDark, toggleTheme } = useTheme();
  const isCloudNormalAuth = !IS_LOCAL_SSMS;
  const [isSignUp, setIsSignUp] = useState(false);
  const [signUpStep, setSignUpStep] = useState(1);
  const [fullName, setFullName] = useState('');
  const [preferredName, setPreferredName] = useState('');
  const [division, setDivision] = useState('');
  const [staffId, setStaffId] = useState('');
  const [identifier, setIdentifier] = useState(() => readLastIdentifier());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleThemeSwitch = (targetDark) => {
    if (targetDark !== isDark) {
      toggleTheme({ skipViewTransition: true });
    }
  };

  const handleModeSwitch = (nextIsSignUp) => {
    setIsSignUp(nextIsSignUp);
    setSignUpStep(1);
    setErrorMsg('');
  };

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

  const validateSignUpStepOne = (cleanId) => {
    if (!fullName.trim()) {
      return 'Please enter your full name.';
    }
    if (!cleanId || !cleanId.includes('@')) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 4) {
      return 'Password must be at least 4 characters.';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');

    const cleanId = identifier.trim();

    if (isCloudNormalAuth && isSignUp) {
      const stepErr = validateSignUpStepOne(cleanId);
      if (stepErr) {
        setErrorMsg(stepErr);
        setSignUpStep(1);
        return;
      }
      if (signUpStep === 1) {
        setSignUpStep(2);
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
        saveLastIdentifier(cleanId);
        onLogin(loggedUser);
      }
    } catch (error) {
      setErrorMsg(error?.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    `login-theme-surface block w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border text-[13.5px] caret-emerald-600 dark:caret-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/45 focus-visible:border-emerald-500 ${
      isDark
        ? 'bg-slate-950/65 border-white/14 text-white placeholder-slate-400'
        : 'bg-white/90 border-slate-300/80 text-slate-900 placeholder-slate-500'
    }`;

  const labelClass =
    `login-theme-surface block text-xs font-semibold mb-1.5 ${
      isDark ? 'text-slate-200' : 'text-slate-700'
    }`;

  const iconWrapClass =
    `absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${
      isDark ? 'text-slate-400' : 'text-slate-500'
    }`;

  const hasError = Boolean(errorMsg);
  const errorDescId = hasError ? 'login-form-error' : undefined;
  const isTwoStepSignUp = isCloudNormalAuth && isSignUp;
  const submitLabel = isTwoStepSignUp
    ? (signUpStep === 1 ? 'Continue' : 'Create Account & Enter SESI')
    : 'Sign In';
  const submittingLabel = isTwoStepSignUp ? 'Creating Account...' : 'Signing In...';

  return (
    <div
      className={`login-theme-surface relative min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col justify-between font-sans selection:bg-emerald-500/20 selection:text-emerald-900 dark:selection:text-emerald-200 ${
        isDark ? 'bg-[#080d16] text-white' : 'bg-[#f4f8f7] text-slate-900'
      }`}
    >
      {/* ─── Full-Bleed Pair A 3D Sabah Relief & Grid Backdrop ─── */}
      <div
        aria-hidden="true"
        className="fixed inset-0 lg:absolute overflow-hidden pointer-events-none select-none"
      >
        <img
          src="/assets/login-hero-light.jpg"
          alt=""
          decoding="async"
          className="login-hero-bg-layer absolute inset-0 w-full h-full object-cover object-right lg:object-[72%_52%]"
          style={{
            opacity: isDark ? 0 : 1,
            transform: isDark ? 'scale(1.035)' : 'scale(1)',
          }}
        />
        <img
          src="/assets/login-hero-dark.jpg"
          alt=""
          decoding="async"
          className="login-hero-bg-layer absolute inset-0 w-full h-full object-cover object-right lg:object-[72%_52%]"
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
              'radial-gradient(ellipse 78% 92% at 18% 50%, rgba(248,250,252,0.92) 0%, rgba(248,250,252,0.72) 48%, rgba(248,250,252,0.16) 100%)',
          }}
        />
        {/* Dark Mode Readability Scrim */}
        <div
          className="login-hero-bg-layer absolute inset-0 pointer-events-none"
          style={{
            opacity: isDark ? 1 : 0,
            background:
              'radial-gradient(ellipse 78% 92% at 18% 50%, rgba(8,13,22,0.92) 0%, rgba(8,13,22,0.68) 50%, rgba(8,13,22,0.20) 100%)',
          }}
        />
      </div>

      {/* ─── Top Brand Header Bar ─── */}
      <header className="relative z-20 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-4 sm:pt-7 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`login-theme-surface w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white p-1.5 border flex items-center justify-center shrink-0 ${
              isDark ? 'border-white/15' : 'border-slate-200/80'
            }`}
          >
            <img src="/assets/logo.png" alt="Sabah Electricity Logo" className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <div
              className={`login-theme-surface text-base sm:text-lg font-black tracking-[-0.025em] leading-none ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              SESI INSIGHT
            </div>
            <div
              className={`login-theme-surface text-[11px] sm:text-xs font-medium mt-0.5 truncate ${
                isDark ? 'text-emerald-300/90' : 'text-emerald-700'
              }`}
            >
              Sabah Electricity Supply Industry
            </div>
          </div>
        </div>

        {/* Theme Mode Switcher */}
        <div
          className={`login-theme-surface inline-flex items-center min-h-[38px] p-1 rounded-full border backdrop-blur-md shrink-0 ${
            isDark
              ? 'bg-slate-900/75 border-white/12'
              : 'bg-white/85 border-slate-900/10'
          }`}
          role="group"
          aria-label="Theme mode"
        >
          <button
            type="button"
            onClick={() => handleThemeSwitch(false)}
            aria-label="Switch to light mode"
            aria-pressed={!isDark}
            className={`login-theme-surface cursor-pointer min-h-[30px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
              !isDark
                ? 'bg-slate-900 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <svg aria-hidden="true" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            <span className="hidden sm:inline">Light</span>
          </button>
          <button
            type="button"
            onClick={() => handleThemeSwitch(true)}
            aria-label="Switch to dark mode"
            aria-pressed={isDark}
            className={`login-theme-surface cursor-pointer min-h-[30px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
              isDark
                ? 'bg-white text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <svg aria-hidden="true" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
            <span className="hidden sm:inline">Dark</span>
          </button>
        </div>
      </header>

      {/* ─── Main Full-Bleed Stage ─── */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-3 sm:py-6 lg:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-7 lg:gap-12 xl:gap-16 items-center min-h-0">
        {/* Left Column: Open Editorial Typography + Hairline Index */}
        <section className="lg:col-span-7 flex flex-col justify-center">
          <h1
            className={`login-theme-surface text-2xl sm:text-4xl lg:text-[46px] xl:text-[52px] font-black tracking-[-0.03em] leading-[1.08] [text-wrap:balance] max-w-[16ch] ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            Regulatory intelligence for{' '}
            <span className={`login-theme-surface ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
              Sabah&apos;s grid.
            </span>
          </h1>
          <p
            className={`login-theme-surface hidden sm:block mt-3.5 sm:mt-5 text-sm sm:text-base lg:text-[17px] leading-[1.6] max-w-[46ch] ${
              isDark ? 'text-slate-300' : 'text-slate-700'
            }`}
          >
            Energising Sabah with reliability, safety, and pride. Access IBR standards, monthly knowledge challenges, and corporate performance insights in one unified staff portal.
          </p>

          {/* Architectural Hairline Index Strip (Desktop) */}
          <div
            className={`login-theme-surface hidden lg:grid grid-cols-3 gap-6 mt-10 pt-6 border-t ${
              isDark ? 'border-white/12' : 'border-slate-900/12'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  className={`login-theme-surface w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                <h2 className={`login-theme-surface text-[13px] font-bold tracking-[-0.01em] ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  IBR Dictionary
                </h2>
              </div>
              <p className={`login-theme-surface text-xs leading-relaxed ${isDark ? 'text-slate-300/85' : 'text-slate-600'}`}>
                Formulas, notations &amp; regulatory terms
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  className={`login-theme-surface w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
                <h2 className={`login-theme-surface text-[13px] font-bold tracking-[-0.01em] ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Knowledge Hub
                </h2>
              </div>
              <p className={`login-theme-surface text-xs leading-relaxed ${isDark ? 'text-slate-300/85' : 'text-slate-600'}`}>
                Monthly challenges &amp; division standings
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  className={`login-theme-surface w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                <h2 className={`login-theme-surface text-[13px] font-bold tracking-[-0.01em] ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Grid Metrics
                </h2>
              </div>
              <p className={`login-theme-surface text-xs leading-relaxed ${isDark ? 'text-slate-300/85' : 'text-slate-600'}`}>
                Historical KPI trends &amp; Future Gen map
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Precision Floating Frosted Sign-In Panel */}
        <section className="lg:col-span-5 flex justify-center lg:justify-end min-h-0">
          <div
            className={`login-theme-surface w-full max-w-[430px] rounded-2xl border backdrop-blur-2xl p-5 sm:p-7 lg:max-h-[calc(100dvh-148px)] lg:overflow-y-auto scrollbar-hide ${
              isDark
                ? 'bg-[#0c1422]/82 border-white/12'
                : 'bg-white/88 border-slate-900/10'
            }`}
          >
            {/* Panel Heading */}
            <div className="flex items-start justify-between gap-3 mb-4 sm:mb-5">
              <div>
                <h2
                  className={`login-theme-surface text-xl sm:text-[22px] font-black tracking-[-0.025em] leading-tight ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {isTwoStepSignUp ? 'Create Staff Profile' : 'Staff Sign In'}
                </h2>
                <p
                  className={`login-theme-surface text-xs sm:text-[12.5px] mt-1 leading-relaxed ${
                    isDark ? 'text-slate-300/85' : 'text-slate-600'
                  }`}
                >
                  {isCloudNormalAuth
                    ? (isSignUp
                        ? 'Register or set a password for your SESI portal account'
                        : 'Sign in with your SESI portal credentials')
                    : 'Sign in with your Sabah Electricity Active Directory credentials'}
                </p>
              </div>
              {!isCloudNormalAuth && (
                <span
                  className={`login-theme-surface inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${
                    isDark
                      ? 'bg-emerald-500/12 border-emerald-400/25 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200/90 text-emerald-700'
                  }`}
                >
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  AD Connected
                </span>
              )}
            </div>

            {isCloudNormalAuth && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className={`login-theme-surface flex p-1 rounded-xl mb-4 sm:mb-5 border ${
                  isDark
                    ? 'bg-slate-950/60 border-white/10'
                    : 'bg-slate-100/90 border-slate-200/80'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignUp}
                  onClick={() => handleModeSwitch(false)}
                  className={`relative cursor-pointer flex-1 min-h-[40px] py-2 text-xs font-bold rounded-lg transition-colors duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                    !isSignUp
                      ? (isDark ? 'text-white' : 'text-slate-900')
                      : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                  }`}
                >
                  {!isSignUp && (
                    <SlidingPill
                      layoutId="auth-mode-pill"
                      className={`rounded-lg ${isDark ? 'bg-slate-800 border border-white/10' : 'bg-white border border-slate-200/70'}`}
                    />
                  )}
                  <span className="relative z-10">Sign In</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignUp}
                  onClick={() => handleModeSwitch(true)}
                  className={`relative cursor-pointer flex-1 min-h-[40px] py-2 text-xs font-bold rounded-lg transition-colors duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                    isSignUp
                      ? (isDark ? 'text-emerald-300' : 'text-emerald-700')
                      : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                  }`}
                >
                  {isSignUp && (
                    <SlidingPill
                      layoutId="auth-mode-pill"
                      className={`rounded-lg ${isDark ? 'bg-slate-800 border border-white/10' : 'bg-white border border-slate-200/70'}`}
                    />
                  )}
                  <span className="relative z-10">New Staff Sign Up</span>
                </button>
              </div>
            )}

            {/* 2-Step Sign-Up Progress Bar */}
            {isTwoStepSignUp && (
              <div className="mb-4 space-y-1.5" aria-label={`Sign up step ${signUpStep} of 2`}>
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
                    Step {signUpStep} of 2
                  </span>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                    {signUpStep === 1 ? 'Account Details' : 'Staff Profile'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <span
                    className={`h-1 rounded-full transition-colors duration-200 ${
                      isDark ? 'bg-emerald-400' : 'bg-emerald-600'
                    }`}
                  />
                  <span
                    className={`h-1 rounded-full transition-colors duration-200 ${
                      signUpStep === 2
                        ? (isDark ? 'bg-emerald-400' : 'bg-emerald-600')
                        : (isDark ? 'bg-white/12' : 'bg-slate-200')
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Auth Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 sm:gap-4" noValidate={false}>
              <AnimatePresence mode="wait" initial={false}>
                {isTwoStepSignUp && signUpStep === 2 ? (
                  <m.div
                    key="signup-step-2"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10, transition: { duration: 0.14, ease: EASE_OUT_EXPO } }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    className="flex flex-col gap-3.5 sm:gap-4"
                  >
                    {/* Step 1 Summary Pill */}
                    <div
                      className={`login-theme-surface flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                        isDark
                          ? 'bg-emerald-500/10 border-emerald-400/20 text-emerald-100'
                          : 'bg-emerald-50/90 border-emerald-200/80 text-emerald-900'
                      }`}
                    >
                      <span className="truncate font-semibold">
                        {fullName.trim()} · {identifier.trim()}
                      </span>
                      <button
                        type="button"
                        onClick={() => { setSignUpStep(1); setErrorMsg(''); }}
                        className={`cursor-pointer shrink-0 font-bold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 rounded ${
                          isDark ? 'text-emerald-300' : 'text-emerald-700'
                        }`}
                      >
                        Edit
                      </button>
                    </div>

                    <div>
                      <label htmlFor="login-division" className={labelClass}>
                        Division
                      </label>
                      <div className="relative">
                        <div className={iconWrapClass}>
                          <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                        </div>
                        <select
                          id="login-division"
                          value={division}
                          onChange={(e) => setDivision(e.target.value)}
                          className={`${inputClass} pr-9 appearance-none cursor-pointer`}
                        >
                          <option value="" disabled className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                            Select your division
                          </option>
                          {DIVISIONS.map(div => (
                            <option
                              key={div}
                              value={div}
                              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white"
                            >
                              {div}
                            </option>
                          ))}
                        </select>
                        <div className={`absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="login-displayname" className={labelClass}>
                          Display Name{' '}
                          <span className={`text-[10.5px] font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            (max 10)
                          </span>
                        </label>
                        <div className="relative">
                          <div className={iconWrapClass}>
                            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                            </svg>
                          </div>
                          <input
                            id="login-displayname"
                            type="text"
                            autoComplete="nickname"
                            value={preferredName}
                            onChange={(e) => setPreferredName(e.target.value)}
                            maxLength={10}
                            className={inputClass}
                            placeholder="e.g. Norain"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="login-staffid" className={labelClass}>
                          Staff ID{' '}
                          <span className={`text-[10.5px] font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            (optional)
                          </span>
                        </label>
                        <div className="relative">
                          <div className={iconWrapClass}>
                            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0" />
                            </svg>
                          </div>
                          <input
                            id="login-staffid"
                            type="text"
                            value={staffId}
                            onChange={(e) => setStaffId(e.target.value)}
                            className={inputClass}
                            placeholder="e.g. 90003508"
                          />
                        </div>
                      </div>
                    </div>
                  </m.div>
                ) : (
                  <m.div
                    key={isTwoStepSignUp ? 'signup-step-1' : 'signin-fields'}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 6, transition: { duration: 0.14, ease: EASE_OUT_EXPO } }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    className="flex flex-col gap-3.5 sm:gap-4"
                  >
                    {isTwoStepSignUp && (
                      <div>
                        <label htmlFor="login-fullname" className={labelClass}>
                          Full Name
                        </label>
                        <div className="relative">
                          <div className={iconWrapClass}>
                            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                          </div>
                          <input
                            id="login-fullname"
                            type="text"
                            required
                            autoComplete="name"
                            aria-invalid={hasError}
                            aria-describedby={errorDescId}
                            value={fullName}
                            onChange={(e) => { setFullName(e.target.value); if (errorMsg) setErrorMsg(''); }}
                            className={inputClass}
                            placeholder="e.g. Norain Jailani"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label htmlFor="login-identifier" className={labelClass}>
                        {isCloudNormalAuth ? (isSignUp ? 'Email' : 'Email or Staff ID') : 'Staff ID or Email'}
                      </label>
                      <div className="relative">
                        <div className={iconWrapClass}>
                          <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0" />
                          </svg>
                        </div>
                        <input
                          id="login-identifier"
                          type={isTwoStepSignUp ? 'email' : 'text'}
                          required
                          autoComplete={isTwoStepSignUp ? 'email' : 'username'}
                          aria-invalid={hasError}
                          aria-describedby={errorDescId}
                          value={identifier}
                          onChange={(e) => { setIdentifier(e.target.value); if (errorMsg) setErrorMsg(''); }}
                          className={inputClass}
                          placeholder={isCloudNormalAuth ? 'e.g. name@sesb.com.my' : 'e.g. 90003508 or name@sesb.com.my'}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="login-password" className={labelClass}>
                        {isTwoStepSignUp ? 'Create Password' : 'Password'}
                      </label>
                      <div className="relative">
                        <div className={iconWrapClass}>
                          <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                          </svg>
                        </div>
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete={isTwoStepSignUp ? 'new-password' : 'current-password'}
                          aria-invalid={hasError}
                          aria-describedby={errorDescId}
                          value={password}
                          onChange={(e) => { setPassword(e.target.value); if (errorMsg) setErrorMsg(''); }}
                          className={`${inputClass} pr-11`}
                          placeholder={isTwoStepSignUp ? 'Minimum 4 characters' : 'Enter your password'}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          className={`cursor-pointer absolute inset-y-0 right-0 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-r-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                            isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {showPassword ? (
                            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                            </svg>
                          ) : (
                            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>
                  </m.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {errorMsg && (
                  <m.div
                    id="login-form-error"
                    key={errorMsg}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0, ...ERROR_SHAKE }}
                    exit={{ opacity: 0, y: -4, transition: { duration: 0.12, ease: EASE_OUT_EXPO } }}
                    role="alert"
                    aria-live="assertive"
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2 ${
                      isDark
                        ? 'border-rose-500/35 bg-rose-950/50 text-rose-200'
                        : 'border-rose-300/80 bg-rose-50 text-rose-800'
                    }`}
                  >
                    <svg aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{errorMsg}</span>
                  </m.div>
                )}
              </AnimatePresence>

              <div className={isTwoStepSignUp && signUpStep === 2 ? 'flex items-center gap-2.5 mt-1' : 'mt-1'}>
                {isTwoStepSignUp && signUpStep === 2 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => { setSignUpStep(1); setErrorMsg(''); }}
                    className={`login-theme-surface cursor-pointer min-h-[46px] px-4 rounded-xl border text-xs font-bold shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                      isDark
                        ? 'border-white/14 text-slate-200 hover:bg-white/5'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Back
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="group cursor-pointer w-full min-h-[46px] py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold text-sm active:scale-[0.985] transition-[transform,background-color,opacity] duration-150 flex justify-center items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
                >
                  {isSubmitting ? (
                    <>
                      <span aria-hidden="true" className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      <span>{submittingLabel}</span>
                    </>
                  ) : (
                    <>
                      <span>{submitLabel}</span>
                      <svg
                        aria-hidden="true"
                        className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Subtle Quick Demo Login text link */}
            <div
              className={`login-theme-surface mt-4 pt-3.5 border-t text-center ${
                isDark ? 'border-white/10' : 'border-slate-900/8'
              }`}
            >
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={isSubmitting}
                className={`login-theme-surface cursor-pointer min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2 text-xs font-medium rounded-lg disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/45 ${
                  isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Just exploring?</span>
                <span
                  className={`font-semibold underline underline-offset-4 ${
                    isDark ? 'text-emerald-400 decoration-emerald-400/60' : 'text-emerald-700 decoration-emerald-600/60'
                  }`}
                >
                  Quick Demo Login
                </span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ─── Bottom Architectural Footer ─── */}
      <footer
        className={`login-theme-surface relative z-20 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pb-5 pt-2 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] font-medium shrink-0 ${
          isDark ? 'text-slate-400' : 'text-slate-600'
        }`}
      >
        <span className="tracking-[0.12em] uppercase text-[10.5px] font-semibold">
          ONE GRID. ONE TEAM. ONE SE
        </span>
        <span>© 2026 Sabah Electricity • Beta Version</span>
      </footer>
    </div>
  );
}
