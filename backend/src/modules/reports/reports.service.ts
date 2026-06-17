import { Injectable, Logger } from '@nestjs/common';
import { ReportFormat } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { StorageService } from '@infrastructure/storage/storage.service';

interface ReportParams {
  type: 'requests' | 'sla' | 'brigades';
  from: Date;
  to: Date;
  format: ReportFormat;
  filters?: Record<string, unknown>;
}

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ---------------------------------------------------------------------------
  /** Сгенерировать отчёт и положить в S3/MinIO. Возвращает ключ и presigned URL. */
  async generate(tenantId: string, params: ReportParams): Promise<{ storageKey: string; url: string; filename: string }> {
    const { buffer, contentType, filename } = await this.generateBuffer(tenantId, params);
    const key = this.storage.buildKey(`reports/${tenantId}`, filename);
    let url = '';
    try {
      await this.storage.uploadBuffer(key, buffer, contentType, 'reports');
      url = await this.storage.getPresignedDownloadUrl(key, 'reports');
    } catch (err) {
      this.logger.warn(`Failed to upload report to storage: ${(err as Error).message}`);
    }
    return { storageKey: key, url, filename };
  }

  /** Сгенерировать отчёт «в памяти» — backend сразу стримит файл клиенту, не требуя MinIO. */
  async generateBuffer(
    tenantId: string,
    params: ReportParams,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const rows = await this.collectData(tenantId, params);
    const buffer =
      params.format === ReportFormat.PDF
        ? await this.renderPdf(rows, params)
        : params.format === ReportFormat.XLSX
          ? await this.renderXlsx(rows, params)
          : Buffer.from(JSON.stringify(rows, null, 2), 'utf8');

    const contentType =
      params.format === ReportFormat.PDF
        ? 'application/pdf'
        : params.format === ReportFormat.XLSX
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/json';

    const ext = params.format.toLowerCase();
    const dateRange = `${params.from.toISOString().slice(0, 10)}_${params.to.toISOString().slice(0, 10)}`;
    const filename = `opera-${params.type}-${dateRange}.${ext}`;
    return { buffer, contentType, filename };
  }

  // ---------------------------------------------------------------------------
  private async collectData(tenantId: string, params: ReportParams): Promise<Record<string, unknown>[]> {
    if (params.type === 'requests') {
      const data = await this.prisma.request.findMany({
        where: { tenantId, createdAt: { gte: params.from, lte: params.to } },
        include: { type: true, brigade: true, geoZone: true },
        orderBy: { createdAt: 'desc' },
      });
      return data.map((r) => ({
        number: r.number,
        title: r.title,
        type: r.type.name,
        priority: r.priority,
        state: r.currentStateCode,
        brigade: r.brigade?.name ?? '',
        geoZone: r.geoZone?.name ?? '',
        createdAt: r.createdAt.toISOString(),
        closedAt: r.closedAt?.toISOString() ?? '',
      }));
    }
    if (params.type === 'sla') {
      const data = await this.prisma.request.findMany({
        where: { tenantId, createdAt: { gte: params.from, lte: params.to } },
        select: {
          number: true,
          title: true,
          slaResponseDue: true,
          slaResolveDue: true,
          respondedAt: true,
          resolvedAt: true,
          currentStateCode: true,
        },
      });
      return data.map((r) => ({
        number: r.number,
        title: r.title,
        state: r.currentStateCode,
        responseDeadline: r.slaResponseDue?.toISOString() ?? '',
        respondedAt: r.respondedAt?.toISOString() ?? '',
        responseBreached:
          r.slaResponseDue && (!r.respondedAt || r.respondedAt > r.slaResponseDue) ? 'YES' : 'NO',
        resolveDeadline: r.slaResolveDue?.toISOString() ?? '',
        resolvedAt: r.resolvedAt?.toISOString() ?? '',
        resolveBreached:
          r.slaResolveDue && (!r.resolvedAt || r.resolvedAt > r.slaResolveDue) ? 'YES' : 'NO',
      }));
    }
    // brigades
    const brigades = await this.prisma.brigade.findMany({
      where: { tenantId },
      include: { dispatches: { where: { assignedAt: { gte: params.from, lte: params.to } } } },
    });
    return brigades.map((b) => ({
      code: b.code,
      name: b.name,
      status: b.status,
      capacity: b.capacity,
      assigned: b.dispatches.length,
      completed: b.dispatches.filter((d) => d.status === 'COMPLETED').length,
      cancelled: b.dispatches.filter((d) => d.status === 'CANCELLED').length,
    }));
  }

  // ---------------------------------------------------------------------------
  private async renderXlsx(rows: Record<string, unknown>[], params: ReportParams): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'OPERA';
    wb.created = new Date();
    const ws = wb.addWorksheet(params.type);

    if (rows.length === 0) {
      ws.addRow(['Нет данных за период']);
    } else {
      const headers = Object.keys(rows[0]);
      ws.addRow(headers).font = { bold: true };
      for (const r of rows) ws.addRow(headers.map((h) => r[h] ?? ''));
      ws.columns.forEach((c) => (c.width = 22));
    }

    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  private renderPdf(rows: Record<string, unknown>[], params: ReportParams): Promise<Buffer> {
    return new Promise((resolve) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c as Buffer));
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      doc.fontSize(16).text('OPERA — отчёт', { align: 'center' });
      doc.moveDown(0.3);
      doc.fontSize(11).text(`Тип: ${params.type}`);
      doc.text(`Период: ${params.from.toISOString().slice(0, 10)} — ${params.to.toISOString().slice(0, 10)}`);
      doc.moveDown();

      if (rows.length === 0) {
        doc.text('Нет данных за период.');
      } else {
        const headers = Object.keys(rows[0]);
        doc.fontSize(9);
        doc.text(headers.join(' | '));
        doc.moveDown(0.2);
        for (const r of rows.slice(0, 200)) {
          doc.text(headers.map((h) => String(r[h] ?? '')).join(' | '));
        }
        if (rows.length > 200) {
          doc.moveDown();
          doc.text(`… ещё ${rows.length - 200} строк (см. Excel-версию)`, { oblique: true });
        }
      }
      doc.end();
    });
  }
}
