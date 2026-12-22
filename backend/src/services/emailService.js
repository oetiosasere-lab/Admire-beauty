const { Resend } = require('resend');

let resendClient = null;

const getResendClient = () => {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return null;

  if (!resendClient) {
    resendClient = new Resend(apiKey);
  }
  return resendClient;
};

const getFromAddress = () =>
  (process.env.RESEND_FROM_EMAIL || 'Admire Beauty <onboarding@resend.dev>').trim();

const getOwnerEmail = () => {
  const explicitOwner = (process.env.OWNER_EMAIL || process.env.RESEND_TEST_EMAIL || '')
    .trim()
    .toLowerCase();
  if (explicitOwner) return explicitOwner;

  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (adminEmail && adminEmail !== 'admin@admirebeauty.com' && !adminEmail.endsWith('@example.com')) {
    return adminEmail;
  }

  return 'oetiosasere@gmail.com';
};

const getAdminPortalUrl = () => {
  const base = (
    process.env.FRONTEND_URL ||
    (process.env.CORS_ORIGIN || '').split(',')[0] ||
    'https://admire-beauty.vercel.app'
  )
    .trim()
    .replace(/\/+$/, '');
  return `${base}/admin`;
};

const escapeHtml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return 'TBD';
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const formatTimeRange = (startTime, endTime) => {
  const start = startTime ? String(startTime).slice(0, 5) : '';
  const end = endTime ? String(endTime).slice(0, 5) : '';
  if (start && end) return `${start} – ${end}`;
  return start || 'TBD';
};

const STATUS_STYLES = {
  gold: 'background-color:#F7EEDB;color:#7A561B;border:1px solid #E2C68B;',
  emerald: 'background-color:#E7F5EE;color:#145A38;border:1px solid #A7DEC2;',
  neutral: 'background-color:#F2EFEA;color:#5A4D45;border:1px solid #DCD4CA;',
  alert: 'background-color:#231815;color:#E7C88B;border:1px solid #C8A25F;',
};

