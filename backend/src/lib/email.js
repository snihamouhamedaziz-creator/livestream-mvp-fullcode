const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'localhost',
  port: parseInt(process.env.SMTP_PORT || '1025'),
  secure: false,
  auth:
    process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
});

const sendInviteEmail = async ({ to, name, stream, inviteUrl }) => {
  const displayName = name || to;
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'noreply@livestream.local',
    to,
    subject: `You're invited to watch: ${stream.title}`,
    html: `
      <!DOCTYPE html>
      <html>
      <body style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1a1a1a">
        <h2 style="color:#e53e3e;margin-bottom:4px">🎥 Live Stream Invitation</h2>
        <p>Hi ${displayName},</p>
        <p><strong>${stream.hostName}</strong> has invited you to watch their live stream:</p>
        <div style="background:#f7fafc;border-left:4px solid #e53e3e;padding:16px;margin:20px 0;border-radius:4px">
          <h3 style="margin:0 0 8px">${stream.title}</h3>
          ${stream.description ? `<p style="margin:0;color:#4a5568">${stream.description}</p>` : ''}
        </div>
        <p>Would you like to attend?</p>
        <div style="margin:28px 0;display:flex;gap:12px">
          <a href="${inviteUrl}" 
             style="background:#e53e3e;color:white;padding:14px 28px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;margin-right:12px">
            ✅ Accept &amp; Watch
          </a>
        </div>
        <p style="color:#718096;font-size:13px">
          Or open this link to accept or refuse: <a href="${inviteUrl}">${inviteUrl}</a>
        </p>
        <p style="color:#a0aec0;font-size:12px">This invitation expires in 48 hours.</p>
      </body>
      </html>
    `,
  });
};

module.exports = { sendInviteEmail };
