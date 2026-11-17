export function createMailer(env = process.env) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is required');
  if (!env.MAIL_FROM) throw new Error('MAIL_FROM is required when RESEND_API_KEY is set');
  return {
    async send({ to, subject, text, html }) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        const error = new Error('Resend request failed');
        error.status = response.status;
        throw error;
      }
    },
  };
}
