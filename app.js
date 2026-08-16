'use strict';
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const homey_1 = __importDefault(require("homey"));
const diagnostic_log_1 = require("./lib/diagnostic-log");
class MyApp extends homey_1.default.App {
    constructor() {
        super(...arguments);
        this.diagnosticFlushTimer = null;
        this.deviceStatuses = new Map();
    }
    /**
     * onInit is called when the app is initialized.
     */
    async onInit() {
        this.diagnostics = new diagnostic_log_1.DiagnosticLog(250, this.homey.settings.get('flexit_diagnostics'));
        this.log('Flexit Nordic BACnet app has been initialized');
        this.recordDiagnostic('info', 'Flexit Nordic BACnet app started');
        // Register Flow action: set_ventilation_mode
        const setModeAction = this.homey.flow.getActionCard('set_ventilation_mode');
        setModeAction.registerRunListener(async (args) => {
            const { device, mode } = args;
            this.log(`Flow action: Setting ventilation mode to ${mode}`);
            await device.setVentilationMode(mode, {
                source: 'homey_flow',
                sourceDetail: 'Flow card set_ventilation_mode',
            });
        });
        // Register Flow condition: ventilation_mode_is
        const modeCondition = this.homey.flow.getConditionCard('ventilation_mode_is');
        modeCondition.registerRunListener(async (args) => {
            const { device, mode } = args;
            const currentMode = device.getCapabilityValue('flexit_mode');
            this.log(`Flow condition: Current mode is ${currentMode}, checking against ${mode}`);
            return currentMode === mode;
        });
        // Register Flow trigger: ventilation_mode_changed
        // This will be triggered from the device when mode changes
        this.homey.flow.getDeviceTriggerCard('ventilation_mode_changed');
        this.log('Flow cards registered');
    }
    recordDiagnostic(level, message, details) {
        const entry = this.diagnostics.add(level, message, details);
        this.scheduleDiagnosticFlush();
        void this.homey.api.realtime('flexit_diagnostics_updated', { at: entry.at })
            .catch(() => { });
        return entry;
    }
    updateDeviceDiagnosticStatus(status) {
        this.deviceStatuses.set(status.id, status);
        void this.homey.api.realtime('flexit_diagnostics_updated', { at: status.updatedAt })
            .catch(() => { });
    }
    getDiagnosticSnapshot() {
        return {
            generatedAt: new Date().toISOString(),
            devices: Array.from(this.deviceStatuses.values()),
            entries: this.diagnostics.list(),
        };
    }
    clearDiagnostics() {
        this.diagnostics.clear();
        this.flushDiagnostics();
        this.recordDiagnostic('info', 'Diagnostic history cleared');
        return this.getDiagnosticSnapshot();
    }
    async onUninit() {
        if (this.diagnosticFlushTimer) {
            this.homey.clearTimeout(this.diagnosticFlushTimer);
            this.diagnosticFlushTimer = null;
        }
        this.flushDiagnostics();
    }
    scheduleDiagnosticFlush() {
        if (this.diagnosticFlushTimer)
            return;
        this.diagnosticFlushTimer = this.homey.setTimeout(() => {
            this.diagnosticFlushTimer = null;
            this.flushDiagnostics();
        }, 1500);
    }
    flushDiagnostics() {
        this.homey.settings.set('flexit_diagnostics', this.diagnostics.list());
    }
    errorMessage(error) {
        return error instanceof Error ? error.message : String(error);
    }
}
module.exports = MyApp;
