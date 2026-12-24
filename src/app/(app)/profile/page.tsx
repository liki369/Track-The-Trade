'use client';

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  DollarSign,
  Eye,
  EyeOff,
  IndianRupee,
  Info,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Save,
  Shield,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  clearUserJournalData,
  updateProfile,
  uploadAvatar,
} from '@/lib/db/journal';
import { getInitials, validateAvatarFile } from '@/lib/trading';
import type {
  ChartTimeframe,
  Currency,
  TraderPreferences,
} from '@/types/journal';
import { clearJournalCache, useAppContext } from '@/components/AppProvider';
import { useTheme, type Theme } from '@/components/ThemeProvider';
import {
  Button,
  ConfirmDialog,
  Input,
  PageHeader,
  Select,
  useToast,
} from '@/components/ui';

type AppCtxWithPreferences = ReturnType<typeof useAppContext> & {
  preferences?: TraderPreferences;
  setPreferences?: Dispatch<SetStateAction<TraderPreferences>>;
};

const SESSIONS = [
  'New York',
  'London',
  'Asia / Tokyo',
  'London-NY Overlap',
  'Indian Market (NSE)',
  'All Sessions',
];

const TIMEFRAMES: Array<{ value: ChartTimeframe; label: string }> = [
  { value: 'day', label: 'Day (Hourly)' },
  { value: 'week', label: 'Week (7 Days)' },
  { value: 'month', label: 'Month (30 Days)' },
];

