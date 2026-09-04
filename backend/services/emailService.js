// Render blocks all outbound SMTP ports — use Brevo REST API via native fetch.
// Set BREVO_API_KEY (app.brevo.com → SMTP & API → API Keys).
// BREVO_SENDER_EMAIL must be verified in Brevo → Senders & IPs → Senders.
const BREVO_API_KEY    = process.env.BREVO_API_KEY;
const SENDER_NAME      = 'SafeRoute';
const SENDER_EMAIL     = process.env.BREVO_SENDER_EMAIL || 'daviddage438@gmail.com';

const sendEmail = async ({ to, subject, html }) => {
  if (!BREVO_API_KEY) {
    console.log('\n-- EMAIL (no BREVO_API_KEY configured) --');
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log('-----------------------------------------\n');
    return;
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: SENDER_NAME, email: SENDER_EMAIL },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Brevo API error ${res.status}`);
  }
};

// ── Templates ──────────────────────────────────────────────────────────────────

const baseTemplate = (title, bodyHtml) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background: #f0f4f8; font-family: Inter, system-ui, sans-serif; }
    .wrapper { max-width: 560px; margin: 40px auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #06b6d4, #0ea5e9); padding: 32px 36px 28px; }
    .header-logo { display: flex; align-items: center; gap: 10px; }
    .header-logo span { color: #ffffff; font-size: 18px; font-weight: 800; letter-spacing: -0.4px; }
    .body { padding: 36px; }
    .body h1 { margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px; }
    .body p { margin: 0 0 16px; font-size: 15px; color: #475569; line-height: 1.65; }
    .btn { display: inline-block; margin: 24px 0 8px; padding: 14px 28px; background: linear-gradient(135deg, #06b6d4, #0ea5e9); color: #ffffff !important; font-size: 15px; font-weight: 700; text-decoration: none; border-radius: 10px; }
    .note { margin-top: 24px; padding: 16px; background: #f8fafc; border-radius: 10px; border-left: 3px solid #06b6d4; }
    .note p { margin: 0; font-size: 13px; color: #64748b; }
    .note code { font-family: monospace; font-size: 12px; word-break: break-all; color: #0f172a; }
    .footer { padding: 20px 36px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; }
    .footer p { margin: 0; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="header-logo">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5S13.38 11.5 12 11.5z" fill="white"/>
        </svg>
        <span>SafeRoute</span>
      </div>
    </div>
    <div class="body">
      ${bodyHtml}
    </div>
    <div class="footer">
      <p>You received this email because you have an account on SafeRoute. If you didn't request this, you can safely ignore it.</p>
    </div>
  </div>
</body>
</html>
`;

exports.sendVerificationEmail = async (email, firstName, verifyURL) => {
  const html = baseTemplate('Verify your email — SafeRoute', `
    <h1>Verify your email address</h1>
    <p>Hi ${firstName},</p>
    <p>Thanks for signing up for SafeRoute. To activate your account and start navigating safely, please verify your email address.</p>
    <a href="${verifyURL}" class="btn">Verify Email Address</a>
    <div class="note">
      <p>This link expires in <strong>24 hours</strong>. If the button doesn't work, copy and paste this URL:</p>
      <code>${verifyURL}</code>
    </div>
  `);
  await sendEmail({ to: email, subject: 'Verify your email — SafeRoute', html });
};

exports.sendCheckinExpiredAlert = async (contactEmail, contactName, userName, locationString) => {
  const html = baseTemplate('Safety alert — SafeRoute', `
    <h1>Safety check-in missed</h1>
    <p>Hi ${contactName},</p>
    <p><strong>${userName}</strong> set up a SafeRoute safety check-in and <strong>did not check in on time</strong>.</p>
    <p>Their last known location was: <strong>${locationString || 'Unknown'}</strong></p>
    <p>Please try to reach them directly. If you are unable to contact them and believe they may be in danger, contact emergency services immediately.</p>
    <div class="note">
      <p>This is an automated alert from SafeRoute. No action is needed if you have already confirmed they are safe.</p>
    </div>
  `);
  await sendEmail({ to: contactEmail, subject: `⚠️ Safety alert: ${userName} missed their check-in`, html });
};

exports.sendEmergencySOSEmail = async (contactEmail, contactName, userName, mapsUrl, options = {}) => {
  const live = options.live !== false;
  const html = baseTemplate('Emergency SOS — SafeRoute', `
    <h1>Emergency SOS alert</h1>
    <p>Hi ${contactName},</p>
    <p><strong>${userName}</strong> triggered a SafeRoute emergency SOS and needs help.</p>
    ${mapsUrl
      ? `<p>${live ? 'Follow their location on this map. It updates while SafeRoute is open on their phone. If the app is in the background you will see the last known pin.' : 'Last known location:'}</p>
    <a href="${mapsUrl}" class="btn">${live ? 'Open live location' : 'Open map'}</a>`
      : '<p>They did not include a map pin. Please call them or emergency services (Kenya: 999 or 112).</p>'}
    <div class="note">
      <p>If you cannot reach them, contact emergency services immediately (Kenya: 999 or 112).</p>
      ${mapsUrl ? `<p>Map link: <code>${mapsUrl}</code></p>` : ''}
      ${options.expiresAt ? `<p>This live link expires at ${options.expiresAt}.</p>` : ''}
    </div>
  `);
  await sendEmail({
    to: contactEmail,
    subject: `🚨 Emergency SOS: ${userName} needs help`,
    html,
  });
};

exports.sendCheckinLiveEmail = async (contactEmail, contactName, userName, mapsUrl, untilLabel) => {
  const html = baseTemplate('Safety check-in — SafeRoute', `
    <h1>${userName} started a safety check-in</h1>
    <p>Hi ${contactName},</p>
    <p><strong>${userName}</strong> is sharing a live safety session on SafeRoute until <strong>${untilLabel}</strong>.</p>
    <p>You can follow their location while they keep the app open. If they do not check in on time, you will get another alert.</p>
    ${mapsUrl ? `<a href="${mapsUrl}" class="btn">Open live location</a>` : ''}
    <div class="note">
      <p>If you already know they are safe, no action is needed.</p>
    </div>
  `);
  await sendEmail({
    to: contactEmail,
    subject: `📍 ${userName} started a SafeRoute check-in`,
    html,
  });
};

exports.sendLiveShareInviteEmail = async (to, firstName, sharerName, mapsUrl, kindLabel, hasAccount) => {
  const html = baseTemplate('Live location — SafeRoute', `
    <h1>${sharerName} is sharing a ${kindLabel}</h1>
    <p>Hi ${firstName},</p>
    <p>They invited you to follow their location for a limited time. The pin updates while SafeRoute is open on their phone.</p>
    <a href="${mapsUrl}" class="btn">Open live location</a>
    <div class="note">
      <p>${hasAccount ? 'If you have SafeRoute installed, you will also see their pin on your Home map.' : 'You do not need a SafeRoute account to open this map link.'}</p>
      <p>The share stops automatically when the timer ends or they tap stop.</p>
    </div>
  `);
  await sendEmail({
    to,
    subject: `📍 ${sharerName} is sharing their SafeRoute location`,
    html,
  });
};

exports.sendPasswordResetEmail = async (email, firstName, resetURL) => {
  const html = baseTemplate('Reset your password — SafeRoute', `
    <h1>Reset your password</h1>
    <p>Hi ${firstName},</p>
    <p>We received a request to reset your SafeRoute password. Click the button below to choose a new password.</p>
    <a href="${resetURL}" class="btn">Reset Password</a>
    <div class="note">
      <p>This link expires in <strong>1 hour</strong>. If you didn't request a password reset, no action is needed — your password remains unchanged.</p>
      <br/>
      <p>If the button doesn't work, copy and paste this URL:</p>
      <code>${resetURL}</code>
    </div>
  `);
  await sendEmail({ to: email, subject: 'Reset your password — SafeRoute', html });
};
