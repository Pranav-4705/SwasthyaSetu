import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { GeoModule } from './geo/geo.module';
import { HouseholdsModule } from './households/households.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { FacilitiesModule } from './facilities/facilities.module';
import { AlertsModule } from './alerts/alerts.module';
import { CitizenServicesModule } from './citizen-services/citizen-services.module';
import { IntelligenceModule } from './intelligence/intelligence.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { SurveillanceModule } from './surveillance/surveillance.module';
import { SchemesModule } from './schemes/schemes.module';
import { InterventionQueueModule } from './intervention-queue/intervention-queue.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    GeoModule,
    HouseholdsModule,
    DashboardModule,
    FacilitiesModule,
    AlertsModule,
    CitizenServicesModule,
    IntelligenceModule,
    AnalyticsModule,
    SurveillanceModule,
    SchemesModule,
    InterventionQueueModule,
  ],
})
export class AppModule {}
