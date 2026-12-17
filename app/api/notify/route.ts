import { NextRequest, NextResponse } from 'next/server';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderEmailHtml(params: {
  subject: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
}): string {
  const safeSubject = escapeHtml(params.subject);
  const safeMessage = escapeHtml(params.message).replaceAll('\n', '<br />');
  const safeUrl =
    params.actionUrl && /^https?:\/\//i.test(params.actionUrl)
      ? escapeHtml(params.actionUrl)
      : '';
  const safeLabel = escapeHtml(params.actionLabel || 'Abrir en owiin.raw');

  return `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background-color:#2B010B;color:#FFE7EA;font-family:'Space Grotesk',Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#540012;border:1px solid #8F001A;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 32px;border-bottom:1px solid #8F001A;">
          <p style="margin:0;font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#FFE7EA;">owiin.raw</p>
          <p style="margin:4px 0 0;font-size:12px;color:#FF6B7A;">Imágenes que se quedan</p>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 32px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#FFE7EA;">${safeSubject}</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#FFE7EA;">${safeMessage}</p>
          ${
            safeUrl
              ? `<a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background-color:#D4193C;color:#FFE7EA;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">${safeLabel}</a>`
              : ''
          }
        </td>
      </tr>
      <tr>
        <td style="padding:18px 32px;background-color:#2B010B;font-size:12px;color:#FF6B7A;">
          owiin.raw · Plataforma privada de gestión fotográfica
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { to, subject, message, actionUrl, actionLabel } = body as {
      to?: string;
      subject?: string;
      message?: string;
      actionUrl?: string;
      actionLabel?: string;
    };

    if (!to || !subject || !message) {
      return NextResponse.json({ status: 'skipped', reason: 'Missing fields' }, { status: 400 });
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      return NextResponse.json({
        status: 'queued',
        provider: 'none',
        detail: 'RESEND_API_KEY not configured; notification stored in Firestore.',
      });
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || 'owiin.raw <hola@owiinraw.studio>',
        to: [to],
        subject,
        text: actionUrl ? `${message}\n\n${actionUrl}` : message,
        html: renderEmailHtml({ subject, message, actionUrl, actionLabel }),
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ status: 'queued', provider: 'resend-error' }, { status: 200 });
    }

    return NextResponse.json({ status: 'sent', provider: 'resend' });
  } catch {
    return NextResponse.json({ status: 'skipped' }, { status: 500 });
  }
}
