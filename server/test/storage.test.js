import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { aiQuestions } from '../src/ai-questions.js';
import { openStore } from '../src/storage.js';

test('a populated v3 store gains four persistent tables and stays readable after rollback', t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-v3-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const original = openStore(dir);
  original.exec(`DROP TABLE keyword_stats; DROP TABLE competitor_pages; DROP TABLE idea_decisions; DROP TABLE url_inspections;
    PRAGMA user_version=3;
    INSERT INTO orders(id,product,email,email_norm,amount,currency,status,created_at) VALUES ('o','pack','test','test',3900,'usd','paid','2026-01-01');
    INSERT INTO monitor_sources(id,content) VALUES ('law','preserved');`);
  original.close();
  const db = openStore(dir);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
  assert.equal(db.prepare('SELECT amount FROM orders').get().amount, 3900);
  assert.equal(db.prepare('SELECT content FROM monitor_sources').get().content, 'preserved');
  db.exec(`INSERT INTO keyword_stats VALUES ('fees','{}','2026-01-02');
    INSERT INTO competitor_pages(id) VALUES ('article');
    INSERT INTO idea_decisions(key,status,updated_at) VALUES ('fee','planned','2026-01-02');
    INSERT INTO url_inspections(path,data,inspected_at) VALUES ('/il/','{"verdict":"PASS"}','2026-01-02');`);
  assert.throws(() => db.exec("UPDATE idea_decisions SET status='unknown'"), /CHECK/);
  db.close();
  const reopened = openStore(dir);
  assert.equal(reopened.prepare('SELECT note FROM idea_decisions').get().note, '');
  assert.equal(reopened.prepare('SELECT data FROM keyword_stats').get().data, '{}');
  assert.equal(reopened.prepare('SELECT error_at FROM competitor_pages').get().error_at, null);
  assert.deepEqual({ ...reopened.prepare("SELECT data,inspected_at FROM url_inspections WHERE path='/il/'").get() },
    { data: '{"verdict":"PASS"}', inspected_at: '2026-01-02' });
  reopened.close();
  // Simulate the old image opening the same volume and checking its supported version.
  const legacy = new DatabaseSync(join(dir, 'feestate.db'));
  assert.equal(legacy.prepare('PRAGMA user_version').get().user_version, 3);
  assert.equal(legacy.prepare("SELECT amount FROM orders WHERE id='o'").get().amount, 3900);
  legacy.exec('PRAGMA user_version=4');
  legacy.close();
  assert.throws(() => openStore(dir), /Unsupported database version/);
});

test('reopening a v3 store creates citation history, its run index and owner sources without a version bump', t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-ai-storage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const old = openStore(dir);
  old.exec(`DROP TABLE ai_answers; DROP TABLE ai_runs; DROP TABLE ai_cited_pages; DROP TABLE competitor_added;
    INSERT INTO competitor_pages(id,title) VALUES ('prior','Old outline')`);
  old.close();
  const db = openStore(dir);
  t.after(() => db.close());
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
  assert.equal(db.prepare('SELECT title FROM competitor_pages').get().title, 'Old outline');
  assert.deepEqual(db.prepare('PRAGMA index_info(ai_answers_run_idx)').all().map(r => r.name), ['run_id']);
  assert.deepEqual(db.prepare('PRAGMA table_info(ai_cited_pages)').all().map(r => r.name), ['url','checked_at','mentions','links','error','error_at']);
  db.exec(`INSERT INTO competitor_added VALUES ('added-x','Owner page','https://source.test/','2026-11-26');
    INSERT INTO ai_runs(started_at,status,trigger,total) VALUES ('2026-11-26','running','manual',${aiQuestions.length});
    INSERT INTO ai_answers(run_id,question_id,question,engine,asked_at) VALUES (1,'q','Q','gemini','2026-11-26');`);
  assert.throws(() => db.exec("UPDATE ai_runs SET status='invalid'"), /CHECK/);
  assert.throws(() => db.exec("UPDATE ai_runs SET trigger='invalid'"), /CHECK/);
  assert.deepEqual({ ...db.prepare('SELECT named,citations,searches,text FROM ai_answers').get() },
    { named: 0, citations: '[]', searches: '[]', text: null });
  db.exec('DELETE FROM ai_runs');
  assert.equal(db.prepare('SELECT count(*) n FROM ai_answers').get().n, 0);
});
