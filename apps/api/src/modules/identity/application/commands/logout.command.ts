export class LogoutCommand {
  constructor(
    readonly userId: string,
    readonly accessJti: string,
    readonly accessExpiresAt: Date,
    readonly refreshToken?: string,
  ) {}
}
