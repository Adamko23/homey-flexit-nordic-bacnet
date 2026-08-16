export type ModeCommandSource = 'homey_flow' | 'homey_control';
export type ModeChangeSource = ModeCommandSource | 'external';

export interface ModeCommandContext {
  source: ModeCommandSource;
  sourceDetail?: string;
}

export interface PendingModeCommand extends ModeCommandContext {
  id: string;
  requestedAt: string;
  requestedAtMs: number;
  previousMode: string | null;
  targetMode: string;
}

export interface ModeObservation {
  source: ModeChangeSource;
  sourceDetail?: string;
  requestId?: string;
  requestedAt?: string;
  requestedMode?: string;
  previousMode: string | null;
  actualMode: string;
  changed: boolean;
  matchedRequest: boolean;
  supersededRequestId?: string;
}

export class ModeAuditTracker {
  private pending: PendingModeCommand | null = null;
  private sequence = 0;

  constructor(private readonly confirmationWindowMs = 120000) {}

  begin(
    targetMode: string,
    previousMode: string | null,
    context: ModeCommandContext,
    now = Date.now(),
  ): PendingModeCommand {
    this.sequence += 1;
    this.pending = {
      id: `${now}-${this.sequence}`,
      requestedAt: new Date(now).toISOString(),
      requestedAtMs: now,
      previousMode,
      targetMode,
      ...context,
    };
    return { ...this.pending };
  }

  fail(requestId: string): void {
    if (this.pending?.id === requestId) this.pending = null;
  }

  observe(
    previousMode: string | null,
    actualMode: string,
    now = Date.now(),
  ): ModeObservation | null {
    const pending = this.pending;
    const pendingIsFresh = Boolean(
      pending
      && now >= pending.requestedAtMs
      && now - pending.requestedAtMs <= this.confirmationWindowMs,
    );

    if (pending && !pendingIsFresh) this.pending = null;

    if (pending && pendingIsFresh && pending.targetMode === actualMode) {
      this.pending = null;
      return {
        source: pending.source,
        sourceDetail: pending.sourceDetail,
        requestId: pending.id,
        requestedAt: pending.requestedAt,
        requestedMode: pending.targetMode,
        previousMode,
        actualMode,
        changed: previousMode !== actualMode,
        matchedRequest: true,
      };
    }

    if (previousMode !== actualMode) {
      if (pending && pendingIsFresh) this.pending = null;
      return {
        source: 'external',
        previousMode,
        actualMode,
        changed: true,
        matchedRequest: false,
        supersededRequestId: pending && pendingIsFresh ? pending.id : undefined,
      };
    }

    return null;
  }
}
