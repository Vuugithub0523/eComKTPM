import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import type { JwtClaims } from '../../../shared/auth/authentication-context';
import {
  AccountDisabledError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidEmailError,
  RefreshTokenInvalidError,
  RefreshTokenReuseError,
  UserNotFoundError,
  WeakPasswordError,
} from '../domain/errors';
import { LoginCommand } from '../application/commands/login.command';
import { LogoutCommand } from '../application/commands/logout.command';
import { RefreshTokenCommand } from '../application/commands/refresh-token.command';
import { RegisterUserCommand } from '../application/commands/register-user.command';
import { GetCurrentUserQuery } from '../application/queries/get-current-user.query';
import { readOptionalString, readRequiredString } from './validators';

type AuthenticatedRequest = Request & { user: JwtClaims };

const FALLBACK_ACCESS_TTL_MS = 15 * 60 * 1000;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post('register')
  async register(
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const email = readRequiredString(body, 'email');
    const password = readRequiredString(body, 'password');
    try {
      return await this.commandBus.execute(
        new RegisterUserCommand(email, password, correlationId),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: unknown) {
    const email = readRequiredString(body, 'email');
    const password = readRequiredString(body, 'password');
    try {
      return await this.commandBus.execute(new LoginCommand(email, password));
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: unknown) {
    const refreshToken = readRequiredString(body, 'refreshToken');
    try {
      return await this.commandBus.execute(
        new RefreshTokenCommand(refreshToken),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthenticationGuard)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ): Promise<void> {
    const refreshToken = readOptionalString(body, 'refreshToken');
    const accessExpiresAt =
      typeof request.user.exp === 'number'
        ? new Date(request.user.exp * 1000)
        : new Date(Date.now() + FALLBACK_ACCESS_TTL_MS);
    await this.commandBus.execute(
      new LogoutCommand(
        request.user.sub,
        request.user.jti,
        accessExpiresAt,
        refreshToken,
      ),
    );
  }

  @Get('me')
  @UseGuards(AuthenticationGuard)
  async me(@Req() request: AuthenticatedRequest) {
    try {
      return await this.queryBus.execute(
        new GetCurrentUserQuery(request.user.sub),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  private translate(error: unknown): never {
    if (
      error instanceof InvalidEmailError ||
      error instanceof WeakPasswordError
    ) {
      throw new BadRequestException(error.message);
    }
    if (error instanceof EmailAlreadyRegisteredError) {
      throw new ConflictException(error.message);
    }
    if (
      error instanceof InvalidCredentialsError ||
      error instanceof AccountDisabledError ||
      error instanceof RefreshTokenInvalidError ||
      error instanceof RefreshTokenReuseError ||
      error instanceof UserNotFoundError
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }
    throw error;
  }
}