export default function ProfilePage() {
  const router = useRouter();
  const appCtx = useAppContext() as AppCtxWithPreferences;
  const { userId, userEmail, profile, setProfile } = appCtx;
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialPrefs = appCtx.preferences;

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [defaultCurrency, setDefaultCurrency] = useState<Currency>(
    profile?.default_currency ?? 'USD'
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile?.avatar_url ?? null
  );
  const [memberSince, setMemberSince] = useState<string | null>(
    profile?.created_at ?? null
  );

  // Persistent TraderPreferences
  const [prefTheme, setPrefTheme] = useState<Theme>(
    initialPrefs?.theme ?? theme
  );
  const [defaultRiskPct, setDefaultRiskPct] = useState<string>(
    initialPrefs?.defaultRiskPct !== undefined
      ? String(initialPrefs.defaultRiskPct)
      : '1'
  );
  const [preferredSession, setPreferredSession] = useState<string>(
    initialPrefs?.preferredSession ?? 'New York'
  );
  const [defaultTimeframe, setDefaultTimeframe] = useState<ChartTimeframe>(
    initialPrefs?.defaultTimeframe ?? 'month'
  );

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Account Security — Change Password
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Session & Delete Journal Data
  const [signingOut, setSigningOut] = useState<null | 'local' | 'global'>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingData, setDeletingData] = useState(false);

  // Hydrate auth user metadata (created_at & preferences) directly from Supabase Auth
  useEffect(() => {
    let active = true;
    async function loadAuthMetadata() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!active || !user) return;

        if (user.created_at) {
          setMemberSince((prev) => prev ?? user.created_at);
        }

        const metaPrefs = user.user_metadata?.preferences as
          | TraderPreferences
          | undefined;
        if (metaPrefs) {
          if (metaPrefs.theme === 'dark' || metaPrefs.theme === 'light') {
            setPrefTheme(metaPrefs.theme);
          }
          if (
            typeof metaPrefs.defaultRiskPct === 'number' &&
            Number.isFinite(metaPrefs.defaultRiskPct)
          ) {
            setDefaultRiskPct(String(metaPrefs.defaultRiskPct));
          }
          if (metaPrefs.preferredSession) {
            setPreferredSession(metaPrefs.preferredSession);
          }
          if (
            metaPrefs.defaultTimeframe === 'day' ||
            metaPrefs.defaultTimeframe === 'week' ||
            metaPrefs.defaultTimeframe === 'month'
          ) {
            setDefaultTimeframe(metaPrefs.defaultTimeframe);
          }
        }
      } catch {
        // Ignore transient auth metadata fetch error
      }
    }
    void loadAuthMetadata();
    return () => {
      active = false;
    };
  }, []);

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setProfileError(null);
    setProfileSuccess(null);

    const validation = validateAvatarFile(file);
    if (!validation.valid || !validation.ext) {
      const msg = validation.error || 'Invalid file.';
      setProfileError(msg);
      toast.error('Invalid avatar file', msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploadingAvatar(true);
    try {
      const supabase = createClient();
      const { publicUrl, profile: nextProfile } = await uploadAvatar(
        supabase,
        userId,
        file,
        validation.ext,
        {
          display_name:
            displayName.trim() || profile?.display_name || 'Trader',
          default_currency: defaultCurrency,
        }
      );

      setAvatarUrl(publicUrl);
      setProfile(nextProfile);
      setProfileSuccess('Profile picture updated.');
      toast.success('Avatar updated', 'Your profile picture has been saved.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload avatar.';
      setProfileError(msg);
      toast.error('Upload failed', msg);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleThemeChoice(next: Theme) {
    setPrefTheme(next);
    setTheme(next);
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setProfileError('Display Name cannot be empty.');
      return;
    }

    const parsedRisk = Number(defaultRiskPct);
    if (!Number.isFinite(parsedRisk) || parsedRisk <= 0 || parsedRisk > 100) {
      setProfileError('Default Risk % must be between 0.01 and 100.');
      return;
    }

    const nextPreferences: TraderPreferences = {
      theme: prefTheme,
      defaultRiskPct: Math.round(parsedRisk * 100) / 100,
      preferredSession,
      defaultTimeframe,
    };

    setSavingProfile(true);
    try {
      const supabase = createClient();
      const updated = await updateProfile(supabase, userId, {
        display_name: trimmedName,
        default_currency: defaultCurrency,
        avatar_url: avatarUrl,
      });

      const { error: metaError } = await supabase.auth.updateUser({
        data: {
          display_name: trimmedName,
          preferences: nextPreferences,
        },
      });

      if (metaError) {
        throw new Error(metaError.message);
      }

      setProfile(updated);
      setTheme(prefTheme);
      appCtx.setPreferences?.(nextPreferences);
      setProfileSuccess('Profile and trading preferences saved.');
      toast.success(
        'Settings saved',
        'Your profile, currency, theme, and trading preferences have been updated.'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to save profile settings.';
      setProfileError(msg);
      toast.error('Save failed', msg);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const supabase = createClient();
      const { error: pwError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (pwError) {
        throw new Error(pwError.message);
      }
      setNewPassword('');
      setConfirmPassword('');
      toast.success(
        'Password updated',
        'Your account password has been changed.'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to update password.';
      setPasswordError(msg);
      toast.error('Password update failed', msg);
    } finally {
      setUpdatingPassword(false);
    }
  }

  async function handleSignOut(scope: 'local' | 'global') {
    setSigningOut(scope);
    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut(
        scope === 'global' ? { scope: 'global' } : undefined
      );
      if (signOutError) {
        throw new Error(signOutError.message);
      }
      clearJournalCache(userId);
      toast.info(
        scope === 'global'
          ? 'Signed out of all devices'
          : 'Signed out',
        'Your session has been closed.'
      );
      router.push('/login');
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to sign out cleanly.';
      toast.error('Sign out failed', msg);
    } finally {
      setSigningOut(null);
    }
  }

  async function handleDeleteJournalData() {
    setDeletingData(true);
    try {
      const supabase = createClient();
      await clearUserJournalData(supabase, userId);
      await supabase.auth.signOut();
      clearJournalCache(userId);
      setDeleteDialogOpen(false);
      toast.success(
        'Journal data deleted',
        'All trades, strategies, and uploaded avatars have been permanently removed.'
      );
      router.push('/');
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to delete journal data.';
      toast.error('Deletion failed', msg);
    } finally {
      setDeletingData(false);
    }
  }

  const initials = getInitials(displayName, userEmail);
  const memberSinceLabel = memberSince
    ? new Date(memberSince).toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        title="Settings & Profile"
        subtitle="Manage your trader identity, persistent preferences, account security, and journal data."
      />

      {profileError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-4 py-3 text-sm text-[var(--status-loss)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{profileError}</span>
        </div>
      )}

      {profileSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--status-profit)]/35 bg-[var(--status-profit-bg)] px-4 py-3 text-sm text-[var(--status-profit)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{profileSuccess}</span>
        </div>
      )}

      {/* Personal Profile & Avatar Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Personal Profile
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Member since {memberSinceLabel}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative h-20 w-20 shrink-0">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={displayName || 'Trader avatar'}
                width={80}
                height={80}
                className="h-20 w-20 rounded-full object-cover border-2 border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xl font-bold text-[var(--accent-primary)]">
                {initials}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleAvatarChange}
              className="hidden"
              id="avatar-upload-input"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={
                <Camera
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
              }
            >
              {uploadingAvatar ? 'Uploading...' : 'Upload New Photo'}
            </Button>
            <p className="text-xs text-[var(--text-muted)]">
              Accepted formats: JPG, PNG, WebP. Maximum file size: 2MB.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)]">
          <Input
            id="profile-email"
            label="Account Email"
            type="email"
            value={userEmail ?? ''}
            readOnly
            disabled
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
            helperText="Managed by Supabase Auth"
          />
          <Input
            id="profile-member-since"
            label="Member Since"
            type="text"
            value={memberSinceLabel}
            readOnly
            disabled
            leftIcon={<Calendar className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </section>

      {/* Persistent Preferences Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5"
      >
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Trader Preferences
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            All preferences below persist across sessions and devices.
          </p>
        </div>

        <Input
          id="profile-display-name"
          label="Display Name"
          type="text"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your trader name"
          leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Default P&L Currency */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Default P&amp;L Currency
            </span>
            <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Default currency">
              <button
                type="button"
                aria-pressed={defaultCurrency === 'USD'}
                onClick={() => setDefaultCurrency('USD')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  defaultCurrency === 'USD'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <DollarSign className="h-4 w-4" aria-hidden="true" />
                USD ($)
              </button>
              <button
                type="button"
                aria-pressed={defaultCurrency === 'INR'}
                onClick={() => setDefaultCurrency('INR')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  defaultCurrency === 'INR'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IndianRupee className="h-4 w-4" aria-hidden="true" />
                INR (₹)
              </button>
            </div>
          </div>

          {/* Theme Preference */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Application Theme
            </span>
            <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Theme preference">
              <button
                type="button"
                aria-pressed={prefTheme === 'dark'}
                onClick={() => handleThemeChoice('dark')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  prefTheme === 'dark'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Moon className="h-4 w-4" aria-hidden="true" />
                Dark
              </button>
              <button
                type="button"
                aria-pressed={prefTheme === 'light'}
                onClick={() => handleThemeChoice('light')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  prefTheme === 'light'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sun className="h-4 w-4" aria-hidden="true" />
                Light
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            id="pref-default-risk"
            label="Default Risk per Trade (%)"
            type="number"
            step="0.1"
            min="0.01"
            max="100"
            tabularNums
            value={defaultRiskPct}
            onChange={(e) => setDefaultRiskPct(e.target.value)}
            placeholder="1.0"
          />

          <Select
            id="pref-session"
            label="Preferred Trading Session"
            value={preferredSession}
            onChange={(e) => setPreferredSession(e.target.value)}
            options={SESSIONS.map((s) => ({ value: s, label: s }))}
          />

          <Select
            id="pref-timeframe"
            label="Default Chart Timeframe"
            value={defaultTimeframe}
            onChange={(e) =>
              setDefaultTimeframe(e.target.value as ChartTimeframe)
            }
            options={TIMEFRAMES}
          />
        </div>

        <div className="pt-3 flex justify-end border-t border-[var(--border-subtle)]">
          <Button
            type="submit"
            variant="primary"
            loading={savingProfile}
            leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>

      {/* Account Security */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-6">
        <div className="flex items-center gap-2">
          <Shield
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Account Security &amp; Sessions
          </h2>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Change Password
          </h3>

          {passwordError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-3.5 py-2.5 text-xs text-[var(--status-loss)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{passwordError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="new-password"
              label="New Password"
              type={showNewPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              autoComplete="new-password"
              leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowNewPassword((p) => !p)}
                  aria-label={
                    showNewPassword ? 'Hide new password' : 'Show new password'
                  }
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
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
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              autoComplete="new-password"
              leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((p) => !p)}
                  aria-label={
                    showConfirmPassword
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              loading={updatingPassword}
              disabled={!newPassword || !confirmPassword}
            >
              Update Password
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Session Management
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Close your current browser session or revoke all active sessions everywhere.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={signingOut === 'local'}
              disabled={signingOut !== null}
              onClick={() => void handleSignOut('local')}
              leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Sign Out This Device
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={signingOut === 'global'}
              disabled={signingOut !== null}
              onClick={() => void handleSignOut('global')}
              leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Sign Out All Devices
            </Button>
          </div>
        </div>
      </section>

      {/* Danger Zone — Delete Journal Data & Sign Out */}
      <section className="rounded-2xl border border-[var(--status-loss)]/35 bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--status-loss)]">
              Danger Zone
            </h2>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Delete Journal Data &amp; Sign Out
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Permanently deletes all your logged trades, saved strategies, and uploaded avatar files, then signs you out.
            </p>
          </div>

          <Button
            type="button"
            variant="danger"
            size="md"
            onClick={() => setDeleteDialogOpen(true)}
            leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
            className="shrink-0 self-start sm:self-center"
          >
            Delete Journal Data &amp; Sign Out
          </Button>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3 text-xs text-[var(--text-secondary)]">
          <Info
            className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <span>
            Under existing Supabase Row Level Security (RLS), all user-owned trades, strategies, and avatar storage objects are permanently deleted and your profile avatar reference is cleared. Removing the underlying authentication identity (<code>auth.users</code> / <code>public.profiles</code> row) requires a server-side admin operation or an owner-approved database RPC.
          </span>
        </div>
      </section>

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => {
          if (!deletingData) setDeleteDialogOpen(false);
        }}
        onConfirm={handleDeleteJournalData}
        title="Delete Journal Data & Sign Out"
        description="This will permanently delete all your trades, strategies, and uploaded avatar images from Track The Trade and sign you out. Type DELETE to confirm."
        confirmLabel="Delete Journal Data & Sign Out"
        variant="danger"
        requiredText="DELETE"
        loading={deletingData}
      />
    </div>
  );
}
