import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  fetchProfile,
  fetchStrategies,
  fetchTrades,
} from '@/lib/db/journal';
import AppProvider from '@/components/AppProvider';
import type { Profile, Strategy, Trade, TraderPreferences } from '@/types/journal';

export const dynamic = 'force-dynamic';

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [fetchedProfile, initialStrategies, initialTrades] = await Promise.all([
    fetchProfile(supabase, user.id).catch(() => null),
    fetchStrategies(supabase, user.id).catch(() => [] as Strategy[]),
    fetchTrades(supabase, user.id).catch(() => [] as Trade[]),
  ]);

  const fallbackProfile: Profile = {
    id: user.id,
    display_name:
      (user.user_metadata?.display_name as string | undefined) ??
      user.email?.split('@')[0] ??
      'Trader',
    default_currency: 'USD',
    avatar_url: null,
  };

  const initialProfile = fetchedProfile ?? fallbackProfile;
  const initialPreferences =
    (user.user_metadata?.preferences as TraderPreferences | undefined) ?? {};

  return (
    <AppProvider
      userId={user.id}
      userEmail={user.email ?? null}
      initialProfile={initialProfile}
      initialStrategies={initialStrategies}
      initialTrades={initialTrades}
      initialPreferences={initialPreferences}
    >
      {children}
    </AppProvider>
  );
}
