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
        <h1 className="text-2xl font-bold tracking-tight text-[#F3F5F4]">
          Settings &amp; Profile
        </h1>
        <p className="text-sm text-[#A3ADAC] mt-1">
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
      <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A3ADAC] mb-4">
          Profile Picture
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative h-20 w-20 shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName || 'Trader avatar'}
                className="h-20 w-20 rounded-full object-cover border-2 border-[#1A4040] bg-[#172222]"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#1A4040] bg-[#172222] text-xl font-bold text-[#EDCB5C]">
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
              className="inline-flex items-center gap-2 rounded-xl border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 disabled:opacity-60 px-4 py-2 text-sm font-medium text-[#F3F5F4] transition cursor-pointer"
            >
              <Camera className="h-4 w-4 text-[#EDCB5C]" />
              {uploadingAvatar ? 'Uploading...' : 'Upload New Photo'}
            </button>
            <p className="text-xs text-[#697776]">
              Accepted formats: JPG, PNG, WebP. Maximum file size: 2MB.
            </p>
          </div>
        </div>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-6 space-y-5"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A3ADAC]">
          Trader Preferences
        </h2>

        <div>
          <label
            htmlFor="profile-display-name"
            className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
          >
            Display Name
          </label>
          <div className="relative">
            <User className="h-4 w-4 text-[#697776] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="profile-display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your trader name"
              className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] pl-10 pr-4 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:outline-none focus:border-[#EDCB5C]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-2">
            Default Currency
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDefaultCurrency('USD')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold transition cursor-pointer ${
                defaultCurrency === 'USD'
                  ? 'border-[#EDCB5C] bg-[#172222] text-[#EDCB5C]'
                  : 'border-[#1A4040] bg-[#090D0E] text-[#A3ADAC] hover:text-[#F3F5F4]'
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
                  ? 'border-[#EDCB5C] bg-[#172222] text-[#EDCB5C]'
                  : 'border-[#1A4040] bg-[#090D0E] text-[#A3ADAC] hover:text-[#F3F5F4]'
              }`}
            >
              <IndianRupee className="h-4 w-4" />
              INR (₹)
            </button>
          </div>
        </div>

        <div className="pt-2 flex justify-end border-t border-[#1A4040]/70">
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-[#090D0E] transition cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
