import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  CreateBucketCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';

/**
 * Сервис файлового хранилища (S3-совместимое, MinIO в dev/prod-prem).
 *  - При старте создаёт бакеты, если их нет.
 *  - Presigned-ссылки выдаются через MINIO_PUBLIC_ENDPOINT (если задан),
 *    чтобы браузер мог их открыть, а не через internal docker hostname.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  /** Отдельный клиент для генерации публичных URL для браузера */
  private readonly publicClient: S3Client;
  private readonly bucketFiles: string;
  private readonly bucketReports: string;

  constructor(private readonly config: ConfigService) {
    const useSsl = config.get('MINIO_USE_SSL') ? 's' : '';
    const internalEndpoint = `http${useSsl}://${config.getOrThrow('MINIO_ENDPOINT')}:${config.get('MINIO_PORT') ?? 9000}`;
    const publicEndpoint = config.get<string>('MINIO_PUBLIC_ENDPOINT') ?? `http${useSsl}://localhost:${config.get('MINIO_PORT') ?? 9000}`;

    const credentials = {
      accessKeyId: config.getOrThrow<string>('MINIO_ROOT_USER'),
      secretAccessKey: config.getOrThrow<string>('MINIO_ROOT_PASSWORD'),
    };
    const region = config.get<string>('MINIO_REGION') ?? 'us-east-1';

    this.client = new S3Client({ endpoint: internalEndpoint, region, forcePathStyle: true, credentials });
    this.publicClient = new S3Client({ endpoint: publicEndpoint, region, forcePathStyle: true, credentials });

    this.bucketFiles = config.get('MINIO_BUCKET_FILES') ?? 'opera-files';
    this.bucketReports = config.get('MINIO_BUCKET_REPORTS') ?? 'opera-reports';
  }

  async onModuleInit(): Promise<void> {
    for (const bucket of [this.bucketFiles, this.bucketReports]) {
      try {
        await this.client.send(new HeadBucketCommand({ Bucket: bucket }));
        this.logger.log(`Bucket exists: ${bucket}`);
      } catch {
        try {
          await this.client.send(new CreateBucketCommand({ Bucket: bucket }));
          this.logger.log(`Bucket created: ${bucket}`);
        } catch (err) {
          this.logger.warn(`Cannot create bucket ${bucket}: ${(err as Error).message}`);
        }
      }
    }
  }

  buildKey(prefix: string, originalName: string): string {
    const ext = extname(originalName).toLowerCase();
    const date = new Date().toISOString().slice(0, 10);
    return `${prefix}/${date}/${randomUUID()}${ext}`;
  }

  async uploadBuffer(
    key: string,
    buffer: Buffer,
    contentType: string,
    bucket: 'files' | 'reports' = 'files',
  ): Promise<string> {
    const Bucket = bucket === 'files' ? this.bucketFiles : this.bucketReports;
    await this.client.send(
      new PutObjectCommand({ Bucket, Key: key, Body: buffer, ContentType: contentType }),
    );
    return key;
  }

  async getPresignedDownloadUrl(
    key: string,
    bucket: 'files' | 'reports' = 'files',
    expiresInSec = 3600,
  ): Promise<string> {
    const Bucket = bucket === 'files' ? this.bucketFiles : this.bucketReports;
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({ Bucket, Key: key }),
      { expiresIn: expiresInSec },
    );
  }

  async getPresignedUploadUrl(
    key: string,
    contentType: string,
    bucket: 'files' | 'reports' = 'files',
    expiresInSec = 900,
  ): Promise<string> {
    const Bucket = bucket === 'files' ? this.bucketFiles : this.bucketReports;
    return getSignedUrl(
      this.publicClient,
      new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }),
      { expiresIn: expiresInSec },
    );
  }

  async getObjectBuffer(
    key: string,
    bucket: 'files' | 'reports' = 'files',
  ): Promise<{ buffer: Buffer; contentType: string | null }> {
    const Bucket = bucket === 'files' ? this.bucketFiles : this.bucketReports;
    const res = await this.client.send(new GetObjectCommand({ Bucket, Key: key }));
    const chunks: Buffer[] = [];
    const stream = res.Body as NodeJS.ReadableStream;
    return new Promise((resolve, reject) => {
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: res.ContentType ?? null }));
      stream.on('error', reject);
    });
  }

  async exists(key: string, bucket: 'files' | 'reports' = 'files'): Promise<boolean> {
    const Bucket = bucket === 'files' ? this.bucketFiles : this.bucketReports;
    try {
      await this.client.send(new HeadObjectCommand({ Bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async delete(key: string, bucket: 'files' | 'reports' = 'files'): Promise<void> {
    const Bucket = bucket === 'files' ? this.bucketFiles : this.bucketReports;
    await this.client.send(new DeleteObjectCommand({ Bucket, Key: key }));
  }
}
