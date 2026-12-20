const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('all host routes declare auth required', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', 'lib', 'index.js'), 'utf8');
  const routes = [...source.matchAll(/webServer\.register\(\{([\s\S]*?)\n\s*\}\);/g)];
  assert.ok(routes.length >= 16, `expected at least 16 routes, got ${routes.length}`);
  for (const route of routes) {
    assert.match(route[1], /auth:\s*'required'/);
  }
});

test('memory graph max is bounded in the host route', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', 'lib', 'index.js'), 'utf8');
  assert.match(source, /Math\.min\(300,\s*Math\.max\(1,\s*Math\.floor\(requested\)\)\)/);
  assert.match(source, /body\.action === 'clear'/);
  assert.match(source, /deleteFiles === true/);
  assert.match(source, /confirm !== true/);
});
