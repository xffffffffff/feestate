import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { askQuestion, configuredEngines } from '../src/ai-engines.js';
import { aiQuestions } from '../src/ai-questions.js';

const question = aiQuestions[0], key = randomUUID();
const engines = configuredEngines({});
const ask = (id, http, options = {}) => askQuestion({
  engine: engines.find(e => e.id === id), key, question, http, wait: async () => {},
  signal: new AbortController().signal, ...options,
});
const choices = [{ message: { content: 'FEEstate answer' } }];

test('Sonar sends one unmodified question with a location and prefers search results, including an empty list', async () => {
  const result = await ask('perplexity', async (url, init) => {
    assert.equal(url, 'https://api.perplexity.ai/v1/sonar');
    assert.equal(init.headers.Authorization, 'Bearer ' + key);
    assert.equal(init.redirect, 'error');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { model: 'sonar', messages: [{ role: 'user', content: question.text }],
      web_search_options: { user_location: { country: 'US', region: 'Illinois' } } });
    return Response.json({ choices, model: 'reported-model', search_results: [
      { title: 'First', url: 'https://WWW.article.test/a?utm_source=one#fragment' },
      { title: 'Duplicate', url: 'https://www.article.test/a' }, { title: 'Next', url: 'http://article.test/b' },
    ], citations: ['https://ignored.test/'] });
  });
  assert.deepEqual(result, { text: 'FEEstate answer', named: true, model: 'reported-model', error: null, searches: [],
    citations: [{ url: 'https://www.article.test/a', title: 'First', domain: 'article.test' },
      { url: 'http://article.test/b', title: 'Next', domain: 'article.test' }] });
  for (const [extra, expected] of [
    [{ citations: ['https://a.test'] }, [{ url: 'https://a.test/', title: null, domain: 'a.test' }]],
    [{ citations: ['https://a.test'], search_results: [] }, []],
  ]) {
    const answer = await ask('perplexity', () => Response.json({ choices, ...extra }));
    assert.deepEqual(answer.citations, expected);
    assert.equal(answer.model, 'sonar');
  }
});

test('Responses forces web_search, reads only answer annotations and search actions, normalizes then caps', async () => {
  const annotation = (url, title, start_index = 0) => ({ type: 'url_citation', url, title, start_index });
  const queries = ['   ', '  ' + 'x'.repeat(201) + ' ', ...Array.from({ length: 12 }, (_, i) => ' term ' + i + ' ')];
  const result = await ask('openai', (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(init.headers.Authorization, 'Bearer ' + key);
    assert.deepEqual(JSON.parse(init.body), { model: 'gpt-6-luna', input: question.text, tool_choice: 'required',
      tools: [{ type: 'web_search', user_location: { type: 'approximate', country: 'US', region: 'Illinois' } }] });
    return Response.json({ model: 'response-version', output: [
      { type: 'web_search_call', action: { type: 'search', queries } },
      { type: 'web_search_call', action: { type: 'open_page', url: 'https://opened.test/' } },
      { type: 'web_search_call', action: { type: 'search' } },
      { type: 'reasoning', summary: [{ text: 'omit this internal text' }] },
      { type: 'message', content: [{ type: 'output_text', text: 'FeeState', annotations: [
        annotation('https://www.example.com/?id=7&q=New%20York&token=~1', 'duplicate', 12),
        annotation('https://WWW.EXAMPLE.com/?utm_a=1&id=7&q=New%20York&token=~1&UtM_b=2&utm_a=3#details', 'keep me', 2),
        { type: 'file_citation', url: 'https://file.test/' },
      ] }, { type: 'output_text', text: 'a'.repeat(20020), annotations: Array.from({ length: 31 }, (_, i) => annotation('https://next.test/' + i, null)) }] },
    ] });
  });
  assert.equal(result.model, 'response-version');
  assert.equal(result.named, true);
  assert.equal(result.text, 'FeeState\n' + 'a'.repeat(19991));
  assert.deepEqual(result.searches, ['x'.repeat(200), ...Array.from({ length: 9 }, (_, i) => 'term ' + i)]);
  assert.equal(result.citations.length, 30);
  assert.deepEqual(result.citations[0], { url: 'https://www.example.com/?id=7&q=New%20York&token=~1', title: 'keep me', domain: 'example.com' });
  assert.equal(result.citations.at(-1).url, 'https://next.test/28');
});

test('Responses appends its endpoint to the configured base and sends the key only in Authorization', async t => {
  for (const [base, expected] of [
    ['', 'https://api.openai.com/v1/responses'],
    [' \t ', 'https://api.openai.com/v1/responses'],
    ['https://relay.example/v1', 'https://relay.example/v1/responses'],
    ['https://relay.example/v1/', 'https://relay.example/v1/responses'],
    ['https://relay.example/openai/v1', 'https://relay.example/openai/v1/responses'],
    ['https://relay.example/v1//', 'https://relay.example/v1//responses'],
  ]) {
    const engine = configuredEngines({ OPENAI_API_KEY: key, AI_CITATIONS_OPENAI_BASE_URL: base }).find(e => e.id === 'openai');
    assert.equal(engine.configured, true);
    const http = t.mock.fn(() => Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'answer' }] }] }));
    assert.equal((await ask('openai', http, { engine })).error, null);
    assert.equal(http.mock.callCount(), 1);
    const [url, init] = http.mock.calls[0].arguments;
    assert.equal(url, expected);
    assert.deepEqual(init.headers, { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key });
    assert.ok(!init.body.includes(key));
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
  }
});

