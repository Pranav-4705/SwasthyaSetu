import { Controller, Get, Query } from '@nestjs/common';
import { GeoService } from './geo.service';

@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('zones')
  async zones() {
    return { items: await this.geo.listZones() };
  }

  @Get('wards')
  async wards(@Query('zoneId') zoneId?: string, @Query('q') q?: string) {
    return { items: await this.geo.listWards({ zoneId, q }) };
  }

  @Get('slum-clusters')
  async slumClusters(@Query('wardId') wardId?: string, @Query('q') q?: string) {
    return { items: await this.geo.listSlumClusters({ wardId, q }) };
  }
}

