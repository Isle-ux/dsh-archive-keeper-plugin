const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const createMemoryAtlas = require('../lib/memory.cjs');

function fixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ak-memory-test-'));
  const root = path.join(base, 'archive');
  const home = path.join(base, 'home');
  fs.mkdirSync(path.join(root, 'digests'), { recursive: true });
  fs.mkdirSync(path.join(root, 'state'), { recursive: true });
  fs.mkdirSync(path.join(home, 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(home, 'storages'), { recursive: true });
  return { base, root, home };
}

function userSession(id, texts) {
  return {
    id,
    header: { createdAt: Date.now() },
    deriveMessages: () => texts.map((text) => ({
      role: 'user',
      content: [{ type: 'text', text }],
    })),
  };
}

test('live turn updates preserve and rebuild turn atoms', () => {
  const { base, root, home } = fixture();
  try {
    const atlas = createMemoryAtlas({ root, dshHome: home, log: () => {} });
    atlas.updateFromSession(userSession('session-test-live', ['帮我整理星港笔记的归档结构']));
    let graph = atlas.graph(20);
    assert.ok(graph.nodes.length > 0);
    assert.equal(graph.nodes.reduce((n, node) => n + (node.turnCount || 0), 0), 1);

    atlas.updateFromSession(userSession('session-test-live', [
      '帮我整理星港笔记的归档结构',
      '再把潮汐耳机电流音排查加入摘要',
    ]));
    graph = atlas.graph(20);
    const turnCount = graph.nodes.reduce((n, node) => n + (node.turnCount || 0), 0);
    assert.equal(turnCount, 2);
    assert.ok(graph.nodes.some((node) => /电流|耳机/.test(node.title)));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('same-prefix turn atoms group together', () => {
  const { base, root, home } = fixture();
  try {
    const atlas = createMemoryAtlas({ root, dshHome: home, log: () => {} });
    atlas.updateFromSession(userSession('session-test-group', ['电流耳机电流音排查']));
    atlas.updateFromSession(userSession('session-test-group', ['电流耳机电流音排查', '电流手机也有杂音']));
    atlas.updateFromSession(userSession('session-test-group', ['电流耳机电流音排查', '电流手机也有杂音', '更新系统版本']));
    const graph = atlas.graph(20);
    assert.equal(graph.nodes.reduce((n, node) => n + (node.turnCount || 0), 0), 3);
    assert.ok(graph.nodes.some((node) => node.turnCount >= 2 && /电流/.test(node.title)));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('source fingerprint refreshes stale cache', async () => {
  const { base, root, home } = fixture();
  try {
    const atlas = createMemoryAtlas({ root, dshHome: home, log: () => {} });
    assert.equal(atlas.status('x').indexed, 0);
    await new Promise((resolve) => setTimeout(resolve, 20));
    fs.writeFileSync(path.join(root, 'digests', 'session-new.json'), JSON.stringify({
      id: 'session-new',
      title: '新的示例归档',
      summary: '缓存失效测试',
      keyPoints: ['新增归档'],
      userTurnCount: 1,
      createdAt: Date.now(),
    }));
    await new Promise((resolve) => setTimeout(resolve, 5200));
    let status = atlas.status('x');
    for (let i = 0; i < 30 && status.indexed !== 1; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      status = atlas.status('x');
    }
    assert.equal(status.indexed, 1);
    assert.equal(status.recent[0].title, '新的示例归档');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('clear removes derived index without deleting source data', () => {
  const { base, root, home } = fixture();
  try {
    const atlas = createMemoryAtlas({ root, dshHome: home, log: () => {} });
    atlas.updateFromSession(userSession('session-test-clear', ['导出本地摘要卡片']));
    assert.equal(atlas.status('x').indexed, 1);
    atlas.clear();
    const cleared = atlas.status('x');
    assert.equal(cleared.indexed, 0);
    assert.equal(cleared.cleared, true);
    assert.equal(atlas.graph(20).nodes.length, 0);
    assert.equal(fs.existsSync(path.join(root, 'digests')), true);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('graph clamps max sessions in host defaults via a sane request', () => {
  const { base, root, home } = fixture();
  try {
    const atlas = createMemoryAtlas({ root, dshHome: home, log: () => {} });
    const graph = atlas.graph(300);
    assert.ok(Array.isArray(graph.clusters));
    assert.ok(Array.isArray(graph.nodes));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
