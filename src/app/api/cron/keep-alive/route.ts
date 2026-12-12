import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function isValidBearerToken(authHeader: string | null, secret: string): boolean {
  if (!authHeader) {
    return false;
  }

  const expected = `Bearer ${secret}`;
  const actualBuf = Buffer.from(authHeader, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Scheduled Vercel Cron endpoint (3x daily) that executes a real 1-row Postgres query
 * against `public.keep_alive` to prevent Supabase Free tier projects from pausing due to inactivity.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    console.error('[cron/keep-alive] CRON_SECRET is not configured');
    return NextResponse.json(
      { error: 'Server misconfiguration' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  if (!isValidBearerToken(request.headers.get('authorization'), cronSecret)) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const supabaseUrl = rawUrl.endsWith('/') ? rawUrl.slice(0, -1) : rawUrl;
  const supabaseKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !supabaseKey) {
    console.error('[cron/keep-alive] Supabase environment variables are missing');
    return NextResponse.json(
      { error: 'Server misconfiguration' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: 'no-store',
            signal: AbortSignal.timeout(10_000),
          }),
      },
    });

    const { data, error } = await supabase
      .from('keep_alive')
      .select('id, status, updated_at')
      .eq('id', 1)
      .limit(1);

    if (error || !data || data.length === 0) {
      console.error(
        '[cron/keep-alive] Supabase ping failed:',
        error?.code ?? 'empty_result'
      );
      return NextResponse.json(
        { ok: false },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, heartbeat: data[0].id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    console.error('[cron/keep-alive] Unexpected error during ping');
    return NextResponse.json(
      { ok: false },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
