export class InvalidPaymentTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPaymentTransitionError';
  }
}

export class InvalidRefundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRefundError';
  }
}

export class InvalidPaymentRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPaymentRequestError';
  }
}
