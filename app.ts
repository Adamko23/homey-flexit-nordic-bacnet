'use strict';

import Homey from 'homey';
import { DiagnosticEntry, DiagnosticLevel, DiagnosticLog } from './lib/diagnostic-log';

interface DeviceDiagnosticStatus {
  id: string;
  name: string;
  address: string;
  port: number;
  available: boolean;
  connection: 'connected' | 'recovering' | 'disconnected' | 'initializing';
  lastSuccessfulPollAt: string | null;
  consecutiveFailures: number;
  lastError: string | null;
  values: Record<string, unknown>;
  updatedAt: string;
}

class MyApp extends Homey.App {

  private diagnostics!: DiagnosticLog;
  private diagnosticFlushTimer: NodeJS.Timeout | null = null;
  private readonly deviceStatuses = new Map<string, DeviceDiagnosticStatus>();

  /**
   * onInit is called when the app is initialized.
   */
  async onInit() {
    this.diagnostics = new DiagnosticLog(250, this.homey.settings.get('flexit_diagnostics'));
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

  public recordDiagnostic(
    level: DiagnosticLevel,
    message: string,
    details?: Record<string, unknown>,
  ): DiagnosticEntry {
    const entry = this.diagnostics.add(level, message, details);
    this.scheduleDiagnosticFlush();
    void this.homey.api.realtime('flexit_diagnostics_updated', { at: entry.at })
      .catch(() => {});
    return entry;
  }

  public updateDeviceDiagnosticStatus(status: DeviceDiagnosticStatus): void {
    this.deviceStatuses.set(status.id, status);
    void this.homey.api.realtime('flexit_diagnostics_updated', { at: status.updatedAt })
      .catch(() => {});
  }

  public getDiagnosticSnapshot(): {
    generatedAt: string;
    devices: DeviceDiagnosticStatus[];
    entries: DiagnosticEntry[];
  } {
    return {
      generatedAt: new Date().toISOString(),
      devices: Array.from(this.deviceStatuses.values()),
      entries: this.diagnostics.list(),
    };
  }

  public clearDiagnostics(): ReturnType<MyApp['getDiagnosticSnapshot']> {
    this.diagnostics.clear();
    this.flushDiagnostics();
    this.recordDiagnostic('info', 'Diagnostic history cleared');
    return this.getDiagnosticSnapshot();
  }

  async onUninit(): Promise<void> {
    if (this.diagnosticFlushTimer) {
      this.homey.clearTimeout(this.diagnosticFlushTimer);
      this.diagnosticFlushTimer = null;
    }
    this.flushDiagnostics();
  }

  private scheduleDiagnosticFlush(): void {
    if (this.diagnosticFlushTimer) return;
    this.diagnosticFlushTimer = this.homey.setTimeout(() => {
      this.diagnosticFlushTimer = null;
      this.flushDiagnostics();
    }, 1500);
  }

  private flushDiagnostics(): void {
    this.homey.settings.set('flexit_diagnostics', this.diagnostics.list());
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

}

module.exports = MyApp;
