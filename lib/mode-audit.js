"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModeAuditTracker = void 0;
class ModeAuditTracker {
    constructor(confirmationWindowMs = 120000) {
        this.confirmationWindowMs = confirmationWindowMs;
        this.pending = null;
        this.sequence = 0;
    }
    begin(targetMode, previousMode, context, now = Date.now()) {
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
    fail(requestId) {
        if (this.pending?.id === requestId)
            this.pending = null;
    }
    observe(previousMode, actualMode, now = Date.now()) {
        const pending = this.pending;
        const pendingIsFresh = Boolean(pending
            && now >= pending.requestedAtMs
            && now - pending.requestedAtMs <= this.confirmationWindowMs);
        if (pending && !pendingIsFresh)
            this.pending = null;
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
            if (pending && pendingIsFresh)
                this.pending = null;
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
exports.ModeAuditTracker = ModeAuditTracker;
