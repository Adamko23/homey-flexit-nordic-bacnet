'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.resolve('.');
const manifest = require('../app.json');

test('diagnostics API remains private and exposes read and clear routes', () => {
  assert.deepEqual(manifest.api.getDiagnostics, {
    method: 'GET',
    path: '/diagnostics',
  });
  assert.deepEqual(manifest.api.clearDiagnostics, {
    method: 'DELETE',
    path: '/diagnostics',
  });
  assert.equal(manifest.api.getDiagnostics.public, undefined);
  assert.equal(manifest.api.clearDiagnostics.public, undefined);
});

test('settings view exposes status, changes, and log as accessible tabs', () => {
  const html = fs.readFileSync(path.join(appDir, 'settings', 'index.html'), 'utf8');
  const script = fs.readFileSync(path.join(appDir, 'settings', 'settings.js'), 'utf8');

  assert.match(html, /data-origin="settings"/);
  assert.match(html, /role="tablist"/);
  assert.equal((html.match(/role="tab"/g) || []).length, 3);
  assert.match(html, /id="tab-log"/);
  assert.match(script, /Homey\.ready\(\)/);
  assert.doesNotMatch(script, /innerHTML/);
});