test('Gemini posts the key only in its header, resolves a grounding redirect once and preserves unresolved domains', async () => {
  const base = 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/';
  const chunk = (tail, title) => ({ web: { uri: base + tail, title } });
  const hits = [];
  const result = await ask('gemini', async (url, init) => {
    hits.push(url);
    assert.ok(!url.includes(key));
    if (init.method === 'POST') {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent');
      assert.equal(init.headers['x-goog-api-key'], key);
      assert.deepEqual(JSON.parse(init.body), { contents: [{ role: 'user', parts: [{ text: question.text }] }], tools: [{ google_search: {} }] });
      return Response.json({ modelVersion: 'gemini-version', candidates: [{ content: { parts: [
        { text: 'feestate', thought: true }, { text: 'The ' }, { text: 'answer' },
      ] }, groundingMetadata: { webSearchQueries: [' one '], groundingChunks: [chunk('ok', 'First'), chunk('ok', 'discard'),
        { web: { uri: 'https://direct.test', title: 'Direct' } }, chunk('bad', 'WWW.Unresolved.TEST'),
        chunk('bad2', 'unresolved.test'), chunk('fail', 'Other.test'), chunk('chain', 'third.test'), { maps: {} }] } }] });
    }
    assert.equal(init.redirect, 'manual');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.headers, undefined);
    if (url.endsWith('fail')) throw new Error('offline');
    if (url.endsWith('bad2')) return new Response('no redirect');
    const location = url.endsWith('ok') ? 'https://www.paper.test/story?utm_source=search#ref'
      : url.endsWith('chain') ? base + 'another-hop' : 'javascript:void(0)';
    return { status: 302, headers: new Headers({ location }), body: { cancel: async () => {} } };
  });
  assert.deepEqual(hits.slice(1), ['ok', 'bad', 'bad2', 'fail', 'chain'].map(id => base + id));
  assert.deepEqual(result, { error: null, model: 'gemini-version', text: 'The answer', named: false, searches: ['one'],
    citations: [{ url: 'https://www.paper.test/story', title: 'First', domain: 'paper.test' },
      { url: 'https://direct.test/', title: 'Direct', domain: 'direct.test' },
      { url: null, title: 'WWW.Unresolved.TEST', domain: 'unresolved.test' },
      { url: null, title: 'Other.test', domain: 'other.test' }, { url: null, title: 'third.test', domain: 'third.test' }] });
});

test('retry only network, 429 and 5xx once after 10 seconds; only terminal failures log a safe label', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const secretBody = 'private upstream detail ' + key;
  for (const [makeResponse, reason, error, retry] of [
    [() => { throw new Error(secretBody); }, 'network', 'upstream_error', true],
    [() => new Response(secretBody, { status: 429 }), 429, 'upstream_error', true],
    [() => new Response(secretBody, { status: 503 }), 503, 'upstream_error', true],
    [() => new Response(secretBody, { status: 401 }), 401, 'upstream_error', false],
    [() => new Response(secretBody), 'shape', 'upstream_error', false],
    [() => Response.json({ choices: 'wrong' }), 'shape', 'upstream_error', false],
    [() => Response.json({ choices: [{ message: { content: '   ' } }] }), 200, 'empty', false],
  ]) {
    const send = t.mock.fn(makeResponse), delays = [];
    const before = log.mock.callCount();
    const result = await ask('perplexity', send, { wait: async ms => delays.push(ms) });
    assert.equal(result.error, error);
    assert.equal(result.text, null);
    assert.equal(send.mock.callCount(), retry ? 2 : 1);
    assert.deepEqual(delays, retry ? [10000] : []);
    assert.equal(log.mock.callCount(), before + 1);
    assert.deepEqual(log.mock.calls.at(-1).arguments, ['ai citations failed', 'perplexity', question.id, reason]);
  }
  let attempts = 0;
  const before = log.mock.callCount();
  assert.equal((await ask('perplexity', () => ++attempts === 1 ? new Response(null, { status: 500 }) : Response.json({ choices }))).error, null);
  assert.equal(attempts, 2);
  assert.equal(log.mock.callCount(), before);
  assert.ok(!JSON.stringify(log.mock.calls).includes(key));
});

test('a 90-second answer deadline and a 10-second grounding deadline have distinct outcomes', async t => {
  const log = t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  const signals = [];
  const stalled = (_url, { signal }) => {
    signals.push(signal);
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  };
  const pending = ask('perplexity', stalled);
  t.mock.timers.tick(89999); assert.equal(signals[0].aborted, false);
  t.mock.timers.tick(1); assert.equal((await pending).error, 'timeout');
  assert.deepEqual(log.mock.calls[0].arguments, ['ai citations failed', 'perplexity', question.id, 'timeout']);
  const gemini = ask('gemini', (url, init) => init.method === 'POST' ? Response.json({ candidates: [{
    content: { parts: [{ text: 'answer' }] }, groundingMetadata: { groundingChunks: [
      { web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/slow', title: 'Slow.test' } },
    ] },
  }] }) : stalled(url, init));
  await nextTurn();
  t.mock.timers.tick(9999); assert.equal(signals[1].aborted, false);
  t.mock.timers.tick(1);
  assert.deepEqual((await gemini).citations, [{ url: null, domain: 'slow.test', title: 'Slow.test' }]);
  assert.equal(log.mock.callCount(), 1);
});

test('OpenAI singular search query fallback and an empty Gemini safety response keep the reported model', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const result = await ask('openai', () => Response.json({ output: [
    { type: 'web_search_call', action: { type: 'search', query: 'older query shape' } },
    { type: 'message', content: [{ type: 'output_text', text: 'answer' }] },
  ] }));
  assert.deepEqual(result.searches, ['older query shape']);
  const empty = await ask('gemini', () => Response.json({ modelVersion: 'version', promptFeedback: { blockReason: 'SAFETY' } }));
  assert.equal(empty.error, 'empty'); assert.equal(empty.model, 'version');
  assert.equal(log.mock.callCount(), 1);
});
