import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle, ShieldCheck, KeyRound } from 'lucide-react';
import { TekoraLogo } from '../../components/TekoraBrand.tsx';
import { useAuth } from '../../client/AuthContext.tsx';
import { apiRequest } from '../../client/api.ts';

interface AuthPageProps {
  mode: 'login' | 'register' | 'forgot' | 'verify' | 'admin';
  navigate: (to: string) => void;
}

export function AuthPages({ mode, navigate }: AuthPageProps) {
  const { login, register, adminBootstrap, adminPasscodeLogin } = useAuth();
  const rawRedirect = new URLSearchParams(window.location.search).get('redirect') || '';
  const safeRedirect =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '';
  const isOneTimeScanFlow =
    safeRedirect === '/security-scan' || safeRedirect.startsWith('/security-scan?');
  const [name, setName] = useState('');
  const [agencyName, setAgencyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [resetPreviewToken, setResetPreviewToken] = useState('');

  const [adminStatus, setAdminStatus] = useState<{
    hasPlatformAdmin: boolean;
    passcodeConfigured: boolean;
  } | null>(null);
  const [adminMode, setAdminMode] = useState<'none' | 'bootstrap' | 'passcode' | 'password'>(() =>
    mode === 'admin' ? 'password' : 'none'
  );

  useEffect(() => {
    if (mode === 'admin') {
      fetch('/api/auth/admin-bootstrap-status')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            setAdminStatus(data);
            if (data.passcodeConfigured) {
              setAdminMode('passcode');
            } else if (!data.hasPlatformAdmin) {
              setAdminMode('bootstrap');
            } else {
              setAdminMode('password');
            }
          } else {
            setAdminMode('password');
          }
        })
        .catch(() => {
          setAdminMode('password');
        });
    } else {
      setAdminMode('none');
    }
  }, [mode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const signedInUser = await login(email, password);
      if (safeRedirect) {
        navigate(safeRedirect);
      } else {
        navigate(signedInUser.isPlatformAdmin ? '/app/assessments' : '/app');
      }
    } catch (err: any) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await adminBootstrap({ name, email, password });
      navigate('/app/assessments');
    } catch (err: any) {
      setError(err?.message || 'Unable to claim administrator account.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await adminPasscodeLogin({ email, passcode });
      navigate('/app/assessments');
    } catch (err: any) {
      setError(err?.message || 'Administrator sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({ name, email, password, agencyName });
      navigate(safeRedirect || '/app');
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; previewResetToken?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        }
      );
      setSuccessMsg(res.message);
      if (res.previewResetToken) {
        setResetPreviewToken(res.previewResetToken);
        setTokenInput(res.previewResetToken);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to process reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: tokenInput, newPassword }),
      });
      setSuccessMsg('Password updated successfully. You can now sign in.');
      setResetPreviewToken('');
    } catch (err: any) {
      setError(err?.message || 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await apiRequest<{ email: string }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: tokenInput }),
      });
      setSuccessMsg(`Email verified for ${res.email}.`);
    } catch (err: any) {
      setError(err?.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAFAF9]">
      {/* Left Dark Architectural Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-tekora-grid-dark text-white p-10 flex-col justify-between border-r border-white/10">
        <div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="cursor-pointer focus-visible:outline-none"
          >
            <TekoraLogo size="md" tone="light" />
          </button>

          <div className="mt-16 max-w-md">
            <p className="text-xs font-mono text-[#F47B20]">TEKORA Security Console</p>
            <h2 className="mt-3 font-display font-bold text-3xl tracking-[-0.02em] leading-tight text-white">
              Stay aware. Stay protected.
            </h2>
            <p className="mt-4 text-sm text-[#A1A5AE] leading-relaxed">
              Manage authorized website security assessments, review findings with full evidence,
              and deliver client-ready security reports from one isolated console.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 rounded-[12px] bg-[#17191E] border border-white/10">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <ShieldCheck className="w-4 h-4 text-[#F47B20]" />
              <span>Evidence-First Assessments</span>
            </div>
            <p className="mt-1.5 text-xs text-[#9CA3AF] leading-relaxed">
              Every finding links directly to observed HTTP headers, TLS certificate dates, DNS
              records, or accessible endpoints—never synthetic alerts.
            </p>
          </div>
          <p className="text-xs text-[#737882]">TEKORA · Continuous Security Intelligence</p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-between py-5 px-4 sm:px-6 lg:py-10">
        <div className="max-w-[440px] w-full mx-auto flex items-center justify-between gap-2">
          <div className="lg:hidden shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="cursor-pointer focus-visible:outline-none"
            >
              <TekoraLogo size="md" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-sm text-[#555555] hover:text-[#202124] cursor-pointer ml-auto min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to website</span>
          </button>
        </div>

        <div className="max-w-[440px] w-full mx-auto my-5 sm:my-10 bg-white border border-[#EAEAEA] rounded-[14px] p-5 sm:p-8 shadow-[0_6px_24px_rgba(32,33,36,0.04)]">
          {(mode === 'login' || (mode === 'admin' && adminMode === 'password')) && (
            <>
              <h1 className="font-display font-bold text-2xl text-[#202124]">
                {mode === 'admin' ? 'TEKORA Admin Sign-In' : 'Sign in to TEKORA'}
              </h1>
              <p className="mt-1.5 text-sm text-[#777777]">
                {mode === 'admin'
                  ? 'Sign in with your administrator email and password.'
                  : isOneTimeScanFlow
                    ? 'Sign in to continue to your 4,500 ETB one-time scan payment and report.'
                    : 'Access your TEKORA security workspace.'}
              </p>

              {error && (
                <div className="mt-5 p-3.5 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Work email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.et"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#202124]">Password</label>
                    <button
                      type="button"
                      onClick={() => navigate('/forgot-password')}
                      className="text-xs text-[#DD6412] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              {mode === 'login' && (
                <p className="mt-6 text-center text-xs text-[#777777]">
                  New to TEKORA?{' '}
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        safeRedirect
                          ? `/register?redirect=${encodeURIComponent(safeRedirect)}`
                          : '/register'
                      )
                    }
                    className="font-semibold text-[#DD6412] hover:underline cursor-pointer"
                  >
                    {isOneTimeScanFlow ? 'Create an account' : 'Create an agency account'}
                  </button>
                </p>
              )}

              {mode === 'admin' && adminStatus?.passcodeConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setAdminMode('passcode');
                  }}
                  className="mt-5 w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#555555] hover:text-[#202124] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#F47B20]" />
                  <span>Use Administrator Passcode Instead</span>
                </button>
              )}
            </>
          )}

          {mode === 'admin' && adminMode === 'bootstrap' && (
            <>
              <h1 className="font-display font-bold text-2xl text-[#202124]">
                Claim TEKORA Admin Access
              </h1>
              <p className="mt-1.5 text-sm text-[#777777]">
                First-time setup: create the platform administrator account to manage assessment
                requests and reports. This option locks once claimed.
              </p>

              {error && (
                <div className="mt-5 p-3.5 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleAdminClaim} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Administrator full name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="TEKORA Lead Analyst"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Administrator email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@tekora.et"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Password (minimum 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create strong admin password"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {loading ? 'Provisioning Admin...' : 'Claim Platform Admin Account'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setAdminMode('password');
                }}
                className="mt-5 w-full text-center text-xs font-medium text-[#555555] hover:text-[#202124] cursor-pointer"
              >
                Sign in with admin password instead
              </button>
            </>
          )}

          {mode === 'admin' && adminMode === 'passcode' && (
            <>
              <h1 className="font-display font-bold text-2xl text-[#202124]">
                TEKORA Admin Sign-In
              </h1>
              <p className="mt-1.5 text-sm text-[#777777]">
                Authenticate using your configured platform administrator passcode.
              </p>

              {error && (
                <div className="mt-5 p-3.5 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleAdminPasscode} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Administrator email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@tekora.et"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Administrator passcode
                  </label>
                  <input
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Sign In as Admin'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setAdminMode('password');
                }}
                className="mt-5 w-full text-center text-xs font-medium text-[#555555] hover:text-[#202124] cursor-pointer"
              >
                Sign in with admin password instead
              </button>
            </>
          )}

          {mode === 'register' && (
            <>
              <h1 className="font-display font-bold text-2xl text-[#202124]">
                {isOneTimeScanFlow ? 'Create your TEKORA account' : 'Create your agency workspace'}
              </h1>
              <p className="mt-1.5 text-sm text-[#777777]">
                {isOneTimeScanFlow
                  ? 'Step 3 of your One-Time Security Scan — next step is 4,500 ETB payment confirmation.'
                  : 'Start monitoring your first authorized website on the Free Trial plan.'}
              </p>

              {error && (
                <div className="mt-5 p-3.5 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRegister} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Your full name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    {isOneTimeScanFlow ? 'Business or organization name' : 'Agency or company name'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={agencyName}
                    onChange={(e) => setAgencyName(e.target.value)}
                    placeholder="Northstar Web Studio"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Work email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@northstar.studio"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Password (minimum 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {loading
                    ? isOneTimeScanFlow
                      ? 'Creating account...'
                      : 'Creating workspace...'
                    : isOneTimeScanFlow
                      ? 'Continue to Payment (4,500 ETB)'
                      : 'Start Free Trial'}
                </button>
              </form>

              <p className="mt-6 text-center text-xs text-[#777777]">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      safeRedirect
                        ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
                        : '/login'
                    )
                  }
                  className="font-semibold text-[#DD6412] hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <h1 className="font-display font-bold text-2xl text-[#202124]">Reset password</h1>
              <p className="mt-1.5 text-sm text-[#777777]">
                Request a password reset token for your TEKORA account.
              </p>

              {error && (
                <div className="mt-5 p-3.5 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B]">
                  {error}
                </div>
              )}
              {successMsg && (
                <div className="mt-5 p-3.5 rounded-[10px] bg-[#269B69]/10 border border-[#269B69]/25 text-xs text-[#269B69] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p>{successMsg}</p>
                    {resetPreviewToken && (
                      <p className="mt-1 font-mono text-[11px] break-all">
                        Outbox Preview Token: {resetPreviewToken}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleForgot} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Account email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@agency.com"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
                >
                  {loading ? 'Sending...' : 'Issue Reset Token'}
                </button>
              </form>

              <form onSubmit={handleResetPassword} className="mt-8 pt-6 border-t border-[#EAEAEA] space-y-4">
                <h2 className="font-display font-semibold text-sm text-[#202124]">
                  Complete password reset
                </h2>
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Reset token
                  </label>
                  <input
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[#EAEAEA] text-xs font-mono focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    New password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 px-4 rounded-[10px] bg-[#202124] hover:bg-[#333333] text-white text-sm font-medium cursor-pointer"
                >
                  Update Password
                </button>
              </form>
            </>
          )}

          {mode === 'verify' && (
            <>
              <h1 className="font-display font-bold text-2xl text-[#202124]">Verify email address</h1>
              <p className="mt-1.5 text-sm text-[#777777]">
                Enter the verification token sent to your account outbox.
              </p>
              {error && (
                <div className="mt-4 p-3 rounded-[10px] bg-[#D94B4B]/8 text-xs text-[#D94B4B]">
                  {error}
                </div>
              )}
              {successMsg && (
                <div className="mt-4 p-3 rounded-[10px] bg-[#269B69]/10 text-xs text-[#269B69]">
                  {successMsg}
                </div>
              )}
              <form onSubmit={handleVerifyEmail} className="mt-6 space-y-4">
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste verification token"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
                >
                  Verify Email
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-xs text-[#777777]">
          TEKORA Security Intelligence · Isolated Agency Workspaces
        </p>
      </div>
    </div>
  );
}
