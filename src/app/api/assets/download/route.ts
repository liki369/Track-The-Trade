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

    const payload =
      rawSym === 'XAUUSD' || rawSym === 'XAU/USD'
        ? loadLocalXauusdPayload()
        : await fetchYahooAssetPayload(rawSym);

    const headers = [
      'Date', 'Year', 'Month', 'Day', 'Weekday', 'Open', 'High', 'Low', 'Close',
      'Volume', 'Baseline20D', 'Surge_Ratio', 'Surge_Pct', 'Daily_Range',
      'Daily_Range_Pct', 'Daily_Change', 'Daily_Change_Pct', 'Up_Excursion',
      'Down_Excursion', 'Direction', 'Activity_Metric', 'Data_Source',
    ];
    const safeSource = `"${payload.source.replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...payload.rows.map((r) =>
        [
          r.date, r.year, r.month, r.day, r.weekday,
          r.open, r.high, r.low, r.close, r.volume,
          r.baselineVol20 ?? '', r.surgeRatio ?? '', r.surgePct ?? '',
          r.dailyRange, r.dailyRangePct, r.dailyChange, r.dailyChangePct,
          r.upExcursion, r.downExcursion, r.direction, payload.activityMetric, safeSource,
        ].join(',')
      ),
    ];
    const safeFile = payload.symbol.replace(/[^A-Za-z0-9_-]/g, '_').toLowerCase();

    return new NextResponse(lines.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeFile}_daily_volume_surge.csv"`,
      },
    });
  } catch (err) {
    if (err instanceof AssetApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate CSV.' },
      { status: 500 }
    );
  }
}
