const statuses = new Set(['planned', 'later', 'rejected', 'done']);
const fields = 'key, status, note, updated_at AS updatedAt';
function invalid(field) {
  throw Object.assign(new Error('Invalid ' + field), { code: 'bad_request' });
}

export function createIdeas({ db, clock = Date.now }) {
  const list = db.prepare('SELECT ' + fields + ' FROM idea_decisions ORDER BY updated_at DESC, key LIMIT 2000');
  const save = db.prepare(`INSERT INTO idea_decisions(key,status,note,updated_at) VALUES (?,?,?,?)
    ON CONFLICT(key) DO UPDATE SET status=excluded.status, note=excluded.note, updated_at=excluded.updated_at
    RETURNING ` + fields);
  function put(encodedKey, input) {
    let key;
    try { key = decodeURIComponent(encodedKey); } catch { invalid('key'); }
    if (!/^[a-z0-9:/_.-]{1,160}$/.test(key)) invalid('key');
    const { status, note = '' } = input;
    if (!statuses.has(status)) invalid('status');
    if (typeof note !== 'string' || note.length > 1000) invalid('note');
    return { decision: save.get(key, status, note, new Date(clock()).toISOString()) };
  }
  return { state: () => ({ decisions: list.all() }), put };
}
