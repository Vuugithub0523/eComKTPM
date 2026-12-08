export type RetryOptions = Readonly<{
  attempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}>;

// Retry: repeat transient gateway calls with bounded exponential backoff.
export class Retrier {
  constructor(
    private readonly options: RetryOptions = {
      attempts: 3,
      baseDelayMs: 100,
      maxDelayMs: 1_000,
    },
    private readonly sleep: (milliseconds: number) => Promise<void> = (
      milliseconds,
    ) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  ) {
    if (
      options.attempts < 1 ||
      options.baseDelayMs < 0 ||
      options.maxDelayMs < options.baseDelayMs
    ) {
      throw new Error('Invalid retry configuration');
    }
  }

  async execute<T>(
    operation: () => Promise<T>,
    retryable: (error: unknown) => boolean = () => true,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        if (attempt >= this.options.attempts || !retryable(error)) throw error;
        const delay = Math.min(
          this.options.baseDelayMs * 2 ** (attempt - 1),
          this.options.maxDelayMs,
        );
        await this.sleep(delay);
      }
    }
  }
}
