import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({
      ok: true,
      mode: 'live_fallback',
      message:
        'SUPABASE_SERVICE_ROLE_KEY is not configured; live feed items are automatically filtered in memory.',
      deleted_events: 0,
      deleted_snapshots: 0,
    });
  }

  const client = createClient(supabaseUrl, serviceKey);
  const { data, error } = await client.rpc('purge_expired_macro_data');
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    mode: 'supabase',
    ...(typeof data === 'object' && data !== null ? data : {}),
  });
}
