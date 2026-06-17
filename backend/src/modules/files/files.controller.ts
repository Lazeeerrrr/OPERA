import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { AttachmentKind } from '@prisma/client';

import { FilesService } from './files.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

class RequestUploadDto {
  @IsString() fileName!: string;
  @IsString() contentType!: string;
  @IsEnum(AttachmentKind) kind!: AttachmentKind;
  @IsOptional() @IsUUID() requestId?: string;
}

class CommitUploadDto extends RequestUploadDto {
  @IsString() storageKey!: string;
  @IsInt() @Min(0) sizeBytes!: number;
  @IsOptional() @IsString() checksum?: string;
}

@ApiTags('files')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload-url')
  @RequirePermissions('requests:attachment:write')
  @ApiOperation({ summary: 'Получить presigned-URL для прямой загрузки в MinIO' })
  requestUpload(@CurrentUser() user: JwtPayload, @Body() dto: RequestUploadDto) {
    return this.files.requestUpload({ ...dto, uploaderId: user.sub });
  }

  @Post('commit')
  @RequirePermissions('requests:attachment:write')
  @ApiOperation({ summary: 'Зафиксировать факт загрузки' })
  commit(@CurrentUser() user: JwtPayload, @Body() dto: CommitUploadDto) {
    return this.files.commit({ ...dto, uploaderId: user.sub });
  }

  @Get(':id/download-url')
  @RequirePermissions('requests:request:read')
  download(@Param('id', ParseUUIDPipe) id: string) {
    return this.files.signedDownload(id);
  }
}
