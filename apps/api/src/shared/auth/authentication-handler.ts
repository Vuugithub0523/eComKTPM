import type { AuthenticationContext } from './authentication-context';

export interface AuthenticationHandler {
  setNext(handler: AuthenticationHandler): void;
  handle(context: AuthenticationContext): Promise<void>;
}

export abstract class AbstractAuthenticationHandler implements AuthenticationHandler {
  private nextHandler: AuthenticationHandler | undefined;

  setNext(handler: AuthenticationHandler): void {
    this.nextHandler = handler;
  }

  abstract handle(context: AuthenticationContext): Promise<void>;

  protected async continue(context: AuthenticationContext): Promise<void> {
    await this.nextHandler?.handle(context);
  }
}
