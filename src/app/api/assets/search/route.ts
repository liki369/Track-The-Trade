import { NextRequest, NextResponse } from 'next/server';
import { SYMBOL_REGEX } from '@/lib/assets/server';

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') || '').trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }
  if (q.length > 60) {
    return NextResponse.json({ error: 'Search query too long.' }, { status: 400 });
  }

  const results: Array<{
    symbol: string;
    name: string;
    exchange: string;
    quoteType: string;
    source: string;
  }> = [];

  const ql = q.toLowerCase();
  if (/\b(xau|xauusd|gold|bullion|spot)\b/.test(ql)) {
    results.push({
      symbol: 'XAUUSD',
      name: 'Gold / US Dollar (Verified Spot Bid, 2016–2025)',
      exchange: 'OTC Interbank',
      quoteType: 'SPOT METAL',
      source: 'Dukascopy (Local Verified)',
    });
  }

  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        quotes?: Array<{
          symbol?: string;
          shortname?: string;
          longname?: string;
          exchDisp?: string;
          exchange?: string;
          typeDisp?: string;
          quoteType?: string;
        }>;
      };
      const seen = new Set(results.map((r) => r.symbol.toUpperCase()));
      for (const item of data.quotes ?? []) {
        if (!item.symbol || !SYMBOL_REGEX.test(item.symbol)) continue;
        const sym = item.symbol.toUpperCase();
        if (seen.has(sym)) continue;
        seen.add(sym);
        results.push({
          symbol: sym,
          name: item.longname || item.shortname || sym,
          exchange: item.exchDisp || item.exchange || 'Market',
          quoteType: item.typeDisp || item.quoteType || 'Asset',
          source: 'Yahoo Finance (Free)',
        });
      }
    }
  } catch (err) {
    console.error('[asset-search]', err instanceof Error ? err.message : String(err));
  }

  const resultsList = results.slice(0, 10);
  return NextResponse.json(
    { results: resultsList },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    }
  );
}
