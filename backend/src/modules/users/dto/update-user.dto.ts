import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsEmail, IsEnum, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { UserStatus } from '@prisma/client';

export const PRESENCE_VALUES = ['online', 'on_field', 'on_vacation', 'sick', 'offline'] as const;
export type PresenceStatus = (typeof PRESENCE_VALUES)[number];

export class UpdateUserDto {
  @ApiProperty({ required: false })
  @IsOptional() @IsEmail()
  email?: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString()
  fullName?: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString()
  phone?: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString()
  position?: string;

  @ApiProperty({ required: false, enum: UserStatus })
  @IsOptional() @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiProperty({ required: false, description: 'Полная замена списка ролей' })
  @IsOptional() @IsArray() @ArrayMinSize(1) @IsString({ each: true })
  roleCodes?: string[];

  @ApiProperty({ required: false, description: 'Сбросить пароль (минимум 12 символов)' })
  @IsOptional() @IsString() @MinLength(12)
  newPassword?: string;

  @ApiProperty({ required: false, description: 'Статус присутствия', enum: PRESENCE_VALUES })
  @IsOptional() @IsString() @IsIn(PRESENCE_VALUES as unknown as string[])
  presenceStatus?: PresenceStatus;

  @ApiProperty({ required: false, description: 'О себе / биография' })
  @IsOptional() @IsString()
  bio?: string;
}
