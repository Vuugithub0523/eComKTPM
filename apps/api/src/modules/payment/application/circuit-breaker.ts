export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitOpenError extends Error {
  constructor() {
    super('Payment gateway circuit is open');
    this.name = 'CircuitOpenError';
  }
}

// Circuit Breaker: stop calls during an outage and allow one probe after the cooldown.
export class CircuitBreaker {
  private failures = 0;
  private openedAt?: number;
  private halfOpenProbe = false;

  constructor(
    private readonly failureThreshold = 3,
    private readonly resetTimeoutMs = 10_000,
    private readonly now: () => number = Date.now,
  ) {
    if (failureThreshold < 1 || resetTimeoutMs < 1)
      throw new Error('Invalid circuit breaker configuration');
  }

  get state(): CircuitState {
    if (this.openedAt === undefined) return 'CLOSED';
    if (this.now() - this.openedAt < this.resetTimeoutMs) return 'OPEN';
    return 'HALF_OPEN';
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    const state = this.state;
    if (state === 'OPEN' || (state === 'HALF_OPEN' && this.halfOpenProbe))
      throw new CircuitOpenError();
    if (state === 'HALF_OPEN') this.halfOpenProbe = true;
    try {
      const result = await operation();
      this.failures = 0;
      this.openedAt = undefined;
      return result;
    } catch (error) {
      this.failures += 1;
      if (state === 'HALF_OPEN' || this.failures >= this.failureThreshold)
        this.openedAt = this.now();
      throw error;
    } finally {
      this.halfOpenProbe = false;
    }
  }
}
