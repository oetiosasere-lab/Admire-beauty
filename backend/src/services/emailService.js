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
  const owner = (process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || '').trim();
  return owner || null;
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

const wrapEmailLayout = (eyebrow, heading, bodyHtml) => `
  <div style="background-color:#FAF6F0;padding:32px 16px;font-family:Georgia,'Times New Roman',serif;color:#231815;">
    <div style="max-width:580px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5D5BC;border-radius:16px;overflow:hidden;">
      <div style="background-color:#231815;padding:24px 28px;text-align:center;">
        <p style="margin:0;font-family:Arial,sans-serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#C8A25F;">
          ${escapeHtml(eyebrow)}
        </p>
        <h1 style="margin:8px 0 0;font-size:24px;font-weight:normal;color:#FAF6F0;">
          Admire Beauty
        </h1>
      </div>
      <div style="padding:28px;">
        <h2 style="margin:0 0 14px;font-size:22px;font-weight:normal;color:#231815;">
          ${escapeHtml(heading)}
        </h2>
        ${bodyHtml}
      </div>
      <div style="background-color:#FAF6F0;padding:16px 28px;border-top:1px solid #EFE3CE;text-align:center;font-family:Arial,sans-serif;font-size:11px;color:#7D6E65;">
        Admire Beauty Studio &bull; Bespoke Makeup Artistry
      </div>
    </div>
  </div>
`;

const sendEmailSafely = async ({ to, subject, html, text, replyTo }) => {
  const resend = getResendClient();
  if (!resend) {
    console.info(`ℹ Resend email skipped (RESEND_API_KEY not set): "${subject}" -> ${to}`);
    return { skipped: true };
  }

  if (!to) {
    console.warn(`! Resend email skipped (missing recipient): "${subject}"`);
    return { skipped: true };
  }

  try {
    const payload = {
      from: getFromAddress(),
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
    };
    if (replyTo) {
      payload.replyTo = replyTo;
    }

    const { data, error } = await resend.emails.send(payload);
    if (error) {
      console.warn(`! Resend API error for "${subject}" -> ${to}:`, error.message || error);
      return { success: false, error };
    }

    console.log(`✓ Resend email sent (${data?.id || 'ok'}): "${subject}" -> ${to}`);
    return { success: true, data };
  } catch (err) {
    console.warn(`! Resend send failed for "${subject}" -> ${to}:`, err.message);
    return { success: false, error: err };
  }
};

/**
 * Send confirmation email to client AND booking alert email to the studio owner.
 */
const sendBookingSubmissionEmails = async (booking, serviceName) => {
  const safeService = serviceName || booking.services?.name || 'Makeup Service';
  const ref = booking.booking_reference || booking.id;
  const date = booking.appointment_date;
  const time = booking.start_time;
  const notes = booking.message ? booking.message.trim() : '';

  // 1. Client Confirmation Email
  const clientHtml = wrapEmailLayout(
    'Booking Request Received',
    `Thank You, ${booking.full_name}`,
    `
      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#5A4D45;margin:0 0 18px;">
        Your appointment booking request has been received and is currently <strong>pending studio confirmation</strong>.
      </p>
      <div style="background-color:#FAF6F0;border:1px solid #E5D5BC;border-radius:12px;padding:16px 18px;font-family:Arial,sans-serif;font-size:13px;line-height:1.8;color:#231815;margin-bottom:18px;">
        <div><strong>Booking Reference:</strong> ${escapeHtml(ref)}</div>
        <div><strong>Service:</strong> ${escapeHtml(safeService)}</div>
        <div><strong>Preferred Date:</strong> ${escapeHtml(date)}</div>
        <div><strong>Preferred Time:</strong> ${escapeHtml(time)}</div>
        ${notes ? `<div><strong>Notes:</strong> ${escapeHtml(notes)}</div>` : ''}
      </div>
      <p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#5A4D45;margin:0;">
        We will send you another email as soon as our lead artist confirms your slot.
      </p>
    `
  );

  const clientText = [
    `Thank you, ${booking.full_name}!`,
    `Your booking request at Admire Beauty has been received (Status: Pending Confirmation).`,
    ``,
    `Booking Reference: ${ref}`,
    `Service: ${safeService}`,
    `Preferred Date: ${date}`,
    `Preferred Time: ${time}`,
    notes ? `Notes: ${notes}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const tasks = [
    sendEmailSafely({
      to: booking.email,
      subject: `Booking Request Received (${ref}) — Admire Beauty`,
      html: clientHtml,
      text: clientText,
      replyTo: getOwnerEmail() || undefined,
    }),
  ];

  // 2. Owner Notification Email
  const ownerEmail = getOwnerEmail();
  if (ownerEmail) {
    const ownerHtml = wrapEmailLayout(
      'New Booking Alert',
      'New Appointment Booked',
      `
        <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#5A4D45;margin:0 0 18px;">
          A client has submitted a new booking request on your Admire Beauty website.
        </p>
        <div style="background-color:#FAF6F0;border:1px solid #E5D5BC;border-radius:12px;padding:16px 18px;font-family:Arial,sans-serif;font-size:13px;line-height:1.8;color:#231815;margin-bottom:18px;">
          <div><strong>Booking Reference:</strong> ${escapeHtml(ref)}</div>
          <div><strong>Client Name:</strong> ${escapeHtml(booking.full_name)}</div>
          <div><strong>Client Email:</strong> ${escapeHtml(booking.email)}</div>
          <div><strong>Client Phone:</strong> ${escapeHtml(booking.phone || 'Not provided')}</div>
          <div><strong>Selected Service:</strong> ${escapeHtml(safeService)}</div>
          <div><strong>Date & Time:</strong> ${escapeHtml(date)} at ${escapeHtml(time)}</div>
          ${notes ? `<div><strong>Client Notes:</strong> ${escapeHtml(notes)}</div>` : ''}
        </div>
        <p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#5A4D45;margin:0;">
          Sign in to your Admin Dashboard to confirm or manage this appointment.
        </p>
      `
    );

    const ownerText = [
      `New Booking Received — Admire Beauty`,
      ``,
      `Reference: ${ref}`,
      `Client: ${booking.full_name}`,
      `Email: ${booking.email}`,
      `Phone: ${booking.phone || 'Not provided'}`,
      `Service: ${safeService}`,
      `Date & Time: ${date} at ${time}`,
      notes ? `Notes: ${notes}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    tasks.push(
      sendEmailSafely({
        to: ownerEmail,
        subject: `New Booking: ${booking.full_name} — ${safeService} (${date})`,
        html: ownerHtml,
        text: ownerText,
        replyTo: booking.email,
      })
    );
  } else {
    console.info('ℹ Owner notification email skipped (set OWNER_EMAIL in backend/.env or Render).');
  }

  return Promise.allSettled(tasks);
};