const renderDetailRows = (rows) => {
  const visible = rows.filter(Boolean);
  const rowsHtml = visible
    .map((row, idx) => {
      const borderStyle = idx < visible.length - 1 ? 'border-bottom:1px solid #EFE3CE;' : '';
      const valueHtml = row.rawHtml ? row.rawHtml : escapeHtml(row.value);
      return `
        <tr>
          <td style="padding:10px 0;${borderStyle}font-family:Arial,sans-serif;font-size:12px;text-transform:uppercase;letter-spacing:0.8px;color:#7D6E65;width:38%;vertical-align:top;">
            ${escapeHtml(row.label)}
          </td>
          <td style="padding:10px 0 10px 12px;${borderStyle}font-family:Arial,sans-serif;font-size:13px;font-weight:600;color:#231815;text-align:right;vertical-align:top;">
            ${valueHtml}
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF6F0;border:1px solid #E5D5BC;border-radius:12px;padding:8px 18px;margin-bottom:20px;border-collapse:separate;">
      ${rowsHtml}
    </table>
  `;
};

const wrapEmailLayout = ({ eyebrow, heading, statusLabel, statusTone = 'gold', bodyHtml, footerNote }) => {
  const badgeStyle = STATUS_STYLES[statusTone] || STATUS_STYLES.gold;
  const badgeHtml = statusLabel
    ? `<div style="margin:0 0 16px;"><span style="display:inline-block;padding:5px 12px;border-radius:999px;font-family:Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;${badgeStyle}">${escapeHtml(statusLabel)}</span></div>`
    : '';

  return `
    <div style="background-color:#F6F0E6;padding:32px 14px;font-family:Georgia,'Times New Roman',serif;color:#231815;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5D5BC;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="background-color:#231815;padding:26px 28px;text-align:center;">
            <p style="margin:0;font-family:Arial,sans-serif;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#C8A25F;font-weight:700;">
              ${escapeHtml(eyebrow)}
            </p>
            <h1 style="margin:8px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:normal;letter-spacing:1px;color:#FAF6F0;">
              ADMIRE BEAUTY
            </h1>
          </td>
        </tr>
        <tr>
          <td style="padding:30px 28px 26px;">
            ${badgeHtml}
            <h2 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:23px;font-weight:normal;line-height:1.3;color:#231815;">
              ${escapeHtml(heading)}
            </h2>
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="background-color:#FAF6F0;padding:18px 28px;border-top:1px solid #EFE3CE;text-align:center;font-family:Arial,sans-serif;font-size:11px;line-height:1.5;color:#7D6E65;">
            ${escapeHtml(footerNote || 'Admire Beauty Studio • Bespoke Makeup Artistry')}
          </td>
        </tr>
      </table>
    </div>
  `;
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sendEmailSafely = async ({ to, from, subject, html, text, replyTo }) => {
  const resend = getResendClient();
  if (!resend) {
    console.info(`ℹ Resend email skipped (RESEND_API_KEY not set): "${subject}" -> ${to}`);
    return { skipped: true };
  }

  if (!to) {
    console.warn(`! Resend email skipped (missing recipient): "${subject}"`);
    return { skipped: true };
  }

  const payload = {
    from: from || getFromAddress(),
    to: Array.isArray(to) ? to : [to],
    subject,
    html,
    text,
  };
  if (replyTo) {
    payload.replyTo = replyTo;
  }

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { data, error } = await resend.emails.send(payload);
      if (error) {
        if (error.statusCode === 429 && attempt === 1) {
          console.warn(`! Resend rate limited on "${subject}", retrying in 1100ms...`);
          await delay(1100);
          continue;
        }
        console.warn(`! Resend API error for "${subject}" -> ${to}:`, error.message || error);
        return { success: false, error };
      }

      console.log(`✓ Resend email sent (${data?.id || 'ok'}): "${subject}" -> ${to}`);
      return { success: true, data };
    } catch (err) {
      if (attempt === 1 && err?.statusCode === 429) {
        await delay(1100);
        continue;
      }
      console.warn(`! Resend send failed for "${subject}" -> ${to}:`, err.message);
      return { success: false, error: err };
    }
  }

  return { success: false };
};

/**
 * Send confirmation email to the client AND new booking alert email to the admin/owner.
 */
const sendBookingSubmissionEmails = async (booking, serviceName) => {
  const safeService = serviceName || booking.services?.name || 'Makeup Session';
  const duration = booking.services?.duration;
  const ref = booking.booking_reference || booking.id;
  const displayDate = formatDisplayDate(booking.appointment_date);
  const displayTime = formatTimeRange(booking.start_time, booking.end_time);
  const notes = booking.message ? booking.message.trim() : '';
  const ownerEmail = getOwnerEmail();

  // 1. Customer Confirmation Email
  const clientDetailsHtml = renderDetailRows([
    { label: 'Booking Reference', value: ref },
    { label: 'Makeup Service', value: duration ? `${safeService} (${duration} mins)` : safeService },
    { label: 'Appointment Date', value: displayDate },
    { label: 'Appointment Time', value: displayTime },
    notes ? { label: 'Your Notes', value: notes } : null,
  ]);

  const clientHtml = wrapEmailLayout({
    eyebrow: 'Appointment Confirmation',
    heading: `Thank You, ${booking.full_name}`,
    statusLabel: 'Pending Studio Confirmation',
    statusTone: 'gold',
    bodyHtml: `
      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#5A4D45;margin:0 0 20px;">
        Your makeup session booking request has been received and reserved in our calendar. Below is a summary of your appointment details:
      </p>
      ${clientDetailsHtml}
      <div style="background-color:#FFFFFF;border-left:3px solid #C8A25F;padding:12px 16px;margin:0 0 18px;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#5A4D45;">
        <strong style="color:#231815;display:block;margin-bottom:4px;">What happens next?</strong>
        Our lead makeup artist reviews every booking to confirm prep and timing details. You will receive a confirmation email once your session is approved.
      </div>
      <p style="font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#7D6E65;margin:0;">
        Need to share inspiration photos or update your appointment details? Simply reply directly to this email.
      </p>
    `,
    footerNote: `Admire Beauty Studio • Reference ${ref}`,
  });

  const clientText = [
    `ADMIRE BEAUTY — BOOKING CONFIRMATION`,
    ``,
    `Thank you, ${booking.full_name}!`,
    `Your makeup session booking request has been received (Status: Pending Studio Confirmation).`,
    ``,
    `Booking Reference: ${ref}`,
    `Makeup Service: ${duration ? `${safeService} (${duration} mins)` : safeService}`,
    `Date: ${displayDate}`,
    `Time: ${displayTime}`,
    notes ? `Notes: ${notes}` : null,
    ``,
    `What happens next:`,
    `Our lead artist will review your request and send a confirmation email once your appointment is approved.`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  // Send sequentially with brief spacing so Resend's 2 req/sec free-tier limit is respected
  let ownerResult = null;
  if (ownerEmail) {
    const safeEmail = escapeHtml(booking.email);
    const safePhone = escapeHtml(booking.phone || 'Not provided');
    const adminDetailsHtml = renderDetailRows([
      { label: 'Booking Reference', value: ref },
      { label: 'Client Name', value: booking.full_name },
      {
        label: 'Client Email',
        rawHtml: `<a href="mailto:${safeEmail}" style="color:#8B6422;text-decoration:none;">${safeEmail}</a>`,
      },
      {
        label: 'Client Phone',
        rawHtml: booking.phone
          ? `<a href="tel:${safePhone}" style="color:#8B6422;text-decoration:none;">${safePhone}</a>`
          : 'Not provided',
      },
      { label: 'Makeup Service', value: duration ? `${safeService} (${duration} mins)` : safeService },
      { label: 'Date', value: displayDate },
      { label: 'Time', value: displayTime },
      notes ? { label: 'Client Notes', value: notes } : null,
    ]);

    const adminUrl = escapeHtml(getAdminPortalUrl());
    const ownerHtml = wrapEmailLayout({
      eyebrow: 'New Makeup Session Alert',
      heading: `${booking.full_name} Just Booked a Makeup Session`,
      statusLabel: 'New Booking • Action Required',
      statusTone: 'alert',
      bodyHtml: `
        <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#5A4D45;margin:0 0 20px;">
          A new appointment has just been submitted on your <strong>Admire Beauty</strong> website and is waiting for your review in the Admin Dashboard.
        </p>
        ${adminDetailsHtml}
        <div style="text-align:center;margin:22px 0 6px;">
          <a href="${adminUrl}" style="display:inline-block;background-color:#231815;color:#FAF6F0;text-decoration:none;font-family:Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;padding:13px 26px;border-radius:999px;">
            Review in Admin Dashboard &rarr;
          </a>
        </div>
      `,
      footerNote: 'You can reply directly to this email to contact the client.',
    });

    const ownerText = [
      `NEW MAKEUP SESSION BOOKED — ADMIRE BEAUTY`,
      ``,
      `${booking.full_name} just booked a makeup session on your website.`,
      ``,
      `Booking Reference: ${ref}`,
      `Client Name: ${booking.full_name}`,
      `Client Email: ${booking.email}`,
      `Client Phone: ${booking.phone || 'Not provided'}`,
      `Service: ${duration ? `${safeService} (${duration} mins)` : safeService}`,
      `Date: ${displayDate}`,
      `Time: ${displayTime}`,
      notes ? `Client Notes: ${notes}` : null,
      ``,
      `Manage this booking: ${getAdminPortalUrl()}`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    ownerResult = await sendEmailSafely({
      to: ownerEmail,
      subject: `New Makeup Booking: ${booking.full_name} — ${safeService} (${booking.appointment_date})`,
      html: ownerHtml,
      text: ownerText,
      replyTo: booking.email,
    });

    if (getResendClient() && process.env.NODE_ENV !== 'test') {
      await delay(650);
    }
  } else {
    console.info('ℹ Owner notification email skipped (set OWNER_EMAIL in backend/.env or Render).');
  }

  const clientResult = await sendEmailSafely({
    to: booking.email,
    subject: `Booking Confirmation (${ref}) — Admire Beauty`,
    html: clientHtml,
    text: clientText,
    replyTo: ownerEmail || undefined,
  });

  return [ownerResult, clientResult];
};

/**
 * Send confirmation or cancellation email when admin updates booking status.
 */
const sendBookingStatusUpdateEmail = async (booking, serviceName, newStatus) => {
  if (!['confirmed', 'cancelled'].includes(newStatus) || !booking?.email) {
    return null;
  }

  const safeService = serviceName || booking.services?.name || 'Makeup Session';
  const ref = booking.booking_reference || booking.id;
  const displayDate = formatDisplayDate(booking.appointment_date);
  const displayTime = formatTimeRange(booking.start_time, booking.end_time);
  const isConfirmed = newStatus === 'confirmed';

  const subject = isConfirmed
    ? `Appointment Confirmed (${ref}) — Admire Beauty`
    : `Appointment Update (${ref}) — Admire Beauty`;

  const heading = isConfirmed
    ? `Your Makeup Session Is Confirmed, ${booking.full_name}`
    : `Appointment Cancelled — ${ref}`;

  const intro = isConfirmed
    ? 'We are delighted to confirm your upcoming makeup session with Admire Beauty. Your artist and time slot are reserved.'
    : 'Your appointment request with Admire Beauty has been cancelled. If you would like to reschedule for another date, please submit a new booking or reply to this email.';

  const detailsHtml = renderDetailRows([
    { label: 'Booking Reference', value: ref },
    { label: 'Makeup Service', value: safeService },
    { label: 'Appointment Date', value: displayDate },
    { label: 'Appointment Time', value: displayTime },
    isConfirmed && booking.admin_notes ? { label: 'Studio Note', value: booking.admin_notes } : null,
  ]);

  const html = wrapEmailLayout({
    eyebrow: isConfirmed ? 'Session Confirmed' : 'Booking Update',
    heading,
    statusLabel: isConfirmed ? 'Confirmed' : 'Cancelled',
    statusTone: isConfirmed ? 'emerald' : 'neutral',
    bodyHtml: `
      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#5A4D45;margin:0 0 20px;">
        ${escapeHtml(intro)}
      </p>
      ${detailsHtml}
      <p style="font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#7D6E65;margin:0;">
        ${isConfirmed ? 'Please arrive with a clean, moisturized face. Reply to this email anytime with questions.' : 'We hope to welcome you to the studio soon.'}
      </p>
    `,
    footerNote: `Admire Beauty Studio • Reference ${ref}`,
  });

  const text = [
    heading,
    ``,
    intro,
    ``,
    `Reference: ${ref}`,
    `Service: ${safeService}`,
    `Date: ${displayDate}`,
    `Time: ${displayTime}`,
    isConfirmed && booking.admin_notes ? `Studio Note: ${booking.admin_notes}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');

  return sendEmailSafely({
    to: booking.email,
    subject,
    html,
    text,
    replyTo: getOwnerEmail() || undefined,
  });
};

/**
 * Send a safe server-side test email to the Resend account owner's email address.
 */
const sendTestEmail = async () => {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return {
      success: false,
      configured: false,
      message: 'RESEND_API_KEY is not set in backend environment variables.',
    };
  }

  const recipient = 'oetiosasere@gmail.com';
  const sender = 'Admire Beauty <onboarding@resend.dev>';

  const html = wrapEmailLayout({
    eyebrow: 'Integration Check',
    heading: 'Resend Email Test Successful',
    statusLabel: 'Connected',
    statusTone: 'emerald',
    bodyHtml: `
      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#5A4D45;margin:0 0 16px;">
        This is an automated test email from your <strong>Admire Beauty</strong> Node.js backend confirming that <code>RESEND_API_KEY</code> and the Resend SDK are working properly.
      </p>
      ${renderDetailRows([
        { label: 'Environment', value: process.env.NODE_ENV || 'development' },
        { label: 'Sent At', value: new Date().toISOString() },
      ])}
    `,
  });

  const text = `Admire Beauty Resend Test\n\nYour Node.js backend successfully connected to Resend.\nEnvironment: ${process.env.NODE_ENV || 'development'}\nSent At: ${new Date().toISOString()}`;

  const result = await sendEmailSafely({
    to: recipient,
    from: sender,
    subject: 'Admire Beauty — Resend Connection Test',
    html,
    text,
  });

  if (result.success) {
    return {
      success: true,
      configured: true,
      accepted: true,
      recipient,
      from: sender,
      emailId: result.data?.id || null,
      message: 'Test email was accepted by Resend.',
    };
  }

  return {
    success: false,
    configured: true,
    accepted: false,
    recipient,
    from: sender,
    message: result.error?.message || 'Resend rejected the test email.',
    statusCode: result.error?.statusCode || null,
  };
};

module.exports = {
  sendBookingSubmissionEmails,
  sendBookingStatusUpdateEmail,
  sendTestEmail,
};
