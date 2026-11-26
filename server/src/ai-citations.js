import { setTimeout as sleep } from 'node:timers/promises';
import { aiQuestions } from './ai-questions.js';
import { askQuestion, configuredEngines } from './ai-engines.js';
import { createCitedPages } from './ai-cited-pages.js';

const hour = 3600000, week = 7 * 24 * hour;
const answerFields = `id,question_id AS questionId,question,engine,model,asked_at AS askedAt,error,named,citations,searches`;
function answerShape(row) {
  return { ...row, named: Boolean(row.named), citations: JSON.parse(row.citations), searches: JSON.parse(row.searches) };
}
const citedUrls = `SELECT c.value ->> 'url' FROM ai_answers, json_each(citations) c WHERE c.value ->> 'url' IS NOT NULL`;
const recentRuns = "SELECT id FROM ai_runs WHERE status <> 'running' ORDER BY id DESC LIMIT 8";

export function createAiCitations({ db, env, siteUrl, http, clock = Date.now, wait = sleep }) {
  const engines = configuredEngines(env);
  if (engines.some(e => e.id === 'openai' && !e.url)) {
    console.error('ai citations invalid AI_CITATIONS_OPENAI_BASE_URL');
  }
  const enabled = engines.filter(e => e.configured);
  const publicEngines = engines.map(({ id, configured, model }) => ({ id, configured, model }));
  const timestamp = () => new Date(clock()).toISOString();
  const boot = clock();
  const latest = db.prepare("SELECT max(started_at) at FROM ai_runs WHERE status <> 'interrupted'");
  const answers = db.prepare(`SELECT ${answerFields} FROM ai_answers WHERE run_id=? ORDER BY id`);
  const detail = db.prepare(`SELECT ${answerFields},run_id AS runId,text FROM ai_answers WHERE id=?`);
  const history = db.prepare(`SELECT id,started_at AS startedAt,finished_at AS finishedAt,status,trigger FROM ai_runs
    WHERE status <> 'running' ORDER BY id DESC LIMIT 8`);
  const pages = db.prepare(`SELECT url,checked_at AS checkedAt,mentions,links,error FROM ai_cited_pages
    WHERE url IN (${citedUrls} AND run_id IN (${recentRuns})) ORDER BY url`);
  const save = db.prepare(`INSERT INTO ai_answers(run_id,question_id,question,engine,model,asked_at,text,named,citations,searches,error)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const finish = db.prepare("UPDATE ai_runs SET status=?,finished_at=? WHERE status='running'");
  const checkPages = createCitedPages({ db, http, siteUrl, clock });
  let running = null, controller, closed = false;

  // A single process owns the runner. On restart the actual stop time is unknown.
  function finishRun(status, at) {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (finish.run(status, at).changes) {
        db.exec(`DELETE FROM ai_runs WHERE id NOT IN (SELECT id FROM ai_runs ORDER BY id DESC LIMIT 26);
          DELETE FROM ai_cited_pages WHERE url NOT IN (${citedUrls})`);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  finishRun('interrupted', null);
  const lastStart = () => Date.parse(latest.get().at);
  function nextDue() {
    const at = lastStart();
    return Number.isFinite(at) ? at + week : boot;
  }
  function state() {
    return { engines: publicEngines, questions: aiQuestions, running: running && { ...running },
      nextDueAt: enabled.length ? new Date(nextDue()).toISOString() : null,
      runs: history.all().map(row => ({ ...row, answers: answers.all(row.id).map(answerShape) })),
      pages: pages.all().map(row => ({ ...row, mentions: row.mentions === null ? null : Boolean(row.mentions),
        links: row.links === null ? null : Boolean(row.links) })) };
  }
  function answer(id) {
    const row = Number.isSafeInteger(id) && id > 0 && detail.get(id);
    return row ? answerShape(row) : null;
  }

  async function collect(run, signal) {
    async function askAll(engine) {
      const key = env[engine.id.toUpperCase() + '_API_KEY'].trim();
      for (const [index, question] of aiQuestions.entries()) {
        if (index > 0) await wait(2000, undefined, { signal });
        signal.throwIfAborted();
        const askedAt = timestamp();
        const result = await askQuestion({ engine, key, question, http, wait, signal });
        signal.throwIfAborted();
        save.run(run.id, question.id, question.text, engine.id, result.model, askedAt, result.text,
          Number(result.named), JSON.stringify(result.citations), JSON.stringify(result.searches), result.error);
        run.done++;
      }
    }
    try {
      await Promise.all(enabled.map(askAll));
      signal.throwIfAborted();
      await checkPages(run.id, signal);
      signal.throwIfAborted();
      finishRun('done', timestamp());
    } catch {
      // close() records an interruption before the store closes. An internal
      // failure should also stop the other workers and preserve partial answers.
      if (!signal.aborted) {
        controller.abort();
        finishRun('interrupted', timestamp());
        console.error('ai citations run interrupted', run.id);
      }
    } finally { running = null; }
  }
  function start(trigger = 'manual') {
    if (running || closed) return { error: 'busy' };
    if (!enabled.length) return { error: 'not_configured' };
    if (clock() - lastStart() < (trigger === 'manual' ? 20 * hour : week)) return { error: 'too_soon' };
    const startedAt = timestamp(), total = aiQuestions.length * enabled.length;
    const { id } = db.prepare("INSERT INTO ai_runs(started_at,status,trigger,total) VALUES (?,'running',?,?) RETURNING id")
      .get(startedAt, trigger, total);
    running = { id, startedAt, trigger, done: 0, total };
    controller = new AbortController();
    void collect(running, controller.signal);
    return { running: { ...running } };
  }
  let firstTimer, hourlyTimer;
  if (enabled.length) {
    firstTimer = setTimeout(() => {
      hourlyTimer = setInterval(() => start('schedule'), hour).unref();
      start('schedule');
    }, 5 * 60000).unref();
  }
  return { state, answer, start, close() {
    closed = true;
    clearTimeout(firstTimer);
    clearInterval(hourlyTimer);
    if (running && !controller.signal.aborted) {
      controller.abort();
      finishRun('interrupted', timestamp());
      running = null;
    }
  } };
}
