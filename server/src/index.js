import Stripe from 'stripe';
import { createApp } from './app.js';

const env = process.env;
const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;
const app = createApp({ env, stripe });
app.server.listen(Number(env.PORT || 8787), '0.0.0.0');
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const timer = setTimeout(() => process.exit(1), 10000);
  timer.unref();
  app.close().then(() => { clearTimeout(timer); process.exit(0); });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
