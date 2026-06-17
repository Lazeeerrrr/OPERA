import { IsString, Length, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTenantDto {
  @ApiProperty({ example: 'svyaz-krym', description: 'URL-slug организации' })
  @IsString()
  @Matches(/^[a-z0-9-]+$/, { message: 'slug должен содержать только a-z0-9-' })
  @Length(3, 60)
  slug!: string;

  @ApiProperty({ example: 'ООО «Связь-Крым»' })
  @IsString()
  @Length(2, 200)
  name!: string;

  @ApiProperty({ example: 'telecom', enum: ['telecom', 'emergency', 'construction', 'utilities', 'energy', 'logistics', 'service'] })
  @IsString()
  industry!: string;
}
