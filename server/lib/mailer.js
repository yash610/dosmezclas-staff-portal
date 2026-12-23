// Sends email over SMTP. Defaults to Hostinger; set SMTP_USER and SMTP_PASS
// to the mailbox address and password, and SMTP_HOST for another provider.

const nodemailer = require('nodemailer');

function isConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transport;
function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.hostinger.com',
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 8000,
    });
  }
  return transport;
}

function sendMail({ to, subject, text }) {
  return getTransport().sendMail({
    from: { name: 'Dos Mezclas Staff Portal', address: process.env.SMTP_USER },
    to, subject, text,
  });
}

module.exports = { isConfigured, sendMail };
