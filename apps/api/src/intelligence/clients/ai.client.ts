import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';

@Injectable()
export class AiClient {
  private readonly logger = new Logger(AiClient.name);
  private readonly http: AxiosInstance;

  constructor(config: ConfigService) {
    const baseURL = config.get<string>('AI_SERVICE_URL', 'http://localhost:8000');
    this.http = axios.create({ baseURL, timeout: 10_000 });
  }

  async outbreakEarlyWarning(payload: any) {
    try {
      const res = await this.http.post('/outbreak/early-warning', payload);
      return res.data;
    } catch (e) {
      this.logger.warn('AI outbreak endpoint failed; returning null');
      return null;
    }
  }

  async prioritizeBeneficiaries(payload: any) {
    try {
      const res = await this.http.post('/beneficiaries/prioritize', payload);
      return res.data;
    } catch (e) {
      this.logger.warn('AI prioritize endpoint failed; returning null');
      return null;
    }
  }

  async forecast(payload: any) {
    try {
      const res = await this.http.post('/forecast', payload);
      return res.data;
    } catch (e) {
      this.logger.warn('AI forecast endpoint failed; returning null');
      return null;
    }
  }

  async actionCards(payload: any) {
    try {
      const res = await this.http.post('/action-cards', payload);
      return res.data;
    } catch (e) {
      this.logger.warn('AI action-cards endpoint failed; returning null');
      return null;
    }
  }
}

