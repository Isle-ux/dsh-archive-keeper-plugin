const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ak-delete-test-'));
const root = path.join(base, 'archive');
const home = path.join(base, 'home');
process.env.ARCHIVE_KEEPER_ROOT = root;
process.env.DSH_HOME = home;
const decisions = require('../lib/decisions.cjs');

test.after(() => fs.rmSync(base, { recursive: true, force: true }));

test('permanentDelete removes session, digest, trash, state and labels', () => {
  const id = 'session-delete-test';
  const sessionDir = path.join(home, 'sessions', 'ws', id);
  const digestFile = path.join(root, 'digests', `${id}.json`);
  const trashDir = path.join(root, 'trash', `${id}__old`);
  fs.mkdirSync(sessionDir, { recursive: true });
  fs.mkdirSync(path.dirname(digestFile), { recursive: true });
  fs.mkdirSync(trashDir, { recursive: true });
  fs.mkdirSync(path.join(root, 'state'), { recursive: true });
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl.zstd'), Buffer.alloc(128, 1));
  fs.writeFileSync(digestFile, JSON.stringify({ id, title: 'delete me' }));
  fs.writeFileSync(path.join(trashDir, 'old.bin'), Buffer.alloc(64, 2));
  fs.writeFileSync(path.join(root, 'state', 'decisions.json'), JSON.stringify({
    version: 2,
    items: { [id]: { decision: 'deleted' }, 'session-keep': { decision: 'keepBoth' } },
  }));
  fs.writeFileSync(path.join(root, 'state', 'state.json'), JSON.stringify({
    version: 1,
    sessions: { [id]: { status: 'ok' }, 'session-keep': { status: 'ok' } },
  }));
  fs.writeFileSync(path.join(root, 'state', 'tags.json'), JSON.stringify({
    version: 1,
    tags: [],
    auto: [],
    rules: [],
    labels: { [id]: ['重要'], 'session-keep': ['保留'] },
  }));
  fs.writeFileSync(path.join(root, 'state', 'purge-log.json'), JSON.stringify([
    { id, status: 'purged', kind: 'session', to: trashDir, bytes: 64 },
    { id: 'session-keep', status: 'purged', kind: 'session', to: trashDir, bytes: 1 },
  ]));

  const result = decisions.permanentDelete(id);
  assert.equal(result.status, 'permanently-deleted');
  assert.equal(result.restorable, false);
  assert.equal(fs.existsSync(sessionDir), false);
  assert.equal(fs.existsSync(digestFile), false);
  assert.equal(fs.existsSync(trashDir), false);
  const d = JSON.parse(fs.readFileSync(path.join(root, 'state', 'decisions.json'), 'utf8'));
  assert.equal(d.items[id], undefined);
  assert.ok(d.items['session-keep']);
  const keeper = JSON.parse(fs.readFileSync(path.join(root, 'state', 'state.json'), 'utf8'));
  assert.equal(keeper.sessions[id], undefined);
  assert.ok(keeper.sessions['session-keep']);
  const tags = JSON.parse(fs.readFileSync(path.join(root, 'state', 'tags.json'), 'utf8'));
  assert.equal(tags.labels[id], undefined);
  assert.deepEqual(tags.labels['session-keep'], ['保留']);
  const log = JSON.parse(fs.readFileSync(path.join(root, 'state', 'purge-log.json'), 'utf8'));
  assert.equal(log.some((item) => item.id === id), false);
  assert.equal(log.some((item) => item.id === 'session-keep'), true);
});

test('permanentDelete rejects path traversal ids', () => {
  const result = decisions.permanentDelete('../../outside');
  assert.equal(result.status, 'error');
});

test('permanentDelete clears an item already in the deleted/trash state', () => {
  const id = 'session-delete-from-trash';
  const sessionDir = path.join(home, 'sessions', 'ws', id);
  fs.mkdirSync(sessionDir, { recursive: true });
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl.zstd'), Buffer.alloc(32, 3));
  const first = decisions.hardDelete(id);
  assert.equal(first.status, 'deleted');
  assert.equal(fs.existsSync(sessionDir), false);
  assert.ok(decisions.listTrash().some((item) => item.id === id));
  const result = decisions.permanentDelete(id);
  assert.equal(result.status, 'permanently-deleted');
  assert.equal(result.restorable, false);
  assert.equal(decisions.listTrash().some((item) => item.id === id), false);
  assert.equal(decisions.getDecision(id).decision, 'keepBoth');
});
