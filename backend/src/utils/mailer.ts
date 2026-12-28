import nodemailer from "nodemailer";

const TEN_SECONDS = 10_000;

const transporter = nodemailer.createTransport({
  connectionTimeout: TEN_SECONDS,
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth:
    process.env.SMTP_USER && process.env.SMTP_PASS
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        }
      : undefined,
});

// Sends the email with the link to reset the password.
export async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<void> {
  const { to, fullName, resetUrl, expiresInMinutes } = params;

  await transporter.sendMail({
    from: process.env.MAIL_FROM || "no-reply@example.com",
    to,
    subject: "Reset your password",
    text: [
      `Hi ${fullName},`,
      "",
      "We received a request to reset your password.",
      `Open this link to set a new password (expires in ${expiresInMinutes} minutes):`,
      resetUrl,
      "",
      "If you did not request this, you can safely ignore this email.",
    ].join("\n"),
    html: `
      <p>Hi ${escapeHtml(fullName)},</p>
      <p>We received a request to reset your password.</p>
      <p><a href="${escapeHtml(resetUrl)}">Reset Password</a></p>
      <p>This link expires in ${expiresInMinutes} minutes. If you didn't request this, ignore this email.</p>
    `,
  });
}

// Changes special characters like < and >, so nobody can put HTML code in the email.
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}