/**
 * Send confirmation or cancellation email when admin updates booking status.
 */
const sendBookingStatusUpdateEmail = async (booking, serviceName, newStatus) => {
  if (!['confirmed', 'cancelled'].includes(newStatus) || !booking?.email) {
    return null;
  }

  const safeService = serviceName || booking.services?.name || 'Makeup Service';
  const ref = booking.booking_reference || booking.id;
  const isConfirmed = newStatus === 'confirmed';

  const subject = isConfirmed
    ? `Appointment Confirmed (${ref}) — Admire Beauty`
    : `Appointment Update (${ref}) — Admire Beauty`;

  const heading = isConfirmed
    ? `Your Appointment Is Confirmed, ${booking.full_name}`
    : `Appointment Cancelled — ${ref}`;

  const intro = isConfirmed
    ? 'We are delighted to confirm your upcoming makeup appointment with Admire Beauty.'
    : 'Your appointment request with Admire Beauty has been cancelled. If you would like to reschedule, please submit a new booking or reply to this email.';

  const html = wrapEmailLayout(
    isConfirmed ? 'Booking Confirmed' : 'Booking Cancelled',
    heading,
    `
      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#5A4D45;margin:0 0 18px;">
        ${escapeHtml(intro)}
      </p>
      <div style="background-color:#FAF6F0;border:1px solid #E5D5BC;border-radius:12px;padding:16px 18px;font-family:Arial,sans-serif;font-size:13px;line-height:1.8;color:#231815;">
        <div><strong>Booking Reference:</strong> ${escapeHtml(ref)}</div>
        <div><strong>Service:</strong> ${escapeHtml(safeService)}</div>
        <div><strong>Date:</strong> ${escapeHtml(booking.appointment_date)}</div>
        <div><strong>Time:</strong> ${escapeHtml(booking.start_time)}</div>
      </div>
    `
  );

  const text = `${heading}\n\n${intro}\n\nReference: ${ref}\nService: ${safeService}\nDate: ${booking.appointment_date}\nTime: ${booking.start_time}`;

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

  const recipient = (
    process.env.RESEND_TEST_EMAIL ||
    process.env.OWNER_EMAIL ||
    'Oetiosasere@gmail.com'
  ).trim();

  const html = wrapEmailLayout(
    'Integration Check',
    'Resend Email Test Successful',
    `
      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#5A4D45;margin:0 0 14px;">
        This is an automated test email from your <strong>Admire Beauty</strong> Node.js backend confirming that <code>RESEND_API_KEY</code> and the Resend SDK are working properly.
      </p>
      <div style="background-color:#FAF6F0;border:1px solid #E5D5BC;border-radius:12px;padding:14px 16px;font-family:Arial,sans-serif;font-size:12px;color:#231815;">
        <div><strong>Environment:</strong> ${escapeHtml(process.env.NODE_ENV || 'development')}</div>
        <div><strong>Sent At:</strong> ${escapeHtml(new Date().toISOString())}</div>
      </div>
    `
  );

  const text = `Admire Beauty Resend Test\n\nYour Node.js backend successfully connected to Resend.\nEnvironment: ${process.env.NODE_ENV || 'development'}\nSent At: ${new Date().toISOString()}`;

  const result = await sendEmailSafely({
    to: recipient,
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
      from: getFromAddress(),
      emailId: result.data?.id || null,
      message: 'Test email was accepted by Resend.',
    };
  }

  return {
    success: false,
    configured: true,
    accepted: false,
    recipient,
    from: getFromAddress(),
    message: result.error?.message || 'Resend rejected the test email.',
    statusCode: result.error?.statusCode || null,
  };
};

module.exports = {
  sendBookingSubmissionEmails,
  sendBookingStatusUpdateEmail,
  sendTestEmail,
};
