import {
  Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { IsEmail, IsOptional, IsString, Length, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtPayload } from './services/token.service';
import { MailService } from '../../infrastructure/mail/mail.service';

class RegisterDto {
  @ApiProperty({ example: 'ivanov@company.ru' }) @IsEmail() email!: string;
  @ApiProperty({ example: 'StrongPass1234!' }) @IsString() @MinLength(12) password!: string;
  @ApiProperty({ example: 'Иван Иванов' }) @IsString() @Length(2, 200) fullName!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() phone?: string;
}

class VerifyEmailDto {
  @ApiProperty() @IsString() token!: string;
}

class ResendVerificationDto {
  @ApiProperty() @IsEmail() email!: string;
}

class LoginWith2FADto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @MinLength(8) password!: string;
  @ApiProperty({ required: false, description: '6-значный код TOTP из приложения Aladdin 2FA' })
  @IsOptional() @IsString() @Matches(/^\d{6}$/) totpCode?: string;
}

class EnableTwoFactorDto {
  @ApiProperty({ description: '6-значный код из приложения Aladdin 2FA' })
  @IsString() @Matches(/^\d{6}$/) code!: string;
}

class TestEmailDto {
  @ApiProperty({ example: 'me@example.com' })
  @IsEmail() to!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mail: MailService,
  ) {}

  // ----- Регистрация и подтверждение email --------------------------------------
  @Public()
  @Post('register')
  @HttpCode(200)
  @ApiOperation({ summary: 'Самостоятельная регистрация с подтверждением email' })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(200)
  @ApiOperation({ summary: 'Подтверждение email по токену из письма' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Public()
  @Get('verify-email')
  @HttpCode(200)
  @ApiOperation({ summary: 'Подтверждение email (GET-вариант, ссылка из письма)' })
  verifyEmailGet(@Query('token') token: string) {
    return this.auth.verifyEmail(token);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(200)
  @ApiOperation({ summary: 'Повторно отправить письмо подтверждения' })
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.auth.resendVerification(dto.email);
  }

  // ----- Login --------------------------------------------------------------
  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Логин (email + пароль + опц. 2FA код)' })
  async login(@Body() dto: LoginWith2FADto, @Req() req: Request) {
    return this.auth.login(dto.email.toLowerCase(), dto.password, dto.totpCode, {
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Обновление access-токена по refresh-токену' })
  async refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, {
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Выход из системы (отзыв всех refresh-токенов)' })
  async logout(@CurrentUser() user: JwtPayload): Promise<void> {
    await this.auth.logout(user.sub);
  }

  // ----- 2FA ----------------------------------------------------------------
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('2fa/issue/:userId')
  @ApiOperation({ summary: 'Сгенерировать QR-код 2FA и отправить пользователю на email (admin)' })
  issueQr(@CurrentUser() actor: JwtPayload, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.auth.issueTwoFactorQr(actor, userId);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('2fa/enable')
  @ApiOperation({ summary: 'Подтвердить и активировать 2FA первым кодом из приложения' })
  enable2fa(@CurrentUser() actor: JwtPayload, @Body() dto: EnableTwoFactorDto) {
    return this.auth.enableTwoFactor(actor, dto.code);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('2fa/disable/:userId')
  @ApiOperation({ summary: 'Отключить 2FA для пользователя (admin или сам пользователь)' })
  disable2fa(@CurrentUser() actor: JwtPayload, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.auth.disableTwoFactor(actor, userId);
  }

  // ----- Тест SMTP ----------------------------------------------------------
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('test-email')
  @ApiOperation({ summary: 'Отправить тестовое письмо для проверки SMTP (admin only)' })
  async testEmail(@CurrentUser() actor: JwtPayload, @Body() dto: TestEmailDto) {
    if (!actor.roles.includes('SYSTEM_ADMIN') && !actor.roles.includes('TENANT_ADMIN')) {
      throw new ForbiddenException('Только администратор может отправлять тестовые письма');
    }
    await this.mail.sendTestEmail(dto.to);
    return { ok: true, sentTo: dto.to };
  }
}
