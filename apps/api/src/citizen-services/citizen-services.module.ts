import { Module } from '@nestjs/common';
import { CitizenServicesController } from './citizen-services.controller';
import { CitizenServicesService } from './citizen-services.service';

@Module({
  controllers: [CitizenServicesController],
  providers: [CitizenServicesService],
})
export class CitizenServicesModule {}

