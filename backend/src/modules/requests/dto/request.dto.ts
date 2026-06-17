import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { RequestPriority } from '@prisma/client';

export class GeoPointDto {
  @ApiProperty({ example: 34.1024 }) @IsNumber() lng!: number;
  @ApiProperty({ example: 44.9521 }) @IsNumber() lat!: number;
}

export class CreateRequestDto {
  @ApiProperty({ example: 'Авария ВОЛС на ул. Ленина 12' })
  @IsString() @Length(3, 300)
  title!: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString()
  description?: string;

  @ApiProperty({ description: 'UUID типа заявки (RequestType)' })
  @IsUUID()
  typeId!: string;

  @ApiProperty({ enum: RequestPriority, default: RequestPriority.NORMAL })
  @IsOptional() @IsEnum(RequestPriority)
  priority?: RequestPriority;

  @ApiProperty({ required: false })
  @IsOptional() @IsString()
  addressText?: string;

  @ApiProperty({ type: GeoPointDto, required: false })
  @IsOptional() @ValidateNested() @Type(() => GeoPointDto)
  location?: GeoPointDto;

  @ApiProperty({ required: false, description: 'UUID бригады/подразделения' })
  @IsOptional() @IsUUID()
  brigadeId?: string;

  @ApiProperty({ required: false, description: 'UUID исполнителей (массив)' })
  @IsOptional() @IsArray() @IsUUID('4', { each: true })
  assigneeIds?: string[];

  @ApiProperty({ required: false, description: 'ФИО клиента' })
  @IsOptional() @IsString()
  clientName?: string;

  @ApiProperty({ required: false, description: 'Телефон клиента' })
  @IsOptional() @IsString()
  clientPhone?: string;

  @ApiProperty({ required: false, description: 'Объект клиента' })
  @IsOptional() @IsString()
  clientObject?: string;

  @ApiProperty({ required: false, description: 'Кастомные поля по схеме типа' })
  @IsOptional() @IsObject()
  customData?: Record<string, unknown>;

  @ApiProperty({ required: false, description: 'UUID родительской заявки (для подзадач)' })
  @IsOptional() @IsUUID()
  parentId?: string;

  @ApiProperty({ required: false, description: 'Запланированная дата/время выезда (ISO 8601)' })
  @IsOptional() @IsDateString()
  scheduledAt?: string;

  @ApiProperty({ required: false, description: 'Крайний срок выполнения (ISO 8601, опционально)' })
  @IsOptional() @IsDateString()
  deadlineAt?: string;
}

export class TransitionRequestDto {
  @ApiProperty({ example: 'ASSIGN' })
  @IsString()
  event!: string;

  @ApiProperty({ required: false }) @IsOptional() @IsString()
  reason?: string;

  @ApiProperty({ required: false }) @IsOptional() @IsObject()
  payload?: Record<string, unknown>;
}

export class AssignRequestDto {
  @ApiProperty() @IsUUID() brigadeId!: string;
  @ApiProperty({ required: false, description: 'Список UUID исполнителей (заменяет существующих)' })
  @IsOptional() @IsArray() @IsUUID('4', { each: true })
  assigneeIds?: string[];
  @ApiProperty({ required: false }) @IsOptional() @IsString() reason?: string;
}

export class AddCommentDto {
  @ApiProperty({ example: 'Выехали в 14:25. ETA 20 мин.' })
  @IsString() @Length(1, 4000)
  body!: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  isInternal?: boolean;
}

export class ScheduleRequestDto {
  @ApiProperty({ required: false, description: 'Запланированная дата/время выезда (ISO 8601). null — снять.' })
  @IsOptional() @IsDateString()
  scheduledAt?: string | null;

  @ApiProperty({ required: false, description: 'Крайний срок (ISO 8601). null — снять.' })
  @IsOptional() @IsDateString()
  deadlineAt?: string | null;

  @ApiProperty({ required: false, description: 'Причина переноса / комментарий' })
  @IsOptional() @IsString()
  reason?: string;
}

export class CalendarQueryDto {
  @ApiProperty({ example: '2026-05-01T00:00:00.000Z' })
  @IsDateString()
  from!: string;

  @ApiProperty({ example: '2026-05-31T23:59:59.999Z' })
  @IsDateString()
  to!: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsUUID()
  brigadeId?: string;
}

export class ListRequestsQueryDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() search?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() state?: string;
  @ApiProperty({ required: false, enum: RequestPriority }) @IsOptional() @IsEnum(RequestPriority) priority?: RequestPriority;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() typeId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() brigadeId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() geoZoneId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() scheduledFrom?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() scheduledTo?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() take?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() skip?: string;
  @ApiProperty({ required: false, isArray: true }) @IsOptional() @IsArray() include?: string[];
}
