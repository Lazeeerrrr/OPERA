import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

/**
 * Сервис отправки HTML-писем через корпоративный SMTP.
 *
 * Конфигурация в .env:
 *   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD,
 *   SMTP_FROM_NAME, SMTP_FROM_EMAIL
 *
 * В dev-режиме используется MailHog (docker compose) — все письма
 * перехватываются и доступны в веб-интерфейсе http://localhost:8025.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter!: nodemailer.Transporter;
  private fromAddress!: string;
  private appUrl!: string;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const host = this.config.get<string>('SMTP_HOST') ?? 'mailhog';
    const port = Number(this.config.get('SMTP_PORT') ?? 1025);
    const secure = (this.config.get<string>('SMTP_SECURE') ?? 'false') === 'true';
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,                       // true для 465, false для 587 (STARTTLS)
      requireTLS: !secure,          // на 587 потребовать STARTTLS upgrade
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 20_000,
      greetingTimeout:   20_000,
      socketTimeout:     30_000,
      tls: {
        minVersion: 'TLSv1.2',
        servername: host,
        rejectUnauthorized: false,
      },
    });

    const fromName = this.config.get<string>('SMTP_FROM_NAME') ?? 'OPERA';
    const fromEmail = this.config.get<string>('SMTP_FROM_EMAIL') ?? 'no-reply@opera.local';
    this.fromAddress = `"${fromName}" <${fromEmail}>`;
    this.appUrl = this.config.get<string>('APP_PUBLIC_URL') ?? 'http://localhost:5173';

    // Неблокирующая проверка соединения — не должна задерживать запуск приложения.
    this.transporter
      .verify()
      .then(() => this.logger.log(`SMTP connected: ${host}:${port}`))
      .catch((err) =>
        this.logger.warn(`SMTP verify failed (will still try to send): ${(err as Error).message}`),
      );
  }

  async send(input: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    attachments?: Array<{ filename: string; content: Buffer; cid?: string }>;
  }): Promise<void> {
    try {
      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
        attachments: input.attachments,
      });
      this.logger.log(`Mail sent to ${input.to}: ${info.messageId}`);
    } catch (err) {
      this.logger.error(`Mail send failed to ${input.to}: ${(err as Error).message}`);
      throw err;
    }
  }

  // ===========================================================================
  // HTML-шаблоны
  // ===========================================================================

  /** Письмо подтверждения email при регистрации. */
  async sendEmailVerification(to: string, fullName: string, token: string): Promise<void> {
    const url = `${this.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
    const html = this.wrapTemplate({
      title: 'Подтверждение электронной почты',
      heading: 'Добро пожаловать в OPERA',
      preheader: 'Подтвердите email чтобы активировать учётную запись',
      accentColor: '#1E3A8A',
      bodyHtml: `
        <p style="margin:0 0 12px 0;font-size:16px;">Здравствуйте, <strong>${escapeHtml(fullName)}</strong>!</p>
        <p style="margin:0 0 12px 0;">Ваша учётная запись на платформе <strong>OPERA</strong> успешно создана. Осталось подтвердить email.</p>
        <p style="margin:0 0 24px 0;">Нажмите кнопку ниже, чтобы активировать аккаунт:</p>

        ${button(url, 'Подтвердить email', '#1E3A8A')}

        ${infoBox(
          'Что дальше?',
          'После подтверждения email вы появитесь в списке пользователей у администратора. Он выдаст вам роль и QR-код для двухфакторной аутентификации.',
          '#1E3A8A',
        )}

        <p style="margin:24px 0 6px 0;font-size:13px;color:#64748B;">Или скопируйте ссылку в адресную строку браузера:</p>
        <p style="margin:0 0 16px 0;font-size:13px;word-break:break-all;">
          <a href="${url}" style="color:#1E3A8A;text-decoration:none;">${url}</a>
        </p>
        <p style="margin:16px 0 0 0;font-size:12px;color:#94A3B8;">Ссылка действительна 24 часа. Если вы не регистрировались в OPERA, просто проигнорируйте это письмо.</p>
      `,
    });
    await this.send({
      to,
      subject: 'OPERA — подтверждение электронной почты',
      html,
      text: `Здравствуйте, ${fullName}!\n\nПодтвердите регистрацию в OPERA, перейдя по ссылке:\n${url}\n\nСсылка действует 24 часа.`,
    });
  }

  /** Письмо с QR-кодом для настройки 2FA. */
  async sendTwoFactorQr(
    to: string,
    fullName: string,
    qrPngBuffer: Buffer,
    secret: string,
    appName: string,
  ): Promise<void> {
    const cid = 'totp-qr-' + Date.now();
    const formattedSecret = secret.match(/.{1,4}/g)?.join(' ') ?? secret;
    const html = this.wrapTemplate({
      title: 'Настройка двухфакторной аутентификации',
      heading: 'Подключение 2FA',
      preheader: 'QR-код для приложения Aladdin 2FA / Google Authenticator',
      accentColor: '#7C3AED',
      bodyHtml: `
        <p style="margin:0 0 12px 0;font-size:16px;">Здравствуйте, <strong>${escapeHtml(fullName)}</strong>!</p>
        <p style="margin:0 0 24px 0;">Администратор платформы <strong>OPERA</strong> выдал вам QR-код для подключения двухфакторной аутентификации. Это значительно повысит безопасность вашей учётной записи.</p>

        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:24px 0;">
          <tr>
            <td align="center" style="background:#FFFFFF;border:2px solid #E2E8F0;border-radius:16px;padding:24px;">
              <div style="font-size:13px;font-weight:600;color:#7C3AED;letter-spacing:1px;margin-bottom:12px;">ВАШ QR-КОД</div>
              <img src="cid:${cid}" alt="QR-код 2FA" width="260" height="260" style="display:block;width:260px;height:260px;border-radius:8px;" />
              <div style="margin-top:16px;font-size:12px;color:#94A3B8;">Аккаунт: <strong style="color:#0F172A;">${escapeHtml(appName)}</strong></div>
            </td>
          </tr>
        </table>

        <h3 style="margin:32px 0 12px 0;font-size:17px;color:#0F172A;">Как подключить — 3 шага:</h3>

        ${step(1, 'Установите приложение-аутентификатор', 'Aladdin 2FA, Google Authenticator или Microsoft Authenticator (бесплатно в App Store / Google Play / RuStore).')}
        ${step(2, 'Откройте приложение и нажмите «Добавить» → «Сканировать QR»', 'В каждом приложении этот пункт называется немного по-разному, ищите кнопку «+» или «Plus».')}
        ${step(3, 'Наведите камеру на QR-код выше', 'Приложение автоматически добавит аккаунт OPERA и начнёт генерировать 6-значные коды, обновляющиеся каждые 30 секунд. <b>При следующем входе в OPERA введите этот код после пароля</b> — 2FA уже включена.')}

        ${infoBox(
          'Не работает камера?',
          `Введите секретный ключ в приложение вручную:<br><code style="display:inline-block;margin-top:8px;padding:10px 16px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:6px;font-family:'Courier New',monospace;font-size:15px;font-weight:600;letter-spacing:3px;color:#7C3AED;">${formattedSecret}</code>`,
          '#7C3AED',
        )}

        ${warningBox(
          'Это эквивалент пароля',
          'Никому не показывайте QR-код и секретный ключ. Не пересылайте это письмо. Если QR-код стал известен посторонним — обратитесь к администратору, он выдаст новый.',
        )}
      `,
    });
    await this.send({
      to,
      subject: 'OPERA — QR-код для двухфакторной аутентификации',
      html,
      text: `Здравствуйте, ${fullName}!\n\nВаш секретный ключ 2FA: ${formattedSecret}\n\nВведите его в приложение Aladdin 2FA / Google Authenticator вручную, либо отсканируйте QR-код из этого письма.`,
      attachments: [
        {
          filename: 'opera-2fa-qr.png',
          content: qrPngBuffer,
          cid,
        },
      ],
    });
  }

  /** Письмо с одноразовым кодом восстановления пароля. */
  async sendPasswordReset(to: string, fullName: string, token: string): Promise<void> {
    const url = `${this.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const html = this.wrapTemplate({
      title: 'Восстановление пароля',
      heading: 'Сброс пароля',
      preheader: 'Запрос на восстановление доступа к OPERA',
      accentColor: '#DC2626',
      bodyHtml: `
        <p style="margin:0 0 12px 0;font-size:16px;">Здравствуйте, <strong>${escapeHtml(fullName)}</strong>!</p>
        <p style="margin:0 0 24px 0;">Мы получили запрос на сброс пароля для вашей учётной записи в OPERA.</p>
        ${button(url, 'Сбросить пароль', '#DC2626')}
        ${warningBox(
          'Если это были не вы',
          'Просто проигнорируйте это письмо — пароль останется прежним. Возможно, кто-то ошибся при вводе email. Рекомендуем включить 2FA для дополнительной защиты.',
        )}
        <p style="margin:16px 0 0 0;font-size:12px;color:#94A3B8;">Ссылка действительна 1 час.</p>
      `,
    });
    await this.send({ to, subject: 'OPERA — восстановление пароля', html });
  }

  /** Тестовое письмо для проверки SMTP-настроек. */
  async sendTestEmail(to: string): Promise<void> {
    const html = this.wrapTemplate({
      title: 'Проверка SMTP',
      heading: 'SMTP настроен корректно',
      preheader: 'Тестовое письмо от OPERA',
      accentColor: '#16A34A',
      bodyHtml: `
        <p style="margin:0 0 12px 0;font-size:16px;">Если вы видите это письмо — почтовая система <strong>OPERA</strong> работает.</p>
        <p style="margin:0 0 16px 0;">Теперь система может отправлять:</p>
        <ul style="line-height:1.8;margin:0 0 16px 0;padding-left:20px;">
          <li>Письма подтверждения email при регистрации</li>
          <li>QR-коды для двухфакторной аутентификации</li>
          <li>Ссылки для восстановления пароля</li>
          <li>Уведомления о новых заявках и комментариях</li>
        </ul>
        ${infoBox(
          'Параметры подключения',
          `SMTP host: <strong>${escapeHtml(this.config.get<string>('SMTP_HOST') ?? '')}</strong><br>SMTP port: <strong>${escapeHtml(String(this.config.get('SMTP_PORT') ?? ''))}</strong><br>From: <strong>${escapeHtml(this.fromAddress)}</strong>`,
          '#16A34A',
        )}
      `,
    });
    await this.send({
      to,
      subject: 'OPERA — тестовое письмо',
      html,
      text: 'SMTP настроен корректно. Это тестовое сообщение от платформы OPERA.',
    });
  }

  // ===========================================================================
  // Базовый шаблон письма (адаптивный, корпоративный стиль)
  // ===========================================================================
  private wrapTemplate(opts: {
    title: string;
    heading: string;
    bodyHtml: string;
    preheader?: string;
    accentColor?: string;
  }): string {
    const accent = opts.accentColor ?? '#1E3A8A';
    const gradient =
      accent === '#7C3AED' ? 'linear-gradient(135deg,#4C1D95,#7C3AED,#EC4899)'
      : accent === '#DC2626' ? 'linear-gradient(135deg,#7F1D1D,#DC2626,#F59E0B)'
      : accent === '#16A34A' ? 'linear-gradient(135deg,#14532D,#16A34A,#22D3EE)'
      : 'linear-gradient(135deg,#0F172A,#1E3A8A,#0EA5E9)';

    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0F172A;">
  ${opts.preheader ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(opts.preheader)}</div>` : ''}
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#EEF2F7;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="620" style="max-width:620px;background:#FFFFFF;border-radius:16px;overflow:hidden;box-shadow:0 10px 40px rgba(15,23,42,0.10);">
          <tr>
            <td style="background:${gradient};padding:36px 40px;color:#FFFFFF;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="display:inline-block;width:44px;height:44px;background:rgba(255,255,255,0.18);border-radius:10px;text-align:center;line-height:44px;font-size:22px;font-weight:800;letter-spacing:1px;vertical-align:middle;">O</div>
                    <span style="display:inline-block;margin-left:14px;font-size:24px;font-weight:700;letter-spacing:3px;vertical-align:middle;">OPERA</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:14px;font-size:13px;opacity:0.88;line-height:1.5;">
                    Платформа оперативного управления выездными работами
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 40px 24px 40px;color:#0F172A;font-size:15px;line-height:1.65;">
              <h1 style="margin:0 0 20px 0;font-size:22px;font-weight:700;color:${accent};line-height:1.3;">${escapeHtml(opts.heading)}</h1>
              ${opts.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;padding:24px 40px;border-top:1px solid #E2E8F0;color:#64748B;font-size:12px;line-height:1.6;text-align:center;">
              <div style="margin-bottom:6px;font-weight:600;color:#475569;">© 2026 OPERA · Система оперативного управления</div>
              <div>Это автоматическое уведомление. Отвечать на него не нужно.<br>Если у вас возникли вопросы, обратитесь к администратору вашей организации.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function button(url: string, label: string, color: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:8px 0 24px 0;">
    <tr>
      <td align="center">
        <a href="${url}" style="display:inline-block;padding:16px 40px;background:${color};color:#FFFFFF;text-decoration:none;border-radius:10px;font-size:15px;font-weight:600;letter-spacing:0.3px;box-shadow:0 4px 14px ${color}55;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;
}

function step(num: number, title: string, description: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 14px 0;">
    <tr>
      <td valign="top" style="width:40px;padding-right:14px;">
        <div style="width:36px;height:36px;background:#1E3A8A;color:#FFFFFF;border-radius:50%;text-align:center;line-height:36px;font-weight:700;font-size:15px;">${num}</div>
      </td>
      <td valign="top" style="padding-top:4px;">
        <div style="font-weight:600;color:#0F172A;font-size:15px;margin-bottom:4px;">${escapeHtml(title)}</div>
        <div style="color:#64748B;font-size:14px;line-height:1.55;">${description}</div>
      </td>
    </tr>
  </table>`;
}

function infoBox(title: string, htmlBody: string, accent: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:20px 0;">
    <tr>
      <td style="background:${accent}0F;border-left:4px solid ${accent};padding:16px 20px;border-radius:8px;">
        <div style="font-weight:600;color:${accent};font-size:14px;margin-bottom:6px;">${escapeHtml(title)}</div>
        <div style="color:#475569;font-size:14px;line-height:1.6;">${htmlBody}</div>
      </td>
    </tr>
  </table>`;
}

function warningBox(title: string, body: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:20px 0;">
    <tr>
      <td style="background:#FEF3C7;border-left:4px solid #F59E0B;padding:16px 20px;border-radius:8px;">
        <div style="font-weight:600;color:#92400E;font-size:14px;margin-bottom:6px;">⚠️ ${escapeHtml(title)}</div>
        <div style="color:#78350F;font-size:14px;line-height:1.6;">${escapeHtml(body)}</div>
      </td>
    </tr>
  </table>`;
}
