'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { ModeAuditTracker } = require('../.homeybuild/lib/mode-audit');

test('mode audit attributes a confirmed change to its Homey Flow request', () => {
  const tracker = new ModeAuditTracker(120000);
  const request = tracker.begin('away', 'home', {
    source: 'homey_flow',
    sourceDetail: 'Flow card set_ventilation_mode',
  }, 1000);

  assert.equal(tracker.observe('home', 'home', 2000), null);
  assert.deepEqual(tracker.observe('home', 'away', 3000), {
    source: 'homey_flow',
    sourceDetail: 'Flow card set_ventilation_mode',
    requestId: request.id,
    requestedAt: request.requestedAt,
    requestedMode: 'away',
    previousMode: 'home',
    actualMode: 'away',
    changed: true,
    matchedRequest: true,
  });
});

test('mode audit identifies unrequested and expired changes as external', () => {
  const tracker = new ModeAuditTracker(1000);

  assert.deepEqual(tracker.observe('home', 'high', 500), {
    source: 'external',
    previousMode: 'home',
    actualMode: 'high',
    changed: true,
    matchedRequest: false,
    supersededRequestId: undefined,
  });

  tracker.begin('away', 'high', { source: 'homey_control' }, 1000);
  assert.deepEqual(tracker.observe('high', 'away', 2501), {
    source: 'external',
    previousMode: 'high',
    actualMode: 'away',
    changed: true,
    matchedRequest: false,
    supersededRequestId: undefined,
  });
});

test('failed commands are not later attributed to Homey', () => {
  const tracker = new ModeAuditTracker();
  const request = tracker.begin('away', 'home', { source: 'homey_control' }, 1000);
  tracker.fail(request.id);

  assert.equal(tracker.observe('home', 'home', 2000), null);
  assert.equal(tracker.observe('home', 'away', 3000)?.source, 'external');
});

test('reselecting the current mode is still attributed to its Homey command', () => {
  const tracker = new ModeAuditTracker();
  const request = tracker.begin('home', 'home', {
    source: 'homey_control',
    sourceDetail: 'Capability flexit_mode',
  }, 1000);

  assert.deepEqual(tracker.observe('home', 'home', 2000), {
    source: 'homey_control',
    sourceDetail: 'Capability flexit_mode',
    requestId: request.id,
    requestedAt: request.requestedAt,
    requestedMode: 'home',
    previousMode: 'home',
    actualMode: 'home',
    changed: false,
    matchedRequest: true,
  });
});
