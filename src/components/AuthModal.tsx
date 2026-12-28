import { useAuth, useSignIn, useSignUp } from '@clerk/react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export type AuthModalMode = 'sign-in' | 'sign-up';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
}

type SignInStep = 'credentials' | 'email_code' | 'second_factor' | 'reset_request' | 'reset_verify';
type SignUpStep = 'details' | 'verify_email';

function extractErrorMessage(err: unknown, fallback: string): string {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const e = err as { longMessage?: string; message?: string; errors?: Array<{ longMessage?: string; message?: string }> };
    if (e.longMessage) return e.longMessage;
    if (e.message) return e.message;
    if (Array.isArray(e.errors) && e.errors[0]) {
      return e.errors[0].longMessage || e.errors[0].message || fallback;
    }
  }
  return fallback;
}

export function AuthModal({ isOpen, initialMode = 'sign-in', onClose }: AuthModalProps) {
  const { isLoaded: isAuthLoaded, isSignedIn } = useAuth();
  const { signIn, errors: signInErrors, fetchStatus: signInStatus } = useSignIn();
  const { signUp, errors: signUpErrors, fetchStatus: signUpStatus } = useSignUp();

  const normalizedInitialMode: AuthModalMode = initialMode === 'sign-up' ? 'sign-up' : 'sign-in';
  const [mode, setMode] = useState<AuthModalMode>(normalizedInitialMode);
  const [signInStep, setSignInStep] = useState<SignInStep>('credentials');
  const [signUpStep, setSignUpStep] = useState<SignUpStep>('details');

  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = useState(false);

  const isBusy = signInStatus === 'fetching' || signUpStatus === 'fetching' || oauthLoading;

  useEffect(() => {
    if (!isOpen) return;
    if (isAuthLoaded && isSignedIn) {
      onClose();
    }
  }, [isOpen, isAuthLoaded, isSignedIn, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setMode(normalizedInitialMode);
    setSignInStep('credentials');
    setSignUpStep('details');
    setLocalError(null);
    setInfoMsg(null);
    setCode('');
    setPassword('');
    setNewPassword('');
    setOauthLoading(false);
  }, [isOpen, normalizedInitialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setSignInStep('credentials');
    setSignUpStep('details');
    setLocalError(null);
    setInfoMsg(null);
    setCode('');
    signIn?.reset();
    signUp?.reset();
  };

  const finalizeSignIn = async () => {
    if (!signIn) return;
    const res = await signIn.finalize({
      navigate: async ({ decorateUrl }) => {
        const url = decorateUrl('/');
        if (url.startsWith('http')) {
          window.location.href = url;
        } else {
          onClose();
        }
      },
    });
    if (res?.error) {
      setLocalError(extractErrorMessage(res.error, 'Could not complete sign-in session.'));
      return;
    }
    onClose();
  };

  const finalizeSignUp = async () => {
    if (!signUp) return;
    const res = await signUp.finalize({
      navigate: async ({ decorateUrl }) => {
        const url = decorateUrl('/');
        if (url.startsWith('http')) {
          window.location.href = url;
        } else {
          onClose();
        }
      },
    });
    if (res?.error) {
      setLocalError(extractErrorMessage(res.error, 'Could not complete sign-up session.'));
      return;
    }
    onClose();
  };

  const handleGoogleOAuth = async () => {
    setLocalError(null);
    setInfoMsg(null);
    if (!isAuthLoaded) {
      setLocalError('Authentication is still initializing. Please try again in a moment.');
      return;
    }
    setOauthLoading(true);
    try {
      const origin = window.location.origin;
      const redirectUrl = `${origin}/`;
      const redirectCallbackUrl = `${origin}/sso-callback`;

      if (mode === 'sign-in') {
        if (!signIn) {
          setLocalError('Sign-in service is not ready yet. Please try again.');
          return;
        }
        const { error } = await signIn.sso({
          strategy: 'oauth_google',
          redirectUrl,
          redirectCallbackUrl,
        });
        if (error) setLocalError(extractErrorMessage(error, 'Google sign-in failed.'));
      } else {
        if (!signUp) {
          setLocalError('Sign-up service is not ready yet. Please try again.');
          return;
        }
        const { error } = await signUp.sso({
          strategy: 'oauth_google',
          redirectUrl,
          redirectCallbackUrl,
        });
        if (error) setLocalError(extractErrorMessage(error, 'Google sign-up failed.'));
      }
    } catch (err) {
      setLocalError(extractErrorMessage(err, 'Unable to start Google authentication.'));
    } finally {
      setOauthLoading(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMsg(null);
    if (!isAuthLoaded || !signIn) {
      setLocalError('Authentication is still initializing. Please wait a moment and try again.');
      return;
    }

    try {
      if (signInStep === 'credentials') {
        const { error } = await signIn.password({
          emailAddress: email.trim(),
          password,
        });
        if (error) {
          setLocalError(extractErrorMessage(error, 'Invalid email or password.'));
          return;
        }
        if (signIn.status === 'complete') {
          await finalizeSignIn();
          return;
        }
        if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
          await signIn.mfa.sendEmailCode().catch(() => {});
          setSignInStep('second_factor');
          setInfoMsg('We sent a verification code to your email to confirm this device.');
          return;
        }
        if (signIn.status === 'needs_first_factor') {
          await signIn.emailCode.sendCode({ emailAddress: email.trim() });
          setSignInStep('email_code');
          setInfoMsg('Enter the 6-digit verification code sent to your email.');
          return;
        }
        setLocalError(
          `Additional verification is required (${signIn.status || 'unknown status'}). Try signing in with Google or a one-time email code.`,
        );
        return;
      }

      if (signInStep === 'email_code') {
        const { error } = await signIn.emailCode.verifyCode({ code: code.trim() });
        if (error) {
          setLocalError(extractErrorMessage(error, 'Invalid verification code.'));
          return;
        }
        if (signIn.status === 'complete') {
          await finalizeSignIn();
        }
        return;
      }

      if (signInStep === 'second_factor') {
        const trimmed = code.trim();
        let res = await signIn.mfa.verifyEmailCode({ code: trimmed });
        if (res.error) {
          res = await signIn.mfa.verifyTOTP({ code: trimmed });
        }
        if (res.error) {
          setLocalError(extractErrorMessage(res.error, 'Invalid verification code.'));
          return;
        }
        if (signIn.status === 'complete') {
          await finalizeSignIn();
        }
        return;
      }

      if (signInStep === 'reset_request') {
        const createRes = await signIn.create({ identifier: email.trim() });
        if (createRes.error) {
          setLocalError(extractErrorMessage(createRes.error, 'Could not find an account for that email.'));
          return;
        }
        const { error } = await signIn.resetPasswordEmailCode.sendCode();
        if (error) {
          setLocalError(extractErrorMessage(error, 'Failed to send password reset code.'));
          return;
        }
        setSignInStep('reset_verify');
        setInfoMsg('Password reset code sent to your email.');
        return;
      }

      if (signInStep === 'reset_verify') {
        const verifyRes = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
        if (verifyRes.error) {
          setLocalError(extractErrorMessage(verifyRes.error, 'Invalid reset code.'));
          return;
        }
        const submitRes = await signIn.resetPasswordEmailCode.submitPassword({ password: newPassword });
        if (submitRes.error) {
          setLocalError(extractErrorMessage(submitRes.error, 'Could not update password.'));
          return;
        }
        if (signIn.status === 'complete') {
          await finalizeSignIn();
        }
      }
    } catch (err) {
      setLocalError(extractErrorMessage(err, 'Sign-in failed. Please try again.'));
    }
  };

  const handleSendEmailOtpSignIn = async () => {
    if (!isAuthLoaded || !signIn) {
      setLocalError('Authentication is still initializing. Please try again in a moment.');
      return;
    }
    if (!email.trim()) {
      setLocalError('Enter your email address first.');
      return;
    }
    setLocalError(null);
    setInfoMsg(null);
    try {
      const { error } = await signIn.emailCode.sendCode({ emailAddress: email.trim() });
      if (error) {
        setLocalError(extractErrorMessage(error, 'Could not send email code.'));
        return;
      }
      setSignInStep('email_code');
      setInfoMsg(`We sent a 6-digit sign-in code to ${email.trim()}.`);
    } catch (err) {
      setLocalError(extractErrorMessage(err, 'Could not send email code.'));
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMsg(null);
    if (!isAuthLoaded || !signUp) {
      setLocalError('Authentication is still initializing. Please wait a moment and try again.');
      return;
    }

    try {
      if (signUpStep === 'details') {
        const { error } = await signUp.password({
          emailAddress: email.trim(),
          password,
          ...(firstName.trim() ? { firstName: firstName.trim() } : {}),
        });
        if (error) {
          setLocalError(extractErrorMessage(error, 'Could not create account.'));
          return;
        }
        if (signUp.status === 'complete') {
          await finalizeSignUp();
          return;
        }
        const sendRes = await signUp.verifications.sendEmailCode();
        if (sendRes.error) {
          setLocalError(extractErrorMessage(sendRes.error, 'Account created, but failed to send verification code.'));
          return;
        }
        setSignUpStep('verify_email');
        setInfoMsg(`Enter the 6-digit verification code sent to ${email.trim()}.`);
        return;
      }

      if (signUpStep === 'verify_email') {
        const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
        if (error) {
          setLocalError(extractErrorMessage(error, 'Invalid verification code.'));
          return;
        }
        if (signUp.status === 'complete') {
          await finalizeSignUp();
        }
      }
    } catch (err) {
      setLocalError(extractErrorMessage(err, 'Sign-up failed. Please try again.'));
    }
  };

  const globalHookError =
    mode === 'sign-in'
      ? signInErrors?.global?.[0]?.longMessage || signInErrors?.global?.[0]?.message
      : signUpErrors?.global?.[0]?.longMessage || signUpErrors?.global?.[0]?.message;

  const displayedError = localError || globalHookError || null;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 backdrop-blur-[3px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] rounded-xl border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-[#E0E3EB] dark:border-[#2A2E39] flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-[#2962FF] text-white font-bold text-[11px] flex items-center justify-center tracking-tight">
                SV
              </div>
              <h2 className="text-[15px] font-semibold text-[#131722] dark:text-white tracking-tight">
                {mode === 'sign-in'
                  ? signInStep === 'reset_request' || signInStep === 'reset_verify'
                    ? 'Reset Password'
                    : signInStep === 'email_code' || signInStep === 'second_factor'
                      ? 'Verify Your Identity'
                      : 'Sign in to StratView'
                  : signUpStep === 'verify_email'
                    ? 'Verify Your Email'
                    : 'Create your StratView account'}
              </h2>
            </div>
            <p className="text-[12px] text-[#787B86] mt-1">
              {mode === 'sign-in'
                ? 'Sync your strategies, backtests, and AI workspace.'
                : 'Start building, backtesting, and syncing trading strategies.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-md text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        {((mode === 'sign-in' && signInStep === 'credentials') ||
          (mode === 'sign-up' && signUpStep === 'details')) && (
          <div className="px-5 pt-4">
            <div className="grid grid-cols-2 p-1 rounded-lg bg-[#F0F3FA] dark:bg-[#131722] border border-[#E0E3EB] dark:border-[#2A2E39] text-xs font-medium">
              <button
                type="button"
                onClick={() => switchMode('sign-in')}
                className={`h-8 rounded-md transition-colors ${
                  mode === 'sign-in'
                    ? 'bg-white dark:bg-[#1E222D] text-[#131722] dark:text-white shadow-sm'
                    : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchMode('sign-up')}
                className={`h-8 rounded-md transition-colors ${
                  mode === 'sign-up'
                    ? 'bg-white dark:bg-[#1E222D] text-[#131722] dark:text-white shadow-sm'
                    : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                }`}
              >
                Create account
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="px-5 py-4 space-y-4 text-xs">
          {displayedError && (
            <div className="px-3 py-2 rounded-lg border border-[#F23645]/35 bg-[#F23645]/10 text-[#F23645] text-[12px] leading-snug">
              {displayedError}
            </div>
          )}

          {infoMsg && (
            <div className="px-3 py-2 rounded-lg border border-[#089981]/35 bg-[#089981]/10 text-[#089981] text-[12px] leading-snug flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Google OAuth Button on primary screens */}
          {((mode === 'sign-in' && signInStep === 'credentials') ||
            (mode === 'sign-up' && signUpStep === 'details')) && (
            <>
              <button
                type="button"
                onClick={handleGoogleOAuth}
                disabled={isBusy}
                className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#131722] hover:border-[#2962FF] text-[#131722] dark:text-white font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {oauthLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#2962FF]" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
                <span className="px-2.5 text-[11px] text-[#787B86]">or with email</span>
                <div className="flex-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
              </div>
            </>
          )}

          {/* SIGN IN FORM */}
          {mode === 'sign-in' && (
            <form onSubmit={handleSignInSubmit} className="space-y-3">
              {signInStep === 'credentials' && (
                <>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-[#787B86] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                      />
                    </div>
                    {signInErrors?.fields?.identifier && (
                      <p className="text-[11px] text-[#F23645]">{signInErrors.fields.identifier.message}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          setInfoMsg(null);
                          setSignInStep('reset_request');
                        }}
                        className="text-[11px] text-[#2962FF] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#787B86] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-9 pl-8 pr-9 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {signInErrors?.fields?.password && (
                      <p className="text-[11px] text-[#F23645]">{signInErrors.fields.password.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Sign in
                  </button>

                  <button
                    type="button"
                    onClick={handleSendEmailOtpSignIn}
                    disabled={isBusy}
                    className="w-full text-center text-[11px] text-[#787B86] hover:text-[#2962FF] transition-colors pt-0.5"
                  >
                    Use a one-time email code instead
                  </button>
                </>
              )}

              {(signInStep === 'email_code' || signInStep === 'second_factor') && (
                <>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Verification code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      autoFocus
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white font-mono tracking-widest text-center focus:outline-none focus:border-[#2962FF]"
                    />
                    {signInErrors?.fields?.code && (
                      <p className="text-[11px] text-[#F23645]">{signInErrors.fields.code.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Verify & Sign in
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSignInStep('credentials');
                      setCode('');
                      setLocalError(null);
                      setInfoMsg(null);
                    }}
                    className="w-full flex items-center justify-center gap-1 text-[11px] text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    Back to sign in
                  </button>
                </>
              )}

              {signInStep === 'reset_request' && (
                <>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Account email
                    </label>
                    <input
                      type="email"
                      required
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Send reset code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSignInStep('credentials');
                      setLocalError(null);
                      setInfoMsg(null);
                    }}
                    className="w-full flex items-center justify-center gap-1 text-[11px] text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    Back to sign in
                  </button>
                </>
              )}

              {signInStep === 'reset_verify' && (
                <>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Reset code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      autoFocus
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="6-digit code"
                      className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white font-mono tracking-widest text-center focus:outline-none focus:border-[#2962FF]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      New password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Update password & Sign in
                  </button>
                </>
              )}
            </form>
          )}

          {/* SIGN UP FORM */}
          {mode === 'sign-up' && (
            <form onSubmit={handleSignUpSubmit} className="space-y-3">
              {signUpStep === 'details' ? (
                <>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      First name <span className="text-[#787B86] font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Alex"
                      className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-[#787B86] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                      />
                    </div>
                    {signUpErrors?.fields?.emailAddress && (
                      <p className="text-[11px] text-[#F23645]">{signUpErrors.fields.emailAddress.message}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Password
                    </label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#787B86] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full h-9 pl-8 pr-9 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {signUpErrors?.fields?.password && (
                      <p className="text-[11px] text-[#F23645]">{signUpErrors.fields.password.message}</p>
                    )}
                  </div>

                  {/* Bot protection mount target */}
                  <div id="clerk-captcha" />

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Create account
                  </button>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <label className="block font-medium text-[#131722] dark:text-[#D1D4DC]">
                      Email verification code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      autoFocus
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="w-full h-9 px-3 rounded-lg border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white font-mono tracking-widest text-center focus:outline-none focus:border-[#2962FF]"
                    />
                    {signUpErrors?.fields?.code && (
                      <p className="text-[11px] text-[#F23645]">{signUpErrors.fields.code.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Verify email & Continue
                  </button>

                  <div className="flex items-center justify-between pt-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSignUpStep('details');
                        setCode('');
                        setLocalError(null);
                      }}
                      className="text-[#787B86] hover:text-[#131722] dark:hover:text-white flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      Change email
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setLocalError(null);
                        const res = await signUp?.verifications.sendEmailCode();
                        if (res?.error) {
                          setLocalError(extractErrorMessage(res.error, 'Could not resend code.'));
                        } else {
                          setInfoMsg('A fresh verification code was sent to your email.');
                        }
                      }}
                      className="text-[#2962FF] hover:underline"
                    >
                      Resend code
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
