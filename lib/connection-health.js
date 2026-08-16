"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConnectionHealth = void 0;
/**
 * Keeps short BACnet/UDP packet loss separate from a sustained connection loss.
 */
class ConnectionHealth {
    constructor(unavailableAfterFailures, recreateClientEveryFailures) {
        this.unavailableAfterFailures = unavailableAfterFailures;
        this.recreateClientEveryFailures = recreateClientEveryFailures;
        this.consecutiveFailures = 0;
        this.failuresSinceClientRecovery = 0;
        if (unavailableAfterFailures < 1 || recreateClientEveryFailures < 1) {
            throw new Error('Connection health thresholds must be positive');
        }
    }
    recordFailure() {
        this.consecutiveFailures += 1;
        this.failuresSinceClientRecovery += 1;
        const shouldRecreateClient = this.failuresSinceClientRecovery >= this.recreateClientEveryFailures;
        if (shouldRecreateClient) {
            this.failuresSinceClientRecovery = 0;
        }
        return {
            consecutiveFailures: this.consecutiveFailures,
            shouldMarkUnavailable: this.consecutiveFailures >= this.unavailableAfterFailures,
            shouldRecreateClient,
        };
    }
    recordSuccess() {
        const previousFailures = this.consecutiveFailures;
        this.reset();
        return previousFailures;
    }
    reset() {
        this.consecutiveFailures = 0;
        this.failuresSinceClientRecovery = 0;
    }
}
exports.ConnectionHealth = ConnectionHealth;
