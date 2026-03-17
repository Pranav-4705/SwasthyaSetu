import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (e) {
      // Allow API to boot even if DB isn't available yet (e.g. Docker not installed/running).
      this.logger.error('Failed to connect to database on startup. API will run but DB-backed routes will fail.', e as any);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

