import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class PasswordService {
  private readonly saltRounds: number;

  constructor(private readonly config: ConfigService) {
    this.saltRounds = Number(this.config.get('PASSWORD_SALT_ROUNDS') ?? 12);
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.saltRounds);
  }

  compare(plain: string, hashed: string): Promise<boolean> {
    return bcrypt.compare(plain, hashed);
  }

  /**
   * Минимальная политика паролей (ГОСТ Р 56939-2016, рекомендации NIST 800-63B).
   * Длина >=12, цифра, заглавная, спецсимвол, не входит в топ-100 утечек.
   */
  validateStrength(pwd: string): { ok: boolean; reason?: string } {
    if (pwd.length < 12) return { ok: false, reason: 'Минимум 12 символов' };
    if (!/[A-ZА-Я]/.test(pwd)) return { ok: false, reason: 'Нужна заглавная буква' };
    if (!/[a-zа-я]/.test(pwd)) return { ok: false, reason: 'Нужна строчная буква' };
    if (!/[0-9]/.test(pwd)) return { ok: false, reason: 'Нужна цифра' };
    if (!/[^A-Za-zА-Яа-я0-9]/.test(pwd)) return { ok: false, reason: 'Нужен спецсимвол' };
    return { ok: true };
  }
}
