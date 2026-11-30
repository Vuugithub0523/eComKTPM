import {
  Global,
  Inject,
  Injectable,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import knexFactory, { type Knex } from 'knex';

export const KNEX = Symbol('KNEX');

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  async onApplicationShutdown(): Promise<void> {
    await this.knex.destroy();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: KNEX,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Knex =>
        knexFactory({
          client: 'pg',
          connection: config.getOrThrow<string>('DATABASE_URL'),
        }),
    },
    DatabaseShutdown,
  ],
  exports: [KNEX],
})
export class DatabaseModule {}
