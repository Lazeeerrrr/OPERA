import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';

/**
 * Сервис двухфакторной аутентификации по стандарту TOTP (RFC 6238).
 *
 * Совместим с приложениями:
 *   - Aladdin 2FA (https://www.aladdin-rd.ru)
 *   - Google Authenticator
 *   - Microsoft Authenticator
 *   - Authy, FreeOTP и др.
 *
 * Параметры:
 *   - алгоритм: SHA-1 (стандарт для совместимости со всеми клиентами)
 *   - длина кода: 6 цифр
 *   - период: 30 секунд
 *   - окно допуска (window): TOTP_WINDOW (по умолчанию 2 = ±1 минута)
 *     это компенсирует расхождение часов между сервером и устройством.
 */
@Injectable()
export class TotpService {
  private readonly issuer: string;
  private readonly window: number;

  constructor(private readonly config: ConfigService) {
    this.issuer = this.config.get<string>('TOTP_ISSUER') ?? 'OPERA';
    this.window = Number(this.config.get('TOTP_WINDOW') ?? 2);

    authenticator.options = {
      window: this.window,
      step: 30,
      digits: 6,
      algorithm: 'sha1' as never,
    };
  }

  /** Генерирует новый случайный TOTP-секрет (base32, 32 символа). */
  generateSecret(): string {
    return authenticator.generateSecret(32);
  }

  /**
   * Формирует otpauth-URI для QR-кода.
   * Формат: otpauth://totp/Issuer:account?secret=...&issuer=...
   */
  buildOtpAuthUri(accountName: string, secret: string): string {
    return authenticator.keyuri(accountName, this.issuer, secret);
  }

  /** Генерирует PNG-буфер с QR-кодом по otpauth URI. */
  async generateQrPng(otpAuthUri: string): Promise<Buffer> {
    return QRCode.toBuffer(otpAuthUri, {
      type: 'png',
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
  }

  /**
   * Проверяет TOTP-код от клиента.
   * Использует окно ±window шагов для компенсации расхождения часов.
   *
   * Возвращает информацию о валидности и о counter-значении (для anti-replay).
   */
  verify(secret: string, token: string): { valid: boolean; counter?: number } {
    if (!token || token.length !== 6 || !/^\d{6}$/.test(token)) {
      return { valid: false };
    }
    try {
      const delta = authenticator.checkDelta(token, secret);
      // checkDelta возвращает число шагов от текущего времени, или null если не подошло
      if (delta === null || delta === undefined) return { valid: false };
      const currentCounter = Math.floor(Date.now() / 1000 / 30);
      return { valid: true, counter: currentCounter + delta };
    } catch {
      return { valid: false };
    }
  }

  /** Возвращает текущий код (полезно для тестов). */
  current(secret: string): string {
    return authenticator.generate(secret);
  }
}
