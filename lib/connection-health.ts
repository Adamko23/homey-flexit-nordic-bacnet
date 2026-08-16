export interface PollFailureDecision {
  consecutiveFailures: number;
  shouldMarkUnavailable: boolean;
  shouldRecreateClient: boolean;
}

/**
 * Keeps short BACnet/UDP packet loss separate from a sustained connection loss.
 */
export class ConnectionHealth {
  private consecutiveFailures = 0;
  private failuresSinceClientRecovery = 0;

  constructor(
    private readonly unavailableAfterFailures: number,
    private readonly recreateClientEveryFailures: number,
  ) {
    if (unavailableAfterFailures < 1 || recreateClientEveryFailures < 1) {
      throw new Error('Connection health thresholds must be positive');
    }
  }

  recordFailure(): PollFailureDecision {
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

  recordSuccess(): number {
    const previousFailures = this.consecutiveFailures;
    this.reset();
    return previousFailures;
  }

  reset(): void {
    this.consecutiveFailures = 0;
    this.failuresSinceClientRecovery = 0;
  }
}
