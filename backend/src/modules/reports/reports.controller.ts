import { Body, Controller, Get, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsObject, IsOptional, IsString } from 'class-validator';
import { ReportFormat } from '@prisma/client';
import { Response } from 'express';

import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';
import { StorageService } from '../../infrastructure/storage/storage.service';

class GenerateReportDto {
  @IsString() type!: 'requests' | 'sla' | 'brigades';
  @IsDateString() from!: string;
  @IsDateString() to!: string;
  @IsEnum(ReportFormat) format!: ReportFormat;
  @IsOptional() @IsObject() filters?: Record<string, unknown>;
}

@ApiTags('reports')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Сгенерировать отчёт. По умолчанию backend стримит файл напрямую в ответе
   * (download=1, удобно для браузера). Также копия складывается в MinIO и
   * возвращается storageKey + presigned URL — для архива и для повторных скачиваний.
   */
  @Post('generate')
  @RequirePermissions('reports:report:run')
  @ApiOperation({ summary: 'Сгенерировать отчёт (PDF/XLSX/CSV/JSON)' })
  async generate(
    @CurrentUser() user: JwtPayload,
    @Body() dto: GenerateReportDto,
    @Query('download') download: string | undefined,
    @Res({ passthrough: false }) res: Response,
  ): Promise<any> {
    const wantDownload = download === undefined || download === '1' || download === 'true';

    if (wantDownload) {
      // Стриминг файла напрямую (не зависит от доступности MinIO)
      const { buffer, contentType, filename } = await this.reports.generateBuffer(user.tenantId, {
        type: dto.type,
        from: new Date(dto.from),
        to: new Date(dto.to),
        format: dto.format,
        filters: dto.filters,
      });
      // Параллельно (best-effort) сохраним копию в архив; ошибки не критичны.
      this.reports
        .generate(user.tenantId, {
          type: dto.type,
          from: new Date(dto.from),
          to: new Date(dto.to),
          format: dto.format,
          filters: dto.filters,
        })
        .catch(() => {});
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.end(buffer);
      return;
    }

    // JSON-режим — вернуть метаданные (key/url)
    const meta = await this.reports.generate(user.tenantId, {
      type: dto.type,
      from: new Date(dto.from),
      to: new Date(dto.to),
      format: dto.format,
      filters: dto.filters,
    });
    res.json({ success: true, data: meta });
  }

  /** Скачать готовый отчёт из архива по ключу (если ранее уже сгенерирован). */
  @Get('download')
  @RequirePermissions('reports:report:run')
  @ApiOperation({ summary: 'Скачать сохранённый отчёт по storage key' })
  async download(
    @Query('key') key: string,
    @Res({ passthrough: false }) res: Response,
  ): Promise<void> {
    const { buffer, contentType } = await this.storage.getObjectBuffer(key, 'reports');
    const filename = key.split('/').pop() ?? 'report';
    res.setHeader('Content-Type', contentType ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.end(buffer);
  }
}
