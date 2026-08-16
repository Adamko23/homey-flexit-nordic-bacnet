'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { ConnectionHealth } = require('../.homeybuild/lib/connection-health');

test('one transient timeout does not make the device unavailable', () => {
  const health = new ConnectionHealth(3, 2);

  assert.deepEqual(health.recordFailure(), {
    consecutiveFailures: 1,
    shouldMarkUnavailable: false,
    shouldRecreateClient: false,
  });
});

test('the client is recreated after two failures and availability changes after three', () => {
  const health = new ConnectionHealth(3, 2);

  health.recordFailure();
  assert.deepEqual(health.recordFailure(), {
    consecutiveFailures: 2,
    shouldMarkUnavailable: false,
    shouldRecreateClient: true,
  });
  assert.deepEqual(health.recordFailure(), {
    consecutiveFailures: 3,
    shouldMarkUnavailable: true,
    shouldRecreateClient: false,
  });
});

test('continued outages periodically recreate the client without losing the total failure count', () => {
  const health = new ConnectionHealth(3, 2);

  health.recordFailure();
  health.recordFailure();
  health.recordFailure();
  assert.deepEqual(health.recordFailure(), {
    consecutiveFailures: 4,
    shouldMarkUnavailable: true,
    shouldRecreateClient: true,
  });
});

test('a successful poll resets both availability and recovery counters', () => {
  const health = new ConnectionHealth(3, 2);

  health.recordFailure();
  health.recordFailure();
  assert.equal(health.recordSuccess(), 2);
  assert.deepEqual(health.recordFailure(), {
    consecutiveFailures: 1,
    shouldMarkUnavailable: false,
    shouldRecreateClient: false,
  });
});
