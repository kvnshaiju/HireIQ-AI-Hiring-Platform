import nodemailer, { Transporter } from 'nodemailer';
import { logger } from './logger';

let transporter: Transporter | null = null;

async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = parseInt(process.env.SMTP_PORT ?? '587');

  // Only try real SMTP if all 3 values are set AND not placeholders
  const isConfigured =
    host && user && pass &&
    !user.includes('your_gmail') &&
    !pass.includes('your_16_char') &&
    user.includes('@');

  if (isConfigured) {
    try {
      const t = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        tls: { rejectUnauthorized: false },
      });
      await t.verify();
      transporter = t;
      logger.info('✅ Email: real SMTP connected', { host, user });
      return transporter;
    } catch (err) {
      logger.warn('⚠️ SMTP verify failed, using Ethereal instead', {
        error: (err as Error).message,
        hint: 'For Gmail: use an App Password, not your regular password',
      });
    }
  }

  return getFallbackTransporter();
}

let etherealCreds: { user: string; pass: string } | null = null;

async function getFallbackTransporter(): Promise<Transporter> {
  if (transporter) return transporter;

  if (!etherealCreds) {
    const testAccount = await nodemailer.createTestAccount();
    etherealCreds = { user: testAccount.user, pass: testAccount.pass };
    console.log('\n' + '─'.repeat(60));
    console.log('📧  ETHEREAL EMAIL (dev mode — no real emails sent)');
    console.log('─'.repeat(60));
    console.log(`   Login : https://ethereal.email/login`);
    console.log(`   User  : ${etherealCreds.user}`);
    console.log(`   Pass  : ${etherealCreds.pass}`);
    console.log('─'.repeat(60) + '\n');
    logger.info('📧 Ethereal test account created', { user: etherealCreds.user });
  }

  transporter = nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: etherealCreds,
  });

  return transporter;
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<void> {
  try {
    const t = await getTransporter();
    const from = process.env.EMAIL_FROM ?? 'HireIQ <noreply@hireiq.dev>';

    const info = await t.sendMail({
      from,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text ?? opts.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      logger.info(`📧 Email preview: ${previewUrl}`);
      console.log(`\n📧 VIEW EMAIL → ${previewUrl}\n`);
    } else {
      logger.info('📧 Email sent', { to: opts.to, subject: opts.subject });
    }
  } catch (err) {
    logger.error('❌ Email send failed', { error: err, to: opts.to });
  }
}

// ─── Shared layout wrapper ────────────────────────────────────────────────────
function layout(content: string, previewText = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>HireIQ</title>
  ${previewText ? `<span style="display:none;max-height:0;overflow:hidden;">${previewText}</span>` : ''}
</head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9;padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <!-- Logo bar -->
        <tr>
          <td style="padding-bottom:24px;text-align:center;">
            <div style="display:inline-flex;align-items:center;gap:8px;">
              <div style="width:32px;height:32px;background:#4F46E5;border-radius:8px;display:inline-block;text-align:center;line-height:32px;">
                <span style="color:white;font-weight:800;font-size:16px;">H</span>
              </div>
              <span style="font-size:20px;font-weight:700;color:#1E1B4B;">HireIQ</span>
            </div>
          </td>
        </tr>

        <!-- Card -->
        <tr>
          <td style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
            ${content}
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:24px 0;text-align:center;">
            <p style="margin:0;font-size:12px;color:#94A3B8;">
              © 2026 HireIQ · AI-Powered Hiring Platform<br>
              You received this email because you have an account on HireIQ.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function header(gradient: string, emoji: string, title: string): string {
  return `<div style="background:${gradient};padding:40px 40px 32px;text-align:center;">
    <div style="font-size:48px;margin-bottom:12px;">${emoji}</div>
    <h1 style="margin:0;color:white;font-size:24px;font-weight:700;line-height:1.3;">${title}</h1>
  </div>`;
}

function ctaButton(url: string, label: string, color = '#4F46E5'): string {
  return `<div style="text-align:center;margin:32px 0;">
    <a href="${url}" style="display:inline-block;background:${color};color:white;text-decoration:none;padding:16px 40px;border-radius:12px;font-weight:700;font-size:16px;letter-spacing:0.2px;">${label}</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#94A3B8;margin:0 0 8px;">
    Or copy: <a href="${url}" style="color:#4F46E5;word-break:break-all;">${url}</a>
  </p>`;
}

// ─── Email Templates ──────────────────────────────────────────────────────────

export function verifyEmailTemplate(opts: { name: string; verifyUrl: string }) {
  return {
    subject: 'Verify your HireIQ email address',
    html: layout(
      header('linear-gradient(135deg,#4F46E5,#7C3AED)', '✉️', 'Verify your email') +
      `<div style="padding:40px;">
        <p style="color:#374151;font-size:16px;margin:0 0 16px;">Hi <strong>${opts.name}</strong>,</p>
        <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 24px;">
          Welcome to HireIQ! Please verify your email address to activate your account and start using the platform.
        </p>
        ${ctaButton(opts.verifyUrl, 'Verify Email Address')}
        <div style="background:#FFF7ED;border:1px solid #FED7AA;border-radius:8px;padding:14px 16px;margin:24px 0 0;">
          <p style="margin:0;font-size:13px;color:#92400E;">⏰ This link expires in <strong>24 hours</strong>. If you didn't create an account, you can safely ignore this email.</p>
        </div>
      </div>`,
      'Verify your HireIQ email to get started'
    ),
  };
}

export function welcomeEmailTemplate(opts: { name: string; role: string; loginUrl: string }) {
  const isCandidate = opts.role === 'CANDIDATE';
  const tips = isCandidate
    ? ['Upload your resume for AI-powered matching', 'Browse and apply to open positions', 'Complete AI interviews from anywhere', 'Track all your applications in one place']
    : ['Post jobs and manage your pipeline', 'AI screens and ranks candidates automatically', 'Schedule AI interviews with one click', 'Get bias reports and analytics'];

  return {
    subject: `Welcome to HireIQ, ${opts.name.split(' ')[0]}! 🎉`,
    html: layout(
      header('linear-gradient(135deg,#059669,#0891B2)', '🎉', `Welcome to HireIQ!`) +
      `<div style="padding:40px;">
        <p style="color:#374151;font-size:16px;margin:0 0 16px;">Hi <strong>${opts.name}</strong>,</p>
        <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 24px;">
          Your account is verified and ready to go! Here's what you can do as a <strong>${opts.role.toLowerCase().replace('_', ' ')}</strong>:
        </p>
        <div style="background:#F0FDF4;border-radius:10px;padding:20px;margin:0 0 24px;">
          ${tips.map(t => `<div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px;">
            <span style="color:#059669;font-size:16px;flex-shrink:0;">✓</span>
            <span style="color:#374151;font-size:14px;">${t}</span>
          </div>`).join('')}
        </div>
        ${ctaButton(opts.loginUrl, isCandidate ? 'Go to My Portal →' : 'Go to Dashboard →', '#059669')}
      </div>`,
      `Your HireIQ account is ready!`
    ),
  };
}

export function passwordResetTemplate(opts: { name: string; resetUrl: string }) {
  return {
    subject: 'Reset your HireIQ password',
    html: layout(
      header('linear-gradient(135deg,#DC2626,#EA580C)', '🔐', 'Reset your password') +
      `<div style="padding:40px;">
        <p style="color:#374151;font-size:16px;margin:0 0 16px;">Hi <strong>${opts.name}</strong>,</p>
        <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 24px;">
          We received a request to reset your password. Click the button below to choose a new one.
        </p>
        ${ctaButton(opts.resetUrl, 'Reset My Password', '#DC2626')}
        <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;padding:14px 16px;margin:24px 0 0;">
          <p style="margin:0;font-size:13px;color:#991B1B;">⏰ This link expires in <strong>1 hour</strong>. If you didn't request a password reset, please ignore this email — your password won't change.</p>
        </div>
      </div>`,
      'Reset your HireIQ password'
    ),
  };
}

export function interviewInviteEmail(opts: {
  candidateName: string;
  jobTitle: string;
  companyName: string;
  interviewUrl: string;
  scheduledAt?: string;
  recruiterName: string;
}) {
  const scheduledText = opts.scheduledAt
    ? `<div style="background:#EFF6FF;border-left:3px solid #3B82F6;border-radius:6px;padding:12px 16px;margin:0 0 20px;">
        <p style="margin:0;font-size:14px;color:#1E40AF;">📅 <strong>Scheduled:</strong> ${new Date(opts.scheduledAt).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' })}</p>
      </div>` : '';

  return {
    subject: `Interview Invitation: ${opts.jobTitle} at ${opts.companyName}`,
    html: layout(
      header('linear-gradient(135deg,#4F46E5,#7C3AED)', '🎤', "You're invited to an AI Interview!") +
      `<div style="padding:40px;">
        <p style="color:#374151;font-size:16px;margin:0 0 16px;">Hi <strong>${opts.candidateName}</strong>,</p>
        <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
          <strong>${opts.recruiterName}</strong> from <strong>${opts.companyName}</strong> has invited you to complete an AI-powered interview for:
        </p>
        <div style="background:#F0F4FF;border-left:4px solid #4F46E5;border-radius:8px;padding:20px;margin:0 0 20px;">
          <p style="margin:0;font-size:18px;font-weight:700;color:#1E1B4B;">💼 ${opts.jobTitle}</p>
          <p style="margin:4px 0 0;font-size:14px;color:#6B7280;">${opts.companyName}</p>
        </div>
        ${scheduledText}
        <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:16px;margin:0 0 24px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#92400E;">📋 What to expect:</p>
          <ul style="margin:0;padding-left:18px;color:#92400E;font-size:13px;line-height:1.9;">
            <li>10–15 minute conversational AI interview</li>
            <li>Questions on experience, skills & problem-solving</li>
            <li>Take it anytime — no scheduling needed</li>
            <li>Fair, bias-free AI evaluation</li>
          </ul>
        </div>
        ${ctaButton(opts.interviewUrl, 'Start My AI Interview →')}
      </div>`,
      `You have an AI interview invitation for ${opts.jobTitle}`
    ),
  };
}

export function interviewCompleteEmail(opts: {
  recruiterName: string;
  candidateName: string;
  jobTitle: string;
  reviewUrl: string;
  overallScore?: number;
  recommendation?: string;
}) {
  const scoreColor = opts.overallScore
    ? opts.overallScore >= 75 ? '#059669' : opts.overallScore >= 50 ? '#D97706' : '#DC2626'
    : '#6B7280';

  const scoreBlock = opts.overallScore
    ? `<div style="background:#F9FAFB;border-radius:10px;padding:20px;margin:20px 0;text-align:center;">
        <p style="margin:0;font-size:13px;color:#6B7280;">Overall AI Score</p>
        <p style="margin:4px 0;font-size:40px;font-weight:800;color:${scoreColor};">${opts.overallScore}%</p>
        ${opts.recommendation ? `<p style="margin:0;font-size:14px;font-weight:600;color:${scoreColor};">${opts.recommendation.replace('_', ' ')}</p>` : ''}
      </div>` : '';

  return {
    subject: `Interview Complete: ${opts.candidateName} — ${opts.jobTitle}`,
    html: layout(
      header('linear-gradient(135deg,#059669,#0891B2)', '✅', 'Interview Completed') +
      `<div style="padding:40px;">
        <p style="color:#374151;font-size:16px;margin:0 0 16px;">Hi <strong>${opts.recruiterName}</strong>,</p>
        <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 16px;">
          <strong>${opts.candidateName}</strong> has completed their AI interview for <strong>${opts.jobTitle}</strong>.
        </p>
        ${scoreBlock}
        ${ctaButton(opts.reviewUrl, 'Review Full Evaluation →', '#059669')}
      </div>`,
      `${opts.candidateName} completed their interview`
    ),
  };
}
