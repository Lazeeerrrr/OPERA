import { Injectable } from '@nestjs/common';
import { AttachmentKind } from '@prisma/client';

import { PrismaService } from '@infrastructure/database/prisma.service';
import { StorageService } from '@infrastructure/storage/storage.service';

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Шаг 1. Запрос presigned-URL для загрузки на MinIO напрямую. */
  async requestUpload(input: {
    uploaderId: string;
    fileName: string;
    contentType: string;
    kind: AttachmentKind;
    requestId?: string;
  }) {
    const key = this.storage.buildKey('attachments', input.fileName);
    const uploadUrl = await this.storage.getPresignedUploadUrl(key, input.contentType);
    return { storageKey: key, uploadUrl };
  }

  /** Шаг 2. Зафиксировать факт загрузки в БД. */
  async commit(input: {
    uploaderId: string;
    storageKey: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    kind: AttachmentKind;
    requestId?: string;
    checksum?: string;
  }) {
    return this.prisma.attachment.create({
      data: {
        uploaderId: input.uploaderId,
        storageKey: input.storageKey,
        fileName: input.fileName,
        contentType: input.contentType,
        sizeBytes: BigInt(input.sizeBytes),
        kind: input.kind,
        requestId: input.requestId,
        checksum: input.checksum,
      },
    });
  }

  async signedDownload(id: string) {
    const a = await this.prisma.attachment.findUniqueOrThrow({ where: { id } });
    const url = await this.storage.getPresignedDownloadUrl(a.storageKey);
    return { url, fileName: a.fileName, contentType: a.contentType };
  }
}
