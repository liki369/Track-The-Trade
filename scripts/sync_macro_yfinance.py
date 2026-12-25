"""
Sync macroeconomic benchmarks, news feeds, and high-volatility alerts using
ranaroussi/yfinance into the separate Supabase macro tables, and automatically
delete outdated records (expires_at < now()).

Environment variables required:
  NEXT_PUBLIC_SUPABASE_URL   - Supabase project URL
  SUPABASE_SERVICE_ROLE_KEY  - Supabase service role key (server/cron only)

Usage:
  pip install -r scripts/requirements.txt
  python scripts/sync_macro_yfinance.py
"""

from __future__ import annotations

import hashlib
import os
from datetime import datetime, timedelta, timezone
from typing import Any

import requests
import yfinance as yf

BENCHMARKS: list[dict[str, str]] = [
    {"symbol": "DX-Y.NYB", "name": "US Dollar Index (DXY)", "category": "fx"},
    {"symbol": "^TNX", "name": "US 10Y Treasury Yield", "category": "rates"},
    {"symbol": "^VIX", "name": "CBOE Volatility Index (VIX)", "category": "volatility"},
    {"symbol": "GC=F", "name": "Gold Futures (COMEX)", "category": "commodities"},
    {"symbol": "SI=F", "name": "Silver Futures (COMEX)", "category": "commodities"},
    {"symbol": "^GSPC", "name": "S&P 500 Index", "category": "indices"},
    {"symbol": "CL=F", "name": "WTI Crude Oil Futures", "category": "commodities"},
    {"symbol": "EURUSD=X", "name": "EUR / USD Spot", "category": "fx"},
]

NEWS_TTL_HOURS = 48
SNAPSHOT_TTL_HOURS = 24
ALERT_MOVE_THRESHOLD_PCT = 2.0


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def supabase_headers(service_key: str) -> dict[str, str]:
    return {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
    }


def purge_outdated(supabase_url: str, service_key: str) -> dict[str, Any]:
    resp = requests.post(
        f"{supabase_url}/rest/v1/rpc/purge_expired_macro_data",
        headers=supabase_headers(service_key),
        json={},
        timeout=15,
    )
    resp.raise_for_status()
    return resp.json()


def upsert_rows(
    supabase_url: str, service_key: str, table: str, rows: list[dict[str, Any]]
) -> None:
    if not rows:
        return
    resp = requests.post(
        f"{supabase_url}/rest/v1/{table}",
        headers=supabase_headers(service_key),
        json=rows,
        timeout=20,
    )
    resp.raise_for_status()


def stable_id(prefix: str, raw: str) -> str:
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
    return f"{prefix}_{digest}"


def main() -> None:
    supabase_url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not supabase_url or not service_key:
        raise SystemExit(
            "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
        )

    now = utc_now()
    symbols = [b["symbol"] for b in BENCHMARKS]
    tickers = yf.Tickers(" ".join(symbols))

    snapshots: list[dict[str, Any]] = []
    events: list[dict[str, Any]] = []

    for meta in BENCHMARKS:
        sym = meta["symbol"]
        ticker = tickers.tickers.get(sym)
        if ticker is None:
            continue

        try:
            hist = ticker.history(period="5d", interval="1d")
            if hist is None or hist.empty:
                continue
            closes = hist["Close"].dropna()
            if closes.empty:
                continue
            price = float(closes.iloc[-1])
            prev_close = float(closes.iloc[-2]) if len(closes) >= 2 else price
            change_pct = ((price - prev_close) / prev_close * 100.0) if prev_close else 0.0

            snapshots.append(
                {
                    "symbol": sym,
                    "name": meta["name"],
                    "category": meta["category"],
                    "price": round(price, 4),
                    "previous_close": round(prev_close, 4),
                    "change_pct": round(change_pct, 2),
                    "currency": "USD",
                    "source": "yfinance (Yahoo Finance)",
                    "updated_at": now.isoformat(),
                    "expires_at": (now + timedelta(hours=SNAPSHOT_TTL_HOURS)).isoformat(),
                }
            )

            # Generate an automated volatility alert when a benchmark moves strongly
            if abs(change_pct) >= ALERT_MOVE_THRESHOLD_PCT:
                direction = "surged" if change_pct > 0 else "dropped"
                impact = "high" if abs(change_pct) >= 3.5 else "medium"
                events.append(
                    {
                        "id": stable_id("alert", f"{sym}:{now.strftime('%Y-%m-%d')}"),
                        "symbol": sym,
                        "title": f"{meta['name']} {direction} {abs(change_pct):.2f}%",
                        "category": meta["category"],
                        "impact": impact,
                        "summary": f"Latest close {price:.4f} vs previous close {prev_close:.4f} ({change_pct:+.2f}%).",
                        "source": "yfinance (Yahoo Finance)",
                        "source_url": f"https://finance.yahoo.com/quote/{sym}",
                        "actual_value": f"{change_pct:+.2f}%",
                        "previous_value": f"{prev_close:.4f}",
                        "forecast_value": None,
                        "is_alert": True,
                        "event_at": now.isoformat(),
                        "expires_at": (now + timedelta(hours=24)).isoformat(),
                    }
                )
        except Exception as exc:
            print(f"[warn] snapshot failed for {sym}: {exc}")

        try:
            news_items = getattr(ticker, "news", None) or []
            for item in news_items[:4]:
                content = item.get("content") if isinstance(item, dict) else None
                title = (
                    (content or {}).get("title")
                    or (item.get("title") if isinstance(item, dict) else None)
                )
                if not title:
                    continue
                link = (
                    ((content or {}).get("canonicalUrl") or {}).get("url")
                    or (item.get("link") if isinstance(item, dict) else None)
                    or f"https://finance.yahoo.com/quote/{sym}"
                )
                summary = (content or {}).get("summary") or None
                events.append(
                    {
                        "id": stable_id("news", f"{sym}:{title}"),
                        "symbol": sym,
                        "title": str(title)[:240],
                        "category": "news",
                        "impact": "low",
                        "summary": str(summary)[:500] if summary else None,
                        "source": "yfinance (Yahoo Finance)",
                        "source_url": str(link),
                        "is_alert": False,
                        "event_at": now.isoformat(),
                        "expires_at": (now + timedelta(hours=NEWS_TTL_HOURS)).isoformat(),
                    }
                )
        except Exception as exc:
            print(f"[warn] news failed for {sym}: {exc}")

    # 1. Purge outdated records first
    purge_result = purge_outdated(supabase_url, service_key)
    print(f"[purge] {purge_result}")

    # 2. Upsert fresh snapshots and events/alerts
    upsert_rows(supabase_url, service_key, "macro_snapshots", snapshots)
    upsert_rows(supabase_url, service_key, "macro_events", events)
    print(f"[sync] upserted {len(snapshots)} snapshots and {len(events)} feed/alert items")


if __name__ == "__main__":
    main()
