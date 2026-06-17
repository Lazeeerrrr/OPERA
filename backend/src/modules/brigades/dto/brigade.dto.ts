import { IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { BrigadeStatus } from '@prisma/client';

export class CreateBrigadeDto {
  @ApiProperty({ example: 'BR-01' })
  @IsString()
  @Length(2, 40)
  code!: string;

  @ApiProperty({ example: 'Бригада №1 (центр)' })
  @IsString()
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  homeZoneId?: string;

  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  capacity?: number;
}

export class UpdateBrigadeStatusDto {
  @ApiProperty({ enum: BrigadeStatus })
  @IsString()
  status!: BrigadeStatus;
}

export class UpdateBrigadeLocationDto {
  @ApiProperty({ example: 34.1024 })
  @IsNumber()
  lng!: number;

  @ApiProperty({ example: 44.9521 })
  @IsNumber()
  lat!: number;
}

export class AddBrigadeMemberDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty({ required: false, enum: ['BRIGADIER', 'MEMBER', 'DRIVER', 'TRAINEE'] })
  @IsOptional()
  @IsString()
  role?: string;
}
