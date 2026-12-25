import { NextRequest, NextResponse } from 'next/server';
import {
  AssetApiError,
  SYMBOL_REGEX,
  fetchYahooAssetPayload,
  loadLocalXauusdPayload,
} from '@/lib/assets/server';

export async function GET(request: NextRequest) {
  try {
    const rawSym = (request.nextUrl.searchParams.get('symbol') || 'XAUUSD')
      .trim()
      .toUpperCase();
    if (!SYMBOL_REGEX.test(rawSym)) {
      return NextResponse.json({ error: 'Invalid symbol format.' }, { status: 400 });
    }

    if (rawSym === 'XAUUSD' || rawSym === 'XAU/USD') {
      return NextResponse.json(loadLocalXauusdPayload(), {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

    const payload = await fetchYahooAssetPayload(rawSym);
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
      },
    });
  } catch (err) {
    if (err instanceof AssetApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load asset data.' },
      { status: 500 }
    );
  }
}
