"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const homey_1 = __importDefault(require("homey"));
// @ts-ignore - node-bacnet doesn't have TypeScript types
const bacnet = __importStar(require("node-bacnet"));
const connection_health_1 = require("../../lib/connection-health");
const mode_audit_1 = require("../../lib/mode-audit");
const timeline_capabilities_1 = require("../../lib/timeline-capabilities");
const DEFAULT_BACNET_PORT = 47808;
const BACNET_APDU_TIMEOUT_MS = 10000;
const POLL_INTERVAL_MS = 30000;
const UNAVAILABLE_AFTER_FAILURES = 3;
const RECREATE_CLIENT_EVERY_FAILURES = 2;
const TRANSPORT_ERROR_RECOVERY_DELAY_MS = 30000;
const SUPPLY_FAN_INDICATOR_CAPABILITY = 'measure_fan_speed.supply';
const EXTRACT_FAN_INDICATOR_CAPABILITY = 'measure_fan_speed.extract';
// BACnet Object Types
const ObjectType = {
    ANALOG_INPUT: 0,
    ANALOG_OUTPUT: 1,
    ANALOG_VALUE: 2,
    BINARY_INPUT: 3,
    BINARY_OUTPUT: 4,
    BINARY_VALUE: 5,
    MULTI_STATE_INPUT: 13,
    MULTI_STATE_OUTPUT: 14,
    MULTI_STATE_VALUE: 19,
    POSITIVE_INTEGER_VALUE: 48,
};
// BACnet Property IDs
const PropertyId = {
    PRESENT_VALUE: 85,
    OBJECT_NAME: 77,
    DESCRIPTION: 28,
};
// BACnet Application Tags for writing values
const ApplicationTag = {
    NULL: 0,
    BOOLEAN: 1,
    UNSIGNED_INTEGER: 2,
    SIGNED_INTEGER: 3,
    REAL: 4,
    DOUBLE: 5,
    OCTET_STRING: 6,
    CHARACTER_STRING: 7,
    BIT_STRING: 8,
    ENUMERATED: 9,
    DATE: 10,
    TIME: 11,
    OBJECT_IDENTIFIER: 12,
};
// Flexit Nordic BACnet Register Map
// Based on https://github.com/piotrbulinski/flexit_bacnet
const FlexitRegisters = {
    // Temperature sensors (Analog Inputs)
    OUTDOOR_TEMP: { type: ObjectType.ANALOG_INPUT, instance: 1 },
    SUPPLY_TEMP: { type: ObjectType.ANALOG_INPUT, instance: 4 },
    EXTRACT_TEMP: { type: ObjectType.ANALOG_INPUT, instance: 59 },
    EXHAUST_TEMP: { type: ObjectType.ANALOG_INPUT, instance: 11 },
    // Fan speed (Analog Output) - read current %, not setpoint
    FAN_SPEED_SUPPLY: { type: ObjectType.ANALOG_OUTPUT, instance: 3 },
    FAN_SPEED_EXHAUST: { type: ObjectType.ANALOG_OUTPUT, instance: 4 },
    // Fan setpoints per mode (Analog Value) - these are writable!
    FAN_SETPOINT_SUPPLY_HOME: { type: ObjectType.ANALOG_VALUE, instance: 1836, priority: 13 },
    FAN_SETPOINT_SUPPLY_AWAY: { type: ObjectType.ANALOG_VALUE, instance: 1837, priority: 13 },
    FAN_SETPOINT_SUPPLY_HIGH: { type: ObjectType.ANALOG_VALUE, instance: 1835, priority: 13 },
    FAN_SETPOINT_EXHAUST_HOME: { type: ObjectType.ANALOG_VALUE, instance: 1841, priority: 13 },
    FAN_SETPOINT_EXHAUST_AWAY: { type: ObjectType.ANALOG_VALUE, instance: 1842, priority: 13 },
    FAN_SETPOINT_EXHAUST_HIGH: { type: ObjectType.ANALOG_VALUE, instance: 1840, priority: 13 },
    // Ventilation mode (Multi-State Value) - only works when COMFORT_BUTTON = 1
    // Values: 1=Stop, 2=Away, 3=Home, 4=High
    VENTILATION_MODE: { type: ObjectType.MULTI_STATE_VALUE, instance: 42, priority: 13 },
    // Operation mode (read-only, shows actual current mode including fireplace etc)
    OPERATION_MODE: { type: ObjectType.MULTI_STATE_VALUE, instance: 361 },
    // Comfort button (Binary Value) - MUST be 1 to allow mode changes!
    // 0 = Away mode forced, 1 = Manual control enabled
    COMFORT_BUTTON: { type: ObjectType.BINARY_VALUE, instance: 50, priority: 13 },
    // Cooker hood (Binary Value) - activate/deactivate cooker hood mode
    COOKER_HOOD: { type: ObjectType.BINARY_VALUE, instance: 402, priority: 13 },
    // Fireplace ventilation
    FIREPLACE_VENTILATION: { type: ObjectType.MULTI_STATE_VALUE, instance: 360, priority: 13 },
    FIREPLACE_VENTILATION_RUNTIME: { type: ObjectType.POSITIVE_INTEGER_VALUE, instance: 270, priority: 13 },
    FIREPLACE_STATE: { type: ObjectType.BINARY_VALUE, instance: 400 }, // 1 = active, 0 = inactive
    // Electric heater
    HEATER_ENABLED: { type: ObjectType.BINARY_VALUE, instance: 445, priority: 13 },
    // Filter
    FILTER_POLLUTED: { type: ObjectType.BINARY_VALUE, instance: 522 },
};
// Mode mapping for VENTILATION_MODE register (42)
// Note: cooker_hood and fireplace use different registers!
const MODE_MAP = {
    'away': 2,
    'home': 3,
    'high': 4,
};
// OPERATION_MODE (361) values - read-only, shows actual state
const OPERATION_MODE_MAP = {
    1: 'away', // Off
    2: 'away', // Away
    3: 'home', // Home
    4: 'high', // High
    5: 'cooker_hood', // Cooker hood
    6: 'fireplace', // Fireplace
    7: 'high', // Temporary high
};
class FlexitDevice extends homey_1.default.Device {
    constructor() {
        super(...arguments);
        this.client = null;
        this.address = '';
        this.port = DEFAULT_BACNET_PORT;
        this.pollInterval = null;
        this.recoveryTimer = null;
        this.pollingPromise = null;
        this.recoveryPromise = null;
        this.isShuttingDown = false;
        this.lastSuccessfulPollAt = null;
        this.consecutiveFailures = 0;
        this.hasSuccessfulPoll = false;
        this.lastError = null;
        this.modeAudit = new mode_audit_1.ModeAuditTracker();
        this.connectionHealth = new connection_health_1.ConnectionHealth(UNAVAILABLE_AFTER_FAILURES, RECREATE_CLIENT_EVERY_FAILURES);
    }
    async onInit() {
        this.log('FlexitDevice initializing...');
        this.recordDiagnostic('info', 'Flexit device is initializing');
        // Migrate capabilities - remove old, add new
        await this.migrateCapabilities();
        // Get settings
        this.address = this.getSetting('address');
        this.port = this.getSetting('port') || DEFAULT_BACNET_PORT;
        if (!this.address) {
            this.error('No IP address configured');
            this.lastError = 'No IP address configured';
            this.recordDiagnostic('error', 'Flexit device has no configured IP address');
            await this.setUnavailable('Please configure IP address in device settings');
            await this.setConnectionTimelineActivity(false);
            this.reportDiagnosticStatus('disconnected');
            return;
        }
        this.log(`Connecting to Flexit at ${this.address}:${this.port}`);
        try {
            this.createBacnetClient();
        }
        catch (err) {
            this.error('Failed to create BACnet client:', err);
            this.lastError = this.getErrorMessage(err);
            this.recordDiagnostic('error', 'Failed to create BACnet client', {
                error: this.lastError,
            });
            await this.setUnavailable('Failed to initialize BACnet connection');
            this.scheduleClientRecovery('initial BACnet client creation failed');
        }
        // Register capability listeners
        this.registerCapabilityListeners();
        // Start polling for data
        await this.startPolling();
        this.log('FlexitDevice initialized successfully');
    }
    async migrateCapabilities() {
        // Remove old capabilities
        const oldCaps = ['dim', 'measure_temperature', 'measure_temperature.outside'];
        for (const cap of oldCaps) {
            if (this.hasCapability(cap)) {
                this.log(`Removing old capability: ${cap}`);
                await this.removeCapability(cap).catch(() => { });
            }
        }
        // Add new capabilities
        const newCaps = [
            'flexit_mode',
            'temp_supply',
            'temp_extract',
            'temp_exhaust',
            'temp_outdoor',
            'fan_speed_supply',
            'fan_speed_extract',
            SUPPLY_FAN_INDICATOR_CAPABILITY,
            EXTRACT_FAN_INDICATOR_CAPABILITY,
            ...timeline_capabilities_1.TIMELINE_CAPABILITIES,
        ];
        for (const cap of newCaps) {
            if (!this.hasCapability(cap)) {
                this.log(`Adding new capability: ${cap}`);
                await this.addCapability(cap).catch(() => { });
            }
        }
    }
    registerCapabilityListeners() {
        // Ventilation mode control
        if (this.hasCapability('flexit_mode')) {
            this.registerCapabilityListener('flexit_mode', async (value) => {
                await this.setVentilationMode(value, {
                    source: 'homey_control',
                    sourceDetail: 'Capability flexit_mode',
                });
            });
        }
    }
    // Public method for setting ventilation mode (used by Flow actions too)
    async setVentilationMode(mode, context = {
        source: 'homey_control',
        sourceDetail: 'Capability flexit_mode',
    }) {
        this.log(`Setting ventilation mode to: ${mode}`);
        const previousModeValue = this.getCapabilityValue('flexit_mode');
        const previousMode = typeof previousModeValue === 'string' ? previousModeValue : null;
        const request = this.modeAudit.begin(mode, previousMode, context);
        try {
            // First, enable manual control via Comfort Button (MUST be 1 to change mode!)
            this.log('Enabling comfort button for manual control...');
            await this.writeBacnetValue(FlexitRegisters.COMFORT_BUTTON, ApplicationTag.ENUMERATED, 1);
            await this.delay(300);
            // Deactivate any special modes first (fireplace, cooker hood)
            // This is needed because fireplace/cooker hood block normal mode changes
            try {
                this.log('Deactivating cooker hood if active...');
                await this.writeBacnetValue(FlexitRegisters.COOKER_HOOD, ApplicationTag.ENUMERATED, 0);
            }
            catch {
                // Ignore errors
            }
            // For fireplace, we need to set runtime to 0 to stop it
            try {
                this.log('Stopping fireplace if active...');
                await this.writeBacnetValue(FlexitRegisters.FIREPLACE_VENTILATION_RUNTIME, ApplicationTag.UNSIGNED_INTEGER, 0);
            }
            catch {
                // Ignore errors
            }
            await this.delay(500); // Wait for deactivation
            // Handle special modes (cooker_hood and fireplace) differently
            if (mode === 'cooker_hood') {
                // Activate cooker hood mode
                this.log('Activating cooker hood mode...');
                await this.writeBacnetValue(FlexitRegisters.COOKER_HOOD, ApplicationTag.ENUMERATED, 1);
            }
            else if (mode === 'fireplace') {
                // Trigger fireplace ventilation (set runtime first, then trigger)
                this.log('Activating fireplace mode...');
                // Set fireplace runtime to 30 minutes (default)
                await this.writeBacnetValue(FlexitRegisters.FIREPLACE_VENTILATION_RUNTIME, ApplicationTag.UNSIGNED_INTEGER, 30);
                await this.delay(200);
                // Trigger fireplace mode (value 2 = trigger)
                await this.writeBacnetValue(FlexitRegisters.FIREPLACE_VENTILATION, ApplicationTag.UNSIGNED_INTEGER, 2);
            }
            else {
                // Standard modes (away, home, high)
                const modeValue = MODE_MAP[mode];
                if (modeValue === undefined) {
                    throw new Error(`Unknown mode: ${mode}`);
                }
                // Set the ventilation mode
                this.log(`Writing ventilation mode value: ${modeValue}`);
                await this.writeBacnetValue(FlexitRegisters.VENTILATION_MODE, ApplicationTag.UNSIGNED_INTEGER, modeValue);
            }
            this.log(`Ventilation mode set to ${mode}`);
            this.recordDiagnostic('change', `Príkaz na zmenu programu ${previousMode || 'neznámy'} → ${mode} bol odoslaný`, {
                event: 'mode_command',
                requestId: request.id,
                source: request.source,
                sourceDetail: request.sourceDetail,
                previousMode,
                requestedMode: mode,
                result: 'command_sent',
            });
        }
        catch (err) {
            this.error('Failed to set ventilation mode:', err);
            this.modeAudit.fail(request.id);
            this.recordDiagnostic('error', `Zmena programu ${previousMode || 'neznámy'} → ${mode} zlyhala`, {
                event: 'mode_command',
                requestId: request.id,
                source: request.source,
                sourceDetail: request.sourceDetail,
                previousMode,
                requestedMode: mode,
                result: 'failed',
                error: this.getErrorMessage(err),
            });
            throw err;
        }
    }
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    async startPolling() {
        // Initial poll
        await this.pollDeviceData();
        if (this.isShuttingDown) {
            return;
        }
        // Set up interval polling every 30 seconds
        this.pollInterval = this.homey.setInterval(() => {
            void this.pollDeviceData().catch((err) => {
                this.error('Unexpected polling failure:', err);
            });
        }, POLL_INTERVAL_MS);
    }
    pollDeviceData() {
        if (this.pollingPromise) {
            return this.pollingPromise;
        }
        this.pollingPromise = this.performPoll()
            .finally(() => {
            this.pollingPromise = null;
        });
        return this.pollingPromise;
    }
    async performPoll() {
        if (this.isShuttingDown) {
            return false;
        }
        try {
            // Read all temperatures
            const supplyTemp = await this.readBacnetValue(FlexitRegisters.SUPPLY_TEMP);
            const extractTemp = await this.readBacnetValue(FlexitRegisters.EXTRACT_TEMP);
            const exhaustTemp = await this.readBacnetValue(FlexitRegisters.EXHAUST_TEMP);
            const outdoorTemp = await this.readBacnetValue(FlexitRegisters.OUTDOOR_TEMP);
            // Read fan speeds
            const supplyFan = await this.readBacnetValue(FlexitRegisters.FAN_SPEED_SUPPLY);
            const extractFan = await this.readBacnetValue(FlexitRegisters.FAN_SPEED_EXHAUST);
            // Update temperature capabilities
            if (supplyTemp !== null && this.hasCapability('temp_supply')) {
                await this.setCapabilityValue('temp_supply', Math.round(supplyTemp * 10) / 10);
            }
            if (extractTemp !== null && this.hasCapability('temp_extract')) {
                await this.setCapabilityValue('temp_extract', Math.round(extractTemp * 10) / 10);
            }
            if (exhaustTemp !== null && this.hasCapability('temp_exhaust')) {
                await this.setCapabilityValue('temp_exhaust', Math.round(exhaustTemp * 10) / 10);
            }
            if (outdoorTemp !== null && this.hasCapability('temp_outdoor')) {
                await this.setCapabilityValue('temp_outdoor', Math.round(outdoorTemp * 10) / 10);
            }
            // Update fan speed capabilities
            if (supplyFan !== null && this.hasCapability('fan_speed_supply')) {
                await this.setCapabilityValue('fan_speed_supply', Math.round(supplyFan));
            }
            if (supplyFan !== null) {
                await this.setIndicatorCapabilityValue(SUPPLY_FAN_INDICATOR_CAPABILITY, Math.round(supplyFan));
            }
            if (extractFan !== null && this.hasCapability('fan_speed_extract')) {
                await this.setCapabilityValue('fan_speed_extract', Math.round(extractFan));
            }
            if (extractFan !== null) {
                await this.setIndicatorCapabilityValue(EXTRACT_FAN_INDICATOR_CAPABILITY, Math.round(extractFan));
            }
            // Read current mode from OPERATION_MODE (361) - shows actual state including fireplace/cooker
            try {
                const operationMode = await this.readBacnetValue(FlexitRegisters.OPERATION_MODE);
                if (operationMode !== null && this.hasCapability('flexit_mode')) {
                    const modeStr = OPERATION_MODE_MAP[operationMode] || 'home';
                    const previousModeValue = this.getCapabilityValue('flexit_mode');
                    const previousMode = typeof previousModeValue === 'string' ? previousModeValue : null;
                    const observation = this.modeAudit.observe(previousMode, modeStr);
                    if (previousMode !== modeStr) {
                        await this.setCapabilityValue('flexit_mode', modeStr);
                        // Trigger Flow when mode changes
                        await this.homey.flow.getDeviceTriggerCard('ventilation_mode_changed')
                            .trigger(this, { mode: modeStr })
                            .catch((err) => this.error('Failed to trigger flow:', err));
                    }
                    if (observation) {
                        const message = observation.matchedRequest
                            ? observation.changed
                                ? `Program bol zmenený ${previousMode || 'neznámy'} → ${modeStr}`
                                : `Program ${modeStr} bol potvrdený bez zmeny`
                            : `Program bol externe zmenený ${previousMode || 'neznámy'} → ${modeStr}`;
                        this.recordDiagnostic('change', message, {
                            event: 'mode_change',
                            requestId: observation.requestId,
                            source: observation.source,
                            sourceDetail: observation.sourceDetail,
                            previousMode,
                            requestedMode: observation.requestedMode,
                            actualMode: modeStr,
                            result: observation.matchedRequest
                                ? observation.changed ? 'confirmed' : 'confirmed_no_change'
                                : 'external_change',
                            supersededRequestId: observation.supersededRequestId,
                        });
                        if (observation.changed) {
                            await this.recordModeTimelineActivity(modeStr, observation.source);
                        }
                    }
                }
            }
            catch (e) {
                // Mode might not be readable
                this.log('Could not read operation mode:', e);
            }
            const previousFailures = this.connectionHealth.recordSuccess();
            this.consecutiveFailures = 0;
            this.lastError = null;
            this.lastSuccessfulPollAt = Date.now();
            if (!this.hasSuccessfulPoll) {
                this.hasSuccessfulPoll = true;
                this.recordDiagnostic('info', `BACnet connection established to ${this.address}:${this.port}`);
            }
            else if (previousFailures > 0) {
                this.log(`BACnet communication recovered after ${previousFailures} failed poll(s)`);
                this.recordDiagnostic('info', `BACnet communication recovered after ${previousFailures} failed poll(s)`);
            }
            if (!this.getAvailable()) {
                await this.setAvailable();
            }
            await this.setConnectionTimelineActivity(true);
            this.reportDiagnosticStatus('connected');
            return true;
        }
        catch (err) {
            if (this.isShuttingDown) {
                return false;
            }
            const errorMessage = this.getErrorMessage(err);
            const decision = this.connectionHealth.recordFailure();
            this.consecutiveFailures = decision.consecutiveFailures;
            this.lastError = errorMessage;
            const lastSuccessDescription = this.lastSuccessfulPollAt === null
                ? 'no successful poll yet'
                : `last success ${Math.round((Date.now() - this.lastSuccessfulPollAt) / 1000)}s ago`;
            this.error(`Polling error ${decision.consecutiveFailures}/${UNAVAILABLE_AFTER_FAILURES} (${lastSuccessDescription}):`, err);
            if (decision.consecutiveFailures === 1) {
                this.recordDiagnostic('warning', 'BACnet poll failed; waiting for confirmation before marking unavailable', {
                    error: errorMessage,
                });
            }
            if (decision.shouldMarkUnavailable && this.getAvailable()) {
                await this.setUnavailable(errorMessage);
                await this.setConnectionTimelineActivity(false);
                this.recordDiagnostic('error', `Flexit marked unavailable after ${decision.consecutiveFailures} failed polls`, {
                    error: errorMessage,
                });
            }
            if (decision.shouldRecreateClient) {
                try {
                    await this.recoverBacnetClient(`${decision.consecutiveFailures} consecutive poll failures`);
                }
                catch (recoveryError) {
                    this.error('Failed to recreate BACnet client:', recoveryError);
                }
            }
            this.reportDiagnosticStatus(decision.shouldMarkUnavailable ? 'disconnected' : 'recovering');
            return false;
        }
    }
    createBacnetClient() {
        if (this.isShuttingDown) {
            throw new Error('Cannot create BACnet client while device is shutting down');
        }
        const client = new bacnet.default({
            apduTimeout: BACNET_APDU_TIMEOUT_MS,
            port: this.port,
        });
        client.on('error', (err) => {
            // Ignore late events from a client that has already been replaced.
            if (this.isShuttingDown || this.client !== client) {
                return;
            }
            this.error('BACnet transport error:', err);
            this.lastError = this.getErrorMessage(err);
            this.recordDiagnostic('error', 'BACnet transport error', { error: this.lastError });
            this.reportDiagnosticStatus('recovering');
            this.scheduleClientRecovery('BACnet transport error');
        });
        this.client = client;
    }
    closeBacnetClient() {
        const client = this.client;
        this.client = null;
        if (!client) {
            return;
        }
        try {
            client.close();
        }
        catch (err) {
            this.log('BACnet client was already closed:', this.getErrorMessage(err));
        }
    }
    scheduleClientRecovery(reason) {
        if (this.isShuttingDown || this.recoveryTimer || this.recoveryPromise) {
            return;
        }
        this.recoveryTimer = this.homey.setTimeout(() => {
            this.recoveryTimer = null;
            void this.recoverBacnetClient(reason).catch((err) => {
                this.error('Scheduled BACnet client recovery failed:', err);
            });
        }, TRANSPORT_ERROR_RECOVERY_DELAY_MS);
    }
    async recoverBacnetClient(reason) {
        if (this.isShuttingDown) {
            return;
        }
        if (this.recoveryPromise) {
            return this.recoveryPromise;
        }
        if (this.recoveryTimer) {
            this.homey.clearTimeout(this.recoveryTimer);
            this.recoveryTimer = null;
        }
        this.recoveryPromise = Promise.resolve().then(() => {
            if (this.isShuttingDown) {
                return;
            }
            this.log(`Recreating BACnet client: ${reason}`);
            this.recordDiagnostic('warning', `Recreating BACnet client: ${reason}`);
            this.closeBacnetClient();
            this.createBacnetClient();
        });
        try {
            await this.recoveryPromise;
        }
        finally {
            this.recoveryPromise = null;
        }
    }
    getBacnetReceiver() {
        return this.port === DEFAULT_BACNET_PORT
            ? this.address
            : `${this.address}:${this.port}`;
    }
    async recordModeTimelineActivity(mode, source) {
        const capability = (0, timeline_capabilities_1.modeTimelineCapability)(mode, source);
        if (!capability || !this.hasCapability(capability))
            return;
        const currentValue = this.getCapabilityValue(capability) === true;
        try {
            await this.setCapabilityValue(capability, !currentValue);
        }
        catch (err) {
            this.error('Failed to record mode change in Timeline:', err);
        }
    }
    async setIndicatorCapabilityValue(capability, value) {
        if (!this.hasCapability(capability))
            return;
        try {
            await this.setCapabilityValue(capability, value);
        }
        catch (err) {
            this.error(`Failed to update optional status indicator ${capability}:`, err);
        }
    }
    async setConnectionTimelineActivity(connected) {
        if (!this.hasCapability(timeline_capabilities_1.CONNECTION_TIMELINE_CAPABILITY))
            return;
        if (this.getCapabilityValue(timeline_capabilities_1.CONNECTION_TIMELINE_CAPABILITY) === connected)
            return;
        try {
            await this.setCapabilityValue(timeline_capabilities_1.CONNECTION_TIMELINE_CAPABILITY, connected);
        }
        catch (err) {
            this.error('Failed to record BACnet connection state in Timeline:', err);
        }
    }
    getErrorMessage(err) {
        return err instanceof Error ? err.message : 'Communication error';
    }
    diagnosticsApp() {
        return this.homey.app || null;
    }
    recordDiagnostic(level, message, details = {}) {
        const getName = this.getName;
        this.diagnosticsApp()?.recordDiagnostic?.(level, message, {
            device: typeof getName === 'function' ? getName.call(this) : 'Flexit',
            address: this.address || undefined,
            ...details,
        });
    }
    reportDiagnosticStatus(connection) {
        const device = this;
        const id = typeof device.getId === 'function' ? device.getId.call(this) : this.address || 'flexit';
        const name = typeof device.getName === 'function' ? device.getName.call(this) : 'Flexit';
        const values = {};
        for (const capability of [
            'flexit_mode',
            'temp_supply',
            'temp_extract',
            'temp_exhaust',
            'temp_outdoor',
            'fan_speed_supply',
            'fan_speed_extract',
        ]) {
            if (this.hasCapability(capability))
                values[capability] = this.getCapabilityValue(capability);
        }
        this.diagnosticsApp()?.updateDeviceDiagnosticStatus?.({
            id,
            name,
            address: this.address,
            port: this.port,
            available: this.getAvailable(),
            connection,
            lastSuccessfulPollAt: this.lastSuccessfulPollAt
                ? new Date(this.lastSuccessfulPollAt).toISOString()
                : null,
            consecutiveFailures: this.consecutiveFailures,
            lastError: this.lastError,
            values,
            updatedAt: new Date().toISOString(),
        });
    }
    readBacnetValue(register) {
        return new Promise((resolve, reject) => {
            if (!this.client) {
                reject(new Error('BACnet client not initialized'));
                return;
            }
            const objectId = { type: register.type, instance: register.instance };
            const client = this.client;
            client.readProperty(this.getBacnetReceiver(), objectId, PropertyId.PRESENT_VALUE, (err, result) => {
                if (err) {
                    this.error(`Read error for ${register.type}:${register.instance}:`, err);
                    reject(err);
                    return;
                }
                if (!result || !result.values || !result.values[0]) {
                    this.log(`No data for ${register.type}:${register.instance}`);
                    resolve(null);
                    return;
                }
                const value = result.values[0].value;
                this.log(`Read ${register.type}:${register.instance} = ${value}`);
                resolve(value);
            });
        });
    }
    writeBacnetValue(register, valueType, value) {
        return new Promise((resolve, reject) => {
            if (!this.client) {
                reject(new Error('BACnet client not initialized'));
                return;
            }
            const objectId = { type: register.type, instance: register.instance };
            const values = [{ type: valueType, value: value }];
            // Use priority from register definition, default to 13 for Flexit
            const options = { priority: register.priority || 13 };
            this.log(`Writing ${register.type}:${register.instance} = ${value} (priority: ${options.priority}, tag: ${valueType})`);
            const client = this.client;
            client.writeProperty(this.getBacnetReceiver(), objectId, PropertyId.PRESENT_VALUE, values, options, (err) => {
                if (err) {
                    this.error(`Write error for ${register.type}:${register.instance}:`, err);
                    reject(err);
                    return;
                }
                this.log(`Successfully wrote ${register.type}:${register.instance} = ${value}`);
                resolve();
            });
        });
    }
    async onSettings({ oldSettings: _oldSettings, newSettings, changedKeys }) {
        this.log('Settings changed:', changedKeys);
        this.recordDiagnostic('change', `Device settings changed: ${changedKeys.join(', ')}`);
        if (changedKeys.includes('address') || changedKeys.includes('port')) {
            // Reconnect with new settings
            if (this.pollingPromise) {
                await this.pollingPromise;
            }
            this.address = String(newSettings.address || '').trim();
            this.port = newSettings.port || DEFAULT_BACNET_PORT;
            if (!this.address) {
                throw new Error('IP address is required');
            }
            try {
                this.connectionHealth.reset();
                await this.recoverBacnetClient('connection settings changed');
                await this.pollDeviceData();
                this.recordDiagnostic('info', `BACnet connection settings updated to ${this.address}:${this.port}`);
                return 'Connection updated successfully';
            }
            catch {
                throw new Error('Failed to connect with new settings');
            }
        }
    }
    async onDeleted() {
        this.log('FlexitDevice deleted');
        this.recordDiagnostic('info', 'Flexit device deleted');
        this.cleanup();
    }
    async onUninit() {
        this.log('FlexitDevice uninitializing');
        this.recordDiagnostic('info', 'Flexit device is stopping');
        this.cleanup();
    }
    cleanup() {
        if (this.isShuttingDown) {
            return;
        }
        this.isShuttingDown = true;
        // Stop polling
        if (this.pollInterval) {
            this.homey.clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        if (this.recoveryTimer) {
            this.homey.clearTimeout(this.recoveryTimer);
            this.recoveryTimer = null;
        }
        this.closeBacnetClient();
    }
}
module.exports = FlexitDevice;
