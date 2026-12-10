import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

@Injectable()
export class CodigoService {
  private readonly pepper: string;

  constructor(config: ConfigService) {
    this.pepper = config.getOrThrow<string>('OTP_PEPPER');
  }

  /** Six-digit code from a cryptographically secure source. */
  generar(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  /** HMAC-SHA-256 digest: only this value is stored, never the code. */
  resumen(codigo: string): string {
    return createHmac('sha256', this.pepper).update(codigo).digest('hex');
  }

  /** Constant-time comparison so timing does not leak matching prefixes. */
  coincide(codigo: string, resumen: string): boolean {
    if (!/^\d{6}$/.test(codigo) || !/^[a-f0-9]{64}$/.test(resumen)) return false;
    return timingSafeEqual(
      Buffer.from(this.resumen(codigo), 'hex'),
      Buffer.from(resumen, 'hex'),
    );
  }
}
