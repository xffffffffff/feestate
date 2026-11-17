import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailer } from '../src/mailer.js';

test('Resend mailer posts both message formats with bearer authentication', async () => {
  const original = globalThis.fetch;
  let observed;
  globalThis.fetch = async (url, options) => { observed = { url, options }; return { ok: true, status: 200 }; };
  try {
    await createMailer({ RESEND_API_KEY: 're_test', MAIL_FROM: 'FeeState <access@feestate.com>' }).send({
      to: 'buyer@example.com', subject: 'Your FeeState access link', text: 'plain', html: '<p>html</p>',
    });
  } finally { globalThis.fetch = original; }
  assert.equal(observed.url, 'https://api.resend.com/emails');
  assert.equal(observed.options.method, 'POST');
  assert.equal(observed.options.headers.Authorization, 'Bearer re_test');
  assert.equal(observed.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(observed.options.body), {
    from: 'FeeState <access@feestate.com>', to: ['buyer@example.com'],
    subject: 'Your FeeState access link', text: 'plain', html: '<p>html</p>',
  });
  assert.ok(observed.options.signal);
});
test('Resend mailer rejects non-2xx without logging response content', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 422 });
  try {
    await assert.rejects(
      createMailer({ RESEND_API_KEY: 're_test', MAIL_FROM: 'access@feestate.com' }).send({
        to: 'buyer@example.com', subject: 'subject', text: 'text', html: '<p>html</p>',
      }),
      error => error.status === 422 && error.message === 'Resend request failed',
    );
  } finally { globalThis.fetch = original; }
});
