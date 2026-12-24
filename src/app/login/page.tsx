'use client';

import { Suspense, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSafeRedirectPath } from '@/lib/trading';
import BrandLogo from '@/components/BrandLogo';
import { ThemeToggle, useTheme } from '@/components/ThemeProvider';
import { Button, Input, useToast } from '@/components/ui';

type LoginMode = 'signin' | 'forgot';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-canvas)] px-4 py-10 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,var(--accent-soft),transparent_55%)]"
      />
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-7 flex items-center justify-center">
          <Link href="/" className="rounded-xl focus-visible:outline-2">
            <BrandLogo size="lg" subtitle="DISCIPLINE & P&L TERMINAL" variant="app" />
          </Link>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7 shadow-[var(--shadow-card)]">
          {children}
        </div>
      </div>
    </div>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setTheme } = useTheme();
  const toast = useToast();

  const isRecoveryMode = searchParams.get('recovery') === '1';
  const callbackError = searchParams.get('error');
  const redirectedFrom = searchParams.get('redirectedFrom');

  const [mode, setMode] = useState<LoginMode>('signin');

  // Sign-in & Forgot-password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Recovery reset-password state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Field-level & form-level feedback
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState(false);
  const [resending, setResending] = useState(false);
  const [loading, setLoading] = useState(false);

  const displayedError = formError ?? callbackError;

  const recoveryChecks = useMemo(() => {
    const hasMin6 = newPassword.length >= 6;
    const hasRec8 = newPassword.length >= 8;
    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);
    const matches =
      newPassword.length > 0 && confirmPassword.length > 0 && newPassword === confirmPassword;
    return { hasMin6, hasRec8, hasUpper, hasLower, hasNumber, matches };
  }, [newPassword, confirmPassword]);

  function switchMode(nextMode: LoginMode) {
    setMode(nextMode);
    setFieldErrors({});
    setFormError(null);
    setNotice(null);
    setUnconfirmedEmail(false);
  }

  async function handleSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setNotice(null);
    setUnconfirmedEmail(false);

    const trimmedEmail = email.trim();
    const errors: { email?: string; password?: string } = {};

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError) {
        if (signInError.message.toLowerCase().includes('email not confirmed')) {
          setUnconfirmedEmail(true);
          setFormError(
            'Your email is not confirmed yet. Check your inbox for the verification link or resend it below.'
          );
        } else {
          setFormError(signInError.message);
        }
        setLoading(false);
        return;
      }

      const preferredTheme = data.user?.user_metadata?.preferences?.theme;
      if (preferredTheme === 'dark' || preferredTheme === 'light') {
        setTheme(preferredTheme);
      }

      toast.success('Signed in', 'Welcome back to Track The Trade.');
      const targetPath = getSafeRedirectPath(redirectedFrom, '/dashboard');
      router.push(targetPath);
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please check your configuration and try again.'
      );
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldErrors({ email: 'Enter your email address first.' });
      return;
    }

    setResending(true);
    setFormError(null);
    setNotice(null);

    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: trimmedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (resendError) {
        setFormError(resendError.message);
      } else {
        const msg = `Confirmation email resent to ${trimmedEmail}. Please check your inbox and spam folder.`;
        setNotice(msg);
        setUnconfirmedEmail(false);
        toast.info('Verification email sent', `Check ${trimmedEmail} for your link.`);
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Failed to resend confirmation email.'
      );
    } finally {
      setResending(false);
    }
  }

  async function handleForgotPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldErrors({ email: 'Enter the email address for your account.' });
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setFieldErrors({ email: 'Enter a valid email address.' });
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        '/login?recovery=1'
      )}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        trimmedEmail,
        { redirectTo }
      );

      if (resetError) {
        setFormError(resetError.message);
        setLoading(false);
        return;
      }

      setNotice(
        `If an account exists for ${trimmedEmail}, a password reset link has been sent. Open the link in your email to set a new password.`
      );
      toast.success('Reset email sent', 'Check your inbox for the recovery link.');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoveryPasswordUpdate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setNotice(null);

    const errors: { newPassword?: string; confirmPassword?: string } = {};
    if (newPassword.length < 6) {
      errors.newPassword = 'New password must be at least 6 characters long.';
    }
    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your new password.';
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setFormError(updateError.message);
        setLoading(false);
        return;
      }

      toast.success('Password updated', 'Your password has been reset.');
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to update password. Please request a new recovery link.'
      );
      setLoading(false);
    }
  }

  if (isRecoveryMode) {
    return (
      <>
        <div className="mb-6">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Set new password
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Choose a strong password to finish recovering your account.
          </p>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-3.5 py-3 text-sm text-[var(--status-loss)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        <form onSubmit={handleRecoveryPasswordUpdate} noValidate className="space-y-4">
          <Input
            id="new-password"
            label="New Password"
            type={showNewPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (fieldErrors.newPassword) {
                setFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
              }
            }}
            placeholder="Minimum 6 characters"
            leftIcon={<Lock className="h-4 w-4" />}
            error={fieldErrors.newPassword}
            rightElement={
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {showNewPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />

          <Input
            id="confirm-new-password"
            label="Confirm New Password"
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
            placeholder="Re-enter your new password"
            leftIcon={<Lock className="h-4 w-4" />}
            error={fieldErrors.confirmPassword}
            rightElement={
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs space-y-1.5">
            <p className="font-medium text-[var(--text-secondary)]">
              Password guidelines
            </p>
            <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              <RequirementItem met={recoveryChecks.hasMin6} label="6+ chars (required)" />
              <RequirementItem met={recoveryChecks.hasRec8} label="8+ chars (recommended)" />
              <RequirementItem
                met={recoveryChecks.hasUpper && recoveryChecks.hasLower}
                label="Upper & lowercase"
              />
              <RequirementItem met={recoveryChecks.matches} label="Passwords match" />
            </ul>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            rightIcon={<ArrowRight className="h-4 w-4" />}
            className="w-full"
          >
            {loading ? 'Updating Password...' : 'Save New Password'}
          </Button>
        </form>

        <div className="mt-5 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </>
    );
  }

  if (mode === 'forgot') {
    return (
      <>
        <div className="mb-6">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Enter your account email and we&apos;ll send you a secure recovery link.
          </p>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-3.5 py-3 text-sm text-[var(--status-loss)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-[var(--status-profit)]/35 bg-[var(--status-profit-bg)] px-3.5 py-3 text-sm text-[var(--status-profit)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleForgotPassword} noValidate className="space-y-4">
          <Input
            id="recovery-email"
            label="Email Address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
            placeholder="trader@example.com"
            leftIcon={<Mail className="h-4 w-4" />}
            error={fieldErrors.email}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            rightIcon={<ArrowRight className="h-4 w-4" />}
            className="w-full"
          >
            {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
          </Button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">
          Sign in to your journal
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Track every execution, rule audit, and P&amp;L metric.
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="mb-5 space-y-2 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-3.5 py-3 text-sm text-[var(--status-loss)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
          {unconfirmedEmail && (
            <button
              type="button"
              disabled={resending}
              onClick={handleResendConfirmation}
              className="ml-6 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer disabled:opacity-60"
            >
              {resending ? 'Resending confirmation...' : 'Resend confirmation email'}
            </button>
          )}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[var(--status-profit)]/35 bg-[var(--status-profit-bg)] px-3.5 py-3 text-sm text-[var(--status-profit)]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={handleSignIn} noValidate className="space-y-4">
        <Input
          id="email"
          label="Email Address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
          placeholder="trader@example.com"
          leftIcon={<Mail className="h-4 w-4" />}
          error={fieldErrors.email}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="password"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className="text-xs font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors cursor-pointer"
            >
              Forgot password?
            </button>
          </div>
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
            placeholder="••••••••"
            leftIcon={<Lock className="h-4 w-4" />}
            error={fieldErrors.password}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={loading}
          rightIcon={<ArrowRight className="h-4 w-4" />}
          className="mt-2 w-full"
        >
          {loading ? 'Authenticating...' : 'Sign In'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-[var(--text-secondary)]">
        New to Track The Trade?{' '}
        <Link
          href="/signup"
          className="font-semibold text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors"
        >
          Create an account
        </Link>
      </p>
    </>
  );
}

function RequirementItem({ met, label }: { met: boolean; label: string }) {
  return (
    <li
      className={`flex items-center gap-1.5 ${
        met ? 'text-[var(--status-profit)]' : 'text-[var(--text-muted)]'
      }`}
    >
      <span
        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          met
            ? 'border-[var(--status-profit)]/40 bg-[var(--status-profit-bg)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
        }`}
      >
        {met && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
      </span>
      <span>{label}</span>
    </li>
  );
}

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense
        fallback={
          <div className="space-y-4 py-6 text-center text-sm text-[var(--text-secondary)]">
            Loading sign-in form...
          </div>
        }
      >
        <LoginFormContent />
      </Suspense>
    </AuthShell>
  );
}
