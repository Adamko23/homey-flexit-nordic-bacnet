'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { DiagnosticLog } = require('../.homeybuild/lib/diagnostic-log');

test('diagnostic log preserves valid history and enforces its ring-buffer limit', () => {
  const log = new DiagnosticLog(2, [
    { id: 'old', at: '2026-01-01T00:00:00.000Z', level: 'info', message: 'old' },
    { invalid: true },
  ]);

  log.add('change', 'mode changed', { mode: 'home' });
  log.add('error', 'connection lost');

  const entries = log.list();
  assert.equal(entries.length, 2);
  assert.equal(entries[0].message, 'mode changed');
  assert.deepEqual(entries[0].details, { mode: 'home' });
  assert.equal(entries[1].level, 'error');
});

test('diagnostic log returns copies and can be cleared', () => {
  const log = new DiagnosticLog(5);
  log.add('info', 'started', { address: '192.0.2.10' });

  const firstRead = log.list();
  firstRead[0].message = 'mutated';
  firstRead[0].details.address = 'changed';

  assert.equal(log.list()[0].message, 'started');
  assert.equal(log.list()[0].details.address, '192.0.2.10');
  log.clear();
  assert.deepEqual(log.list(), []);
});
