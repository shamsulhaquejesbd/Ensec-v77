import React, { useEffect, useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  X,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext.tsx';
import { User } from '../../types/erp.ts';
import { BrandLogoMark } from '../common/BrandLogoMark.tsx';
import { DEFAULT_SOFTWARE_NAME } from '../../types/systemSettings.ts';

export interface LoginPageProps {
  onLoginSuccess?: (user?: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { login, systemBranding } = useERP();
  const softwareName = systemBranding?.softwareName?.trim() || DEFAULT_SOFTWARE_NAME;

  // Sign In credentials state
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // First-Run Super Admin Setup state
  const [needsBootstrap, setNeedsBootstrap] = useState<boolean | null>(null);
  const [showBootstrapForm, setShowBootstrapForm] = useState<boolean>(false);
  const [setupName, setSetupName] = useState<string>('');
  const [setupUserId, setSetupUserId] = useState<string>('ADMIN');
  const [setupEmail, setSetupEmail] = useState<string>('');
  const [setupPhone, setSetupPhone] = useState<string>('');
  const [setupPassword, setSetupPassword] = useState<string>('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState<string>('');
  const [showSetupPassword, setShowSetupPassword] = useState<boolean>(false);

  // Admin-assisted password reset modal
  const [showForgotModal, setShowForgotModal] = useState<boolean>(false);

  // Feedback states
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const resp = await fetch('/api/auth/bootstrap-status', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!active || !resp.ok) return;
        const data = await resp.json().catch(() => null);
        if (!active || !data) return;
        const bootstrapRequired = Boolean(data.needsBootstrap);
        setNeedsBootstrap(bootstrapRequired);
        setShowBootstrapForm(bootstrapRequired);
      } catch {
        if (active) {
          setNeedsBootstrap(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Server-authenticated Sign In
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanId = identifier.trim();
    const inputPass = password;

    if (!cleanId) {
      setErrorMessage('Please enter your User ID or Email.');
      setIsLoading(false);
      return;
    }

    if (!inputPass) {
      setErrorMessage('Please enter your Password.');
      setIsLoading(false);
      return;
    }

    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          identifier: cleanId,
          password: inputPass,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.authenticated || !data?.user) {
        setErrorMessage(data?.error || 'Access Denied: Invalid User ID / Email or Password.');
        setIsLoading(false);
        return;
      }

      const authenticatedUser: User = data.user;
      setSuccessMessage(`Credentials verified. Welcome back, ${authenticatedUser.name}!`);
      setTimeout(() => {
        login(authenticatedUser, data.token);
        onLoginSuccess?.(authenticatedUser);
      }, 200);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Authentication failed. Please verify credentials.');
      setIsLoading(false);
    }
  };

  // One-time First-Run Super Admin Setup
  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanName = setupName.trim();
    const cleanUserId = (setupUserId || 'ADMIN').trim().toUpperCase();
    const cleanEmail = setupEmail.trim().toLowerCase();

    if (!cleanName) {
      setErrorMessage('Please enter the administrator full name.');
      setIsLoading(false);
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Please enter a valid administrator email address.');
      setIsLoading(false);
      return;
    }
    if (setupPassword.length < 6) {
      setErrorMessage('Administrator password must be at least 6 characters long.');
      setIsLoading(false);
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setErrorMessage('Passwords do not match.');
      setIsLoading(false);
      return;
    }

    try {
      const resp = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          name: cleanName,
          userId: cleanUserId,
          email: cleanEmail,
          phone: setupPhone.trim(),
          password: setupPassword,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.authenticated || !data?.user) {
        setErrorMessage(data?.error || 'Failed to initialize Super Admin account.');
        setIsLoading(false);
        return;
      }

      const adminUser: User = data.user;
      setNeedsBootstrap(false);
      setSuccessMessage(`Super Admin account "${adminUser.userId}" initialized! Signing in...`);
      setTimeout(() => {
        login(adminUser, data.token);
        onLoginSuccess?.(adminUser);
      }, 250);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to initialize Super Admin account.');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-100 via-sky-50/40 to-indigo-50/60 text-slate-800 flex items-center justify-center p-4 relative overflow-hidden font-sans selection:bg-indigo-500 selection:text-white">
      {/* Ambient Lighting & Decorative Soft Mesh Gradients */}
      <div className="absolute -top-32 -left-32 w-[520px] h-[520px] bg-gradient-to-br from-indigo-200/50 via-sky-200/30 to-transparent rounded-full blur-[90px] pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-[520px] h-[520px] bg-gradient-to-tl from-teal-100/50 via-blue-200/30 to-transparent rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-indigo-50/50 rounded-full blur-[120px] pointer-events-none" />

      {/* Subtle Grid Texture for Depth */}
      <div
        className="absolute inset-0 opacity-[0.035] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#0f172a 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Main Card Container */}
      <div className="relative z-10 w-full max-w-[400px] sm:max-w-[430px] bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-[28px] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.12),0_0_0_1px_rgba(15,23,42,0.04)] p-7 sm:p-9 space-y-5">
        {/* Header */}
        <div className="text-center pt-1 pb-1">
          <div className="flex justify-center mb-3.5">
            <BrandLogoMark branding={systemBranding} size="lg" className="shadow-md shadow-indigo-500/15" />
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-[11px] font-semibold tracking-wider uppercase mb-3 shadow-xs">
            {showBootstrapForm ? (
              <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-indigo-600" />
            )}
            <span>{showBootstrapForm ? 'First-Run Admin Setup' : 'Secure Access Gateway'}</span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight leading-tight">
            {showBootstrapForm ? `Initialize ${softwareName}` : `Welcome to ${softwareName}`}
          </h1>
          <p className="text-sm text-slate-500 font-normal mt-1.5">
            {showBootstrapForm
              ? 'Create the initial Super Admin account to secure your workspace'
              : 'Sign in with your User ID and Password'}
          </p>
        </div>

        {/* Feedback Banners */}
        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5 animate-in fade-in shadow-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="font-medium leading-relaxed">{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 animate-in fade-in shadow-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="font-medium leading-relaxed">{successMessage}</span>
          </div>
        )}

        {showBootstrapForm && needsBootstrap ? (
          <form onSubmit={handleBootstrapAdmin} className="space-y-3.5 pt-1">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                  USER ID *
                </label>
                <input
                  type="text"
                  required
                  value={setupUserId}
                  onChange={(e) => setSetupUserId(e.target.value.toUpperCase())}
                  placeholder="ADMIN"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-mono uppercase focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                  PHONE
                </label>
                <input
                  type="text"
                  value={setupPhone}
                  onChange={(e) => setSetupPhone(e.target.value)}
                  placeholder="+880 17..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                ADMINISTRATOR NAME *
              </label>
              <input
                type="text"
                required
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                placeholder="e.g. Super Admin"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                ADMIN EMAIL *
              </label>
              <input
                type="email"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                placeholder="admin@company.com"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                PASSWORD (MIN. 6 CHARS) *
              </label>
              <div className="relative flex items-center">
                <input
                  type={showSetupPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword(!showSetupPassword)}
                  className="absolute right-3.5 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  tabIndex={-1}
                  title={showSetupPassword ? 'Hide password' : 'Show password'}
                >
                  {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                CONFIRM PASSWORD *
              </label>
              <input
                type={showSetupPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={setupConfirmPassword}
                onChange={(e) => setSetupConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
              />
            </div>

            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 hover:from-indigo-700 hover:to-blue-800 text-white font-bold text-sm tracking-wide shadow-md shadow-indigo-600/25 hover:shadow-lg hover:shadow-indigo-600/35 active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Creating Super Admin...</span>
                  </>
                ) : (
                  <span>Create Super Admin &amp; Enter ERP</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setShowBootstrapForm(false);
                }}
                className="w-full text-xs font-semibold text-indigo-600 hover:text-indigo-800 py-1 cursor-pointer"
              >
                Already have an account? Switch to Sign In
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSignIn} className="space-y-4 pt-1">
            {/* User ID or Email Field */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                USER ID OR EMAIL
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter User ID (e.g. ADMIN or EMP-001)"
                  className="w-full pl-4 pr-10 py-3 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs"
                />
                {identifier && (
                  <div
                    className="absolute right-3.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-100"
                    title="Entered"
                  />
                )}
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                PASSWORD
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-4 pr-10 py-3 rounded-xl bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-300 focus:border-indigo-600 text-slate-900 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-indigo-100 transition-all shadow-xs tracking-wider"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  tabIndex={-1}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Forgot Password Link */}
              <div className="flex items-center justify-between pt-0.5">
                {needsBootstrap ? (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setShowBootstrapForm(true);
                    }}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 transition-colors cursor-pointer"
                  >
                    First-Run Admin Setup
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
            </div>

            {/* Sign In Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 hover:from-indigo-700 hover:to-blue-800 text-white font-bold text-sm tracking-wide shadow-md shadow-indigo-600/25 hover:shadow-lg hover:shadow-indigo-600/35 active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Verifying Credentials...</span>
                  </>
                ) : (
                  <span>Sign In to ERP</span>
                )}
              </button>
            </div>

            {/* Corporate Security Notice */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 font-medium">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{softwareName} • Enterprise RBAC Protected</span>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* MODAL: ADMIN-ASSISTED PASSWORD RESET NOTICE */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xl text-xs text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Password Recovery</h3>
                  <p className="text-[11px] text-slate-500">Administrator verification required</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed space-y-2">
              <p className="font-semibold text-slate-900">
                For account security, passwords cannot be overwritten without authentication.
              </p>
              <p>
                Please contact your System Super Admin to issue a password reset from User Management. Once signed in, you can also update your own password from the sidebar menu.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs cursor-pointer transition-colors"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
