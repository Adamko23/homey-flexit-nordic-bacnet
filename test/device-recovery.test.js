'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const test = require('node:test');
const {
  CONNECTION_TIMELINE_CAPABILITY,
  TIMELINE_CAPABILITIES,
} = require('../.homeybuild/lib/timeline-capabilities');

class MockHomeyDevice {
  constructor() {
    this.available = true;
    this.availableChanges = [];
    this.capabilities = new Set([
      'flexit_mode',
      'temp_supply',
      'temp_extract',
      'temp_exhaust',
      'temp_outdoor',
      'fan_speed_supply',
      'fan_speed_extract',
      'measure_fan_speed.supply',
      'measure_fan_speed.extract',
      ...TIMELINE_CAPABILITIES,
    ]);
    this.capabilityValues = new Map();
    this.scheduledTimeouts = [];
    this.homey = {
      clearInterval: () => {},
      clearTimeout: () => {},
      setInterval: () => ({ type: 'interval' }),
      setTimeout: (callback, delay) => {
        const timer = { callback, delay };
        this.scheduledTimeouts.push(timer);
        return timer;
      },
      flow: {
        getDeviceTriggerCard: () => ({ trigger: async () => {} }),
      },
    };
  }

  log() {}
  error() {}
  getAvailable() { return this.available; }
  hasCapability(capability) { return this.capabilities.has(capability); }
  getCapabilityValue(capability) { return this.capabilityValues.get(capability) ?? null; }
  async setCapabilityValue(capability, value) { this.capabilityValues.set(capability, value); }
  async setUnavailable(message) {
    this.available = false;
    this.availableChanges.push({ available: false, message });
  }
  async setAvailable() {
    this.available = true;
    this.availableChanges.push({ available: true });
  }
}

class FakeBacnetClient extends EventEmitter {
  static instances = [];
  static failReads = false;
  static receivers = [];

  constructor(options) {
    super();
    this.options = options;
    this.closed = false;
    FakeBacnetClient.instances.push(this);
  }

  readProperty(receiver, _objectId, _propertyId, callback) {
    FakeBacnetClient.receivers.push(receiver);
    Promise.resolve().then(() => {
      if (FakeBacnetClient.failReads) {
        callback(new Error('ERR_TIMEOUT'));
        return;
      }
      callback(null, { values: [{ value: 3 }] });
    });
  }

  close() {
    this.closed = true;
  }
}

const originalLoad = Module._load;
Module._load = function loadWithHomeyMocks(request, parent, isMain) {
  if (request === 'homey') {
    return { Device: MockHomeyDevice };
  }
  if (request === 'node-bacnet') {
    return FakeBacnetClient;
  }
  return originalLoad.call(this, request, parent, isMain);
};

const FlexitDevice = require('../.homeybuild/drivers/flexit_nordic/device');
Module._load = originalLoad;

function createDevice(port = 47808) {
  FakeBacnetClient.instances = [];
  FakeBacnetClient.receivers = [];
  FakeBacnetClient.failReads = false;

  const device = new FlexitDevice();
  device.address = '192.0.2.10';
  device.port = port;
  device.createBacnetClient();
  return device;
}

test('device availability uses hysteresis and recovers on the next successful poll', async () => {
  const device = createDevice();
  FakeBacnetClient.failReads = true;

  assert.equal(await device.performPoll(), false);
  assert.equal(device.available, true);
  assert.deepEqual(device.availableChanges, []);

  assert.equal(await device.performPoll(), false);
  assert.equal(device.available, true);
  assert.equal(FakeBacnetClient.instances.length, 2);
  assert.equal(FakeBacnetClient.instances[0].closed, true);

  assert.equal(await device.performPoll(), false);
  assert.equal(device.available, false);
  assert.deepEqual(device.availableChanges, [
    { available: false, message: 'ERR_TIMEOUT' },
  ]);
  assert.equal(device.capabilityValues.get(CONNECTION_TIMELINE_CAPABILITY), false);

  FakeBacnetClient.failReads = false;
  assert.equal(await device.performPoll(), true);
  assert.equal(device.available, true);
  assert.deepEqual(device.availableChanges, [
    { available: false, message: 'ERR_TIMEOUT' },
    { available: true },
  ]);
  assert.equal(device.capabilityValues.get(CONNECTION_TIMELINE_CAPABILITY), true);
  assert.equal(device.capabilityValues.get('measure_fan_speed.supply'), 3);
  assert.equal(device.capabilityValues.get('measure_fan_speed.extract'), 3);
});

test('optional UI capability failures never turn a successful BACnet poll into a failure', async () => {
  const device = createDevice();
  const originalSetCapabilityValue = device.setCapabilityValue.bind(device);
  device.setCapabilityValue = async (capability, value) => {
    if (capability.startsWith('flexit_activity_') || capability.startsWith('measure_fan_speed.')) {
      throw new Error('Optional UI capability write failed');
    }
    return originalSetCapabilityValue(capability, value);
  };

  assert.equal(await device.performPoll(), true);
  assert.equal(device.available, true);
});

test('non-default BACnet port is included in the remote receiver address', async () => {
  const device = createDevice(47809);

  assert.equal(await device.performPoll(), true);
  assert.ok(FakeBacnetClient.receivers.length >= 7);
  assert.ok(FakeBacnetClient.receivers.every(receiver => receiver === '192.0.2.10:47809'));
});

test('transport errors are handled and schedule a bounded client recovery', async () => {
  const device = createDevice();
  const firstClient = FakeBacnetClient.instances[0];

  assert.doesNotThrow(() => firstClient.emit('error', new Error('socket failure')));
  assert.equal(device.scheduledTimeouts.length, 1);
  assert.equal(device.scheduledTimeouts[0].delay, 30000);

  device.scheduledTimeouts[0].callback();
  await new Promise(resolve => globalThis.setImmediate(resolve));

  assert.equal(firstClient.closed, true);
  assert.equal(FakeBacnetClient.instances.length, 2);
});
