'use client';

import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  DollarSign,
  IndianRupee,
  Save,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { updateProfile, uploadAvatar } from '@/lib/db/journal';
import { getInitials, validateAvatarFile } from '@/lib/trading';
import type { Currency } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';

export default function ProfilePage() {
  const { userId, userEmail, profile, setProfile } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [defaultCurrency, setDefaultCurrency] = useState<Currency>(
    profile?.default_currency ?? 'USD'
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile?.avatar_url ?? null
  );

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(null);

    const validation = validateAvatarFile(file);
    if (!validation.valid || !validation.ext) {
      setError(validation.error || 'Invalid file.');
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
      setSuccess('Profile picture updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload avatar.'
      );
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Display Name cannot be empty.');
      return;
    }

    setSavingProfile(true);
    try {
      const supabase = createClient();
      const updated = await updateProfile(supabase, userId, {
        display_name: trimmedName,
        default_currency: defaultCurrency,
        avatar_url: avatarUrl,
      });

      setProfile(updated);
      setSuccess('Profile settings saved.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save profile settings.'
      );
    } finally {
      setSavingProfile(false);
    }
  }

  const initials = getInitials(displayName, userEmail);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">
          Profile &amp; Avatar Settings
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage your trader identity, profile picture, and default P&amp;L display currency.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{success}</span>
        </div>
      )}

      {/* Avatar Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-4">
          Profile Picture
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative h-20 w-20 shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName || 'Trader avatar'}
                className="h-20 w-20 rounded-full object-cover border-2 border-slate-700 bg-slate-800"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-slate-700 bg-emerald-500/15 text-xl font-bold text-emerald-300">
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
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 px-4 py-2 text-sm font-medium text-slate-100 transition cursor-pointer"
            >
              <Camera className="h-4 w-4 text-emerald-400" />
              {uploadingAvatar ? 'Uploading...' : 'Upload New Photo'}
            </button>
            <p className="text-xs text-slate-400">
              Accepted formats: JPG, PNG, WebP. Maximum file size: 2MB.
            </p>
          </div>
        </div>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Trader Preferences
        </h2>

        <div>
          <label
            htmlFor="profile-display-name"
            className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
          >
            Display Name
          </label>
          <div className="relative">
            <User className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="profile-display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your trader name"
              className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-10 pr-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-2">
            Default Currency
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDefaultCurrency('USD')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold transition cursor-pointer ${
                defaultCurrency === 'USD'
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <DollarSign className="h-4 w-4" />
              USD ($)
            </button>
            <button
              type="button"
              onClick={() => setDefaultCurrency('INR')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold transition cursor-pointer ${
                defaultCurrency === 'INR'
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <IndianRupee className="h-4 w-4" />
              INR (₹)
            </button>
          </div>
        </div>

        <div className="pt-2 flex justify-end border-t border-slate-800">
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-slate-950 transition cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
