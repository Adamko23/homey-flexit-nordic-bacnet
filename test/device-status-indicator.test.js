'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const manifest = require('../app.json');

const INDICATOR_CAPABILITIES = [
  'measure_fan_speed.supply',
  'measure_fan_speed.extract',
];

test('fan speed mirrors are valid selectable Homey status indicators', () => {
  const definition = manifest.capabilities.measure_fan_speed;
  const driver = manifest.drivers.find(item => item.id === 'flexit_nordic');

  assert.ok(driver);
  assert.equal(definition.type, 'number');
  assert.equal(definition.units, '%');
  assert.equal(definition.decimals, 0);
  assert.equal(definition.getable, true);
  assert.equal(definition.setable, false);
  assert.equal(definition.uiComponent, null);

  for (const capabilityId of INDICATOR_CAPABILITIES) {
    assert.ok(capabilityId.startsWith('measure_'));
    assert.ok(driver.capabilities.includes(capabilityId));
    assert.equal(driver.capabilitiesOptions[capabilityId].preventInsights, true);
    assert.equal(driver.capabilitiesOptions[capabilityId].preventTag, true);
  }
});
