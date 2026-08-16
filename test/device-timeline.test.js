'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const manifest = require('../app.json');
const {
  CONNECTION_TIMELINE_CAPABILITY,
  MODE_TIMELINE_CAPABILITIES,
  TIMELINE_CAPABILITIES,
  modeTimelineCapability,
} = require('../.homeybuild/lib/timeline-capabilities');

test('driver declares every hidden Timeline activity capability', () => {
  const driver = manifest.drivers.find(item => item.id === 'flexit_nordic');
  assert.ok(driver);
  assert.equal(TIMELINE_CAPABILITIES.length, 16);

  for (const capabilityId of TIMELINE_CAPABILITIES) {
    assert.ok(driver.capabilities.includes(capabilityId), capabilityId);
    assert.deepEqual(driver.capabilitiesOptions[capabilityId], { preventTag: true });

    const capability = manifest.capabilities[capabilityId];
    assert.ok(capability, capabilityId);
    assert.equal(capability.type, 'boolean');
    assert.equal(capability.getable, true);
    assert.equal(capability.setable, false);
    assert.equal(capability.uiComponent, null);
    assert.equal(capability.insights, true);
  }
});

test('mode Timeline activity maps mode and source to one readable event', () => {
  assert.equal(
    modeTimelineCapability('home', 'homey_flow'),
    'flexit_activity_home_homey_flow',
  );
  assert.equal(modeTimelineCapability('unsupported', 'external'), null);
  assert.equal(MODE_TIMELINE_CAPABILITIES.length, 15);

  for (const capabilityId of MODE_TIMELINE_CAPABILITIES) {
    const capability = manifest.capabilities[capabilityId];
    assert.deepEqual(capability.insightsTitleTrue, capability.insightsTitleFalse);
    assert.match(capability.insightsTitleTrue.en, /^Program → /);
    assert.match(capability.insightsTitleTrue.sk, /^Program → /);
  }

  const connection = manifest.capabilities[CONNECTION_TIMELINE_CAPABILITY];
  assert.notDeepEqual(connection.insightsTitleTrue, connection.insightsTitleFalse);
});
