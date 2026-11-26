import { domainOf, normalizedUrl } from './page-fetch.js';

const defaults = { perplexity: 'sonar', openai: 'gpt-6-luna', gemini: 'gemini-3.1-flash-lite' };
const location = { country: 'US', region: 'Illinois' };

function openaiResponsesUrl(value) {
  const base = value?.trim() || 'https://api.openai.com/v1';
  // Check the raw authority and delimiters before the URL parser normalizes them.
  if (!/^https:\/\/[^/@]+(?:\/|$)/i.test(base) || /[\\\s?#\x00-\x1f\x7f]/.test(base)) return null;
  if (!URL.canParse(base)) return null;
  return base.replace(/\/$/, '') + '/responses';
}

export function configuredEngines(env) {
  return Object.entries(defaults).map(([id, fallback]) => {
    const engine = { id, configured: Boolean(env[id.toUpperCase() + '_API_KEY']?.trim()),
      model: env['AI_CITATIONS_' + id.toUpperCase() + '_MODEL']?.trim() || fallback };
    if (id === 'openai') {
      engine.url = openaiResponsesUrl(env.AI_CITATIONS_OPENAI_BASE_URL);
      if (!engine.url) engine.configured = false;
    }
    return engine;
  });
}

function request({ id, model, url }, key, text) {
  const headers = { 'Content-Type': 'application/json' };
  if (id === 'gemini') return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    headers: { ...headers, 'x-goog-api-key': key },
    body: { contents: [{ role: 'user', parts: [{ text }] }], tools: [{ google_search: {} }] },
  };
  headers.Authorization = 'Bearer ' + key;
  if (id === 'perplexity') return {
    url: 'https://api.perplexity.ai/v1/sonar', headers,
    body: { model, messages: [{ role: 'user', content: text }], web_search_options: { user_location: location } },
  };
  if (!url) throw new Error('OpenAI Responses URL is unavailable');
  return { url, headers,
    body: { model, input: text, tools: [{ type: 'web_search', user_location: { type: 'approximate', ...location } }], tool_choice: 'required' } };
}

function shape() { throw new Error('Unexpected answer shape'); }
function list(value) {
  if (!Array.isArray(value)) shape();
  return value;
}

function unpack(id, data) {
  if (id === 'perplexity') {
    const choice = list(data.choices)[0];
    if (choice && !choice.message) shape();
    return { text: choice?.message?.content, searches: [],
      citations: list(data.search_results ?? list(data.citations ?? []).map(url => ({ url }))) };
  }
  if (id === 'gemini') {
    // A blocked prompt may have promptFeedback and no candidates.
    const candidate = list(data.candidates ?? (data.promptFeedback ? [] : null))[0];
    const parts = list(candidate?.content?.parts ?? []);
    const metadata = candidate?.groundingMetadata;
    return { text: parts.filter(p => !p.thought && typeof p.text === 'string').map(p => p.text).join(''),
      searches: list(metadata?.webSearchQueries ?? []),
      citations: list(metadata?.groundingChunks ?? []).filter(c => c.web).map(({ web }) => ({ url: web.uri, title: web.title })) };
  }
  const texts = [], citations = [], searches = [];
  for (const item of list(data.output)) {
    if (item.type === 'web_search_call' && item.action?.type === 'search') {
      searches.push(...list(item.action.queries ?? (item.action.query ? [item.action.query] : [])));
    }
    if (item.type !== 'message') continue;
    for (const part of list(item.content)) {
      if (part.type !== 'output_text') continue;
      if (typeof part.text !== 'string') shape();
      texts.push(part.text);
      citations.push(...list(part.annotations ?? []).filter(a => a.type === 'url_citation')
        .sort((a, b) => (a.start_index ?? 0) - (b.start_index ?? 0)));
    }
  }
  return { text: texts.join('\n'), citations, searches };
}

const googleRedirect = url => url?.origin === 'https://vertexaisearch.cloud.google.com' && url.pathname.startsWith('/grounding-api-redirect/');
async function resolveGoogle(url, http, shutdown) {
  try {
    const signal = AbortSignal.any([shutdown, AbortSignal.timeout(10000)]);
    const res = await http(url.href, { redirect: 'manual', credentials: 'omit', signal });
    const location = res.headers.get('location');
    await res.body?.cancel();
    signal.throwIfAborted();
    if ([301, 302, 303, 307, 308].includes(res.status) && location) {
      const target = normalizedUrl(location, url);
      if (!googleRedirect(target)) return target;
    }
  } catch { shutdown.throwIfAborted(); }
  return null;
}

async function normalizeCitations(id, items, http, signal) {
  const distinct = new Map(), redirects = new Map();
  for (const item of items) {
    signal.throwIfAborted();
    let url = normalizedUrl(item?.url);
    if (!url) continue;
    const title = typeof item.title === 'string' ? item.title.trim() || null : null;
    if (id === 'gemini' && googleRedirect(url)) {
      if (!redirects.has(url.href)) redirects.set(url.href, await resolveGoogle(url, http, signal));
      url = redirects.get(url.href);
    }
    const domain = domainOf(url?.host ?? title ?? '');
    const key = url?.href ?? domain;
    if (!distinct.has(key)) distinct.set(key, { url: url?.href ?? null, domain, title });
    if (distinct.size >= 30) break;
  }
  return [...distinct.values()];
}

export async function askQuestion({ engine, key, question, http = fetch, wait, signal }) {
  const { url, headers, body } = request(engine, key, question.text);
  let model = engine.model;
  function failed(reason, error = 'upstream_error') {
    console.error('ai citations failed', engine.id, question.id, reason);
    return { model, text: null, named: false, citations: [], searches: [], error };
  }
  let data;
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
    let reason;
    try {
      const res = await http(url, { headers, method: 'POST', body: JSON.stringify(body), signal: deadline, redirect: 'error' });
      if (res.ok) {
        data = await res.json();
        deadline.throwIfAborted();
        break;
      }
      reason = res.status;
      await res.body?.cancel();
    } catch (error) {
      signal.throwIfAborted();
      if (deadline.aborted || error?.name === 'TimeoutError') return failed('timeout', 'timeout');
      if (error instanceof SyntaxError) return failed('shape');
      reason = 'network';
    }
    signal.throwIfAborted();
    if (attempt || !(reason === 'network' || reason === 429 || (reason >= 500 && reason <= 599))) return failed(reason);
    await wait(10000, undefined, { signal });
  }
  signal.throwIfAborted();
  try {
    const reported = engine.id === 'gemini' ? data?.modelVersion : data?.model;
    if (typeof reported === 'string' && reported) model = reported;
    const answer = unpack(engine.id, data);
    if (answer.text != null && typeof answer.text !== 'string') shape();
    if (!answer.text?.trim()) return failed(200, 'empty');
    const text = answer.text.slice(0, 20000);
    const searches = answer.searches.filter(s => typeof s === 'string' && s.trim()).slice(0, 10).map(s => s.trim().slice(0, 200));
    const citations = await normalizeCitations(engine.id, answer.citations, http, signal);
    return { model, text, named: /feestate/i.test(text), citations, searches, error: null };
  } catch {
    signal.throwIfAborted();
    return failed('shape');
  }
}
