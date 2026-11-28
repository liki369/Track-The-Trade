import { createClient } from '@/lib/supabase/server';
import LandingPage from '@/components/LandingPage';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let isAuthenticated = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);
  } catch {
    // Missing env vars or unauthenticated; render public landing page
  }

  return <LandingPage isAuthenticated={isAuthenticated} />;
}
