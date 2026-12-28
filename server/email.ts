import { Resend } from 'resend';

const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
const defaultFrom = process.env.EMAIL_FROM?.trim() || 'Nexora fin-calculator <noreply@nexorafinancial.app>';

const resendClient = resendApiKey ? new Resend(resendApiKey) : null;

export function isEmailConfigured(): boolean {
  return Boolean(resendClient && process.env.EMAIL_FROM?.trim());
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildNexoraEmailHtml(params: {
  title: string;
  greeting: string;
  paragraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safeGreeting = escapeHtml(params.greeting);
  const bodyHtml = params.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:#D6DFDA;font-size:15px;line-height:1.6;">${escapeHtml(p)}</p>`
    )
    .join('');

  const validCtaUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl) ? escapeHtml(params.ctaUrl) : null;

  const ctaHtml =
    params.ctaLabel && validCtaUrl
      ? `<div style="margin:24px 0;">
          <a href="${validCtaUrl}" style="display:inline-block;background:#00C982;color:#080C0A;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>`
      : '';

  const footer = escapeHtml(
    params.footerNote ||
      'You received this email because you have an account with Nexora fin-calculator. Smarter money. Better decisions.'
  );

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#080C0A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#080C0A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#101713;border:1px solid #24342B;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #24342B;background:#080C0A;">
              <span style="display:inline-block;font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#F5F7F5;">NEXORA</span>
              <span style="display:inline-block;margin-left:8px;font-size:11px;font-weight:600;letter-spacing:0.16em;color:#00C982;">FINTECH</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px;color:#F5F7F5;font-size:22px;font-weight:700;letter-spacing:-0.02em;">${safeTitle}</h1>
              <p style="margin:0 0 16px;color:#00C982;font-size:14px;font-weight:600;">${safeGreeting}</p>
              ${bodyHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid #24342B;background:#0C120F;">
              <p style="margin:0;color:#98A69E;font-size:12px;line-height:1.5;">${footer}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export type NexoraEmailKind =
  | 'welcome'
  | 'email-verification'
  | 'password-reset'
  | 'security-alert'
  | 'account-update';

export interface SendEmailResult {
  sent: boolean;
  configured: boolean;
  id?: string;
  error?: string;
}

export async function sendNexoraEmail(params: {
  to: string;
  kind: NexoraEmailKind;
  fullName?: string;
  actionUrl?: string;
  detailText?: string;
}): Promise<SendEmailResult> {
  if (!resendClient || !process.env.EMAIL_FROM?.trim()) {
    return {
      sent: false,
      configured: false,
      error: 'Resend email delivery is not configured yet (set RESEND_API_KEY and EMAIL_FROM).',
    };
  }

  const name = (params.fullName || 'there').trim().slice(0, 80);
  const appUrl = process.env.APP_URL?.trim() || 'https://nexorafinancial.app';

  let subject = 'Update from Nexora fin-calculator';
  let title = 'Account Update';
  let paragraphs: string[] = [];
  let ctaLabel: string | undefined;
  let ctaUrl: string | undefined;

  switch (params.kind) {
    case 'welcome':
      subject = 'Welcome to Nexora fin-calculator';
      title = 'Welcome to Nexora fin-calculator';
      paragraphs = [
        'Your account is ready. Use Calculate Money to plan cash flow and savings, Find Discounts to compare verified products within your budget, and Investment Ideas to research assets with clear risk boundaries.',
        'All private financial preferences remain strictly isolated to your authenticated profile.',
      ];
      ctaLabel = 'Open Nexora Workspace';
      ctaUrl = appUrl;
      break;
    case 'email-verification':
      subject = 'Verify your email — Nexora fin-calculator';
      title = 'Verify Your Email Address';
      paragraphs = [
        'Please verify your email address to enable secure cloud syncing across all your devices.',
        'If you did not create a Nexora fin-calculator account, you can safely ignore this message.',
      ];
      ctaLabel = 'Verify Email';
      ctaUrl = params.actionUrl || appUrl;
      break;
    case 'password-reset':
      subject = 'Reset your password — Nexora fin-calculator';
      title = 'Password Reset Request';
      paragraphs = [
        'We received a request to reset the password for your Nexora fin-calculator account.',
        'This link expires shortly. If you did not request a reset, your account remains secure and no changes have been made.',
      ];
      ctaLabel = 'Reset Password';
      ctaUrl = params.actionUrl || appUrl;
      break;
    case 'security-alert':
      subject = 'Security notice — Nexora fin-calculator';
      title = 'New Account Security Activity';
      paragraphs = [
        params.detailText || 'A sensitive account or security change was recorded on your Nexora fin-calculator account.',
        'If this was not you, change your password immediately and review your connected sessions.',
      ];
      ctaLabel = 'Review Account';
      ctaUrl = appUrl;
      break;
    case 'account-update':
      subject = 'Account update — Nexora fin-calculator';
      title = 'Your Account Details Were Updated';
      paragraphs = [
        params.detailText || 'Your Nexora fin-calculator profile preferences have been updated successfully.',
      ];
      ctaLabel = 'View Profile';
      ctaUrl = appUrl;
      break;
  }

  const html = buildNexoraEmailHtml({
    title,
    greeting: `Hello ${name},`,
    paragraphs,
    ctaLabel,
    ctaUrl,
  });

  try {
    const result = await resendClient.emails.send({
      from: defaultFrom,
      to: [params.to],
      subject,
      html,
    });
    if (result.error) {
      return { sent: false, configured: true, error: result.error.message };
    }
    return { sent: true, configured: true, id: result.data?.id };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Failed to send email.',
    };
  }
}
