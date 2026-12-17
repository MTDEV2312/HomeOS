import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

const supportPayloadSchema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().max(254).optional(),
  household: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  priority: z.string().trim().max(40).optional(),
  message: z
    .string()
    .trim()
    .min(1, 'El mensaje es obligatorio.')
    .max(5000, 'El mensaje no puede superar los 5000 caracteres.'),
});

const emailSchema = z.string().trim().email();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token || null;
}

export async function POST(request: Request) {
  try {
    const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
    const supabaseUrl = rawUrl.endsWith('/') ? rawUrl.slice(0, -1) : rawUrl;
    const supabaseKey = (
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      ''
    ).trim();

    if (!supabaseUrl || !supabaseKey) {
      console.error('[api/support] Supabase environment variables are missing');
      return NextResponse.json(
        { error: 'Configuración de autenticación incompleta en el servidor.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const accessToken = extractBearerToken(request.headers.get('authorization'));
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Debes iniciar sesión para enviar una consulta de soporte.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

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

    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return NextResponse.json(
        { error: 'Tu sesión expiró. Vuelve a iniciar sesión e intenta nuevamente.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Cuerpo de solicitud inválido.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = supportPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Datos de consulta inválidos.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
    const supportEmail = (
      process.env.SUPPORT_EMAIL ||
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL ||
      ''
    ).trim();
    const supportFromEmail = process.env.SUPPORT_FROM_EMAIL?.trim() || '';

    const missingConfig: string[] = [];
    if (!resendApiKey) missingConfig.push('RESEND_API_KEY');
    if (!supportEmail) missingConfig.push('SUPPORT_EMAIL');
    if (!supportFromEmail) missingConfig.push('SUPPORT_FROM_EMAIL');

    if (missingConfig.length > 0) {
      console.error('[api/support] Missing email configuration:', missingConfig.join(', '));
      return NextResponse.json(
        { error: 'El servicio de correo de soporte no está configurado en el servidor.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const userMetadata = (authData.user.user_metadata || {}) as Record<string, unknown>;
    const userName =
      (typeof userMetadata.name === 'string' && userMetadata.name.trim()) ||
      parsed.data.name ||
      authData.user.email?.split('@')[0] ||
      'Usuario';
    const userEmail = authData.user.email?.trim() || '';
    const replyTo = emailSchema.safeParse(userEmail).success ? userEmail : undefined;
    const category = parsed.data.category || 'General';
    const priority = parsed.data.priority ? parsed.data.priority.toUpperCase() : undefined;
    const household = parsed.data.household || 'Ninguno';
    const subject = priority
      ? `[HomeOS Soporte] ${category} - Prioridad: ${priority}`
      : `[HomeOS Soporte] ${category}`;

    const priorityLine = priority
      ? `<p><strong>Prioridad:</strong> ${escapeHtml(priority)}</p>`
      : '';

    const htmlContent = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #4f46e5; margin-top: 0;">Nueva Consulta de Soporte de HomeOS</h2>
        <p><strong>Usuario:</strong> ${escapeHtml(userName)} (${escapeHtml(userEmail || 'sin email')})</p>
        <p><strong>Hogar Activo:</strong> ${escapeHtml(household)}</p>
        <p><strong>Categoría:</strong> ${escapeHtml(category)}</p>
        ${priorityLine}
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-weight: bold; margin-bottom: 5px;">Mensaje:</p>
        <div style="background-color: #f8fafc; padding: 15px; border-radius: 6px; white-space: pre-wrap; font-size: 14px; line-height: 1.6; color: #334155;">
          ${escapeHtml(parsed.data.message)}
        </div>
      </div>
    `;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from: supportFromEmail,
        to: [supportEmail],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        html: htmlContent,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('[api/support] Resend API error:', { status: res.status, detail: errText });
      return NextResponse.json(
        { error: 'No se pudo enviar el correo de soporte. Intenta nuevamente más tarde.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const resendData = (await res.json().catch(() => null)) as { id?: string } | null;
    if (!resendData?.id) {
      console.error('[api/support] Resend returned unexpected response without email id');
      return NextResponse.json(
        { error: 'No se pudo confirmar el envío del correo de soporte.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, id: resendData.id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[api/support] Support route error:', err);
    return NextResponse.json(
      { error: 'Error interno al procesar la consulta de soporte.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
