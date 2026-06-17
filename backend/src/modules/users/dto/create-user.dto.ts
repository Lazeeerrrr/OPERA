import { ArrayMinSize, IsArray, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateUserDto {
  @ApiProperty({ example: 'ivanov@opera.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Иван Иванов' })
  @IsString()
  fullName!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  position?: string;

  @ApiProperty({ example: ['BRIGADIER'], description: 'Коды ролей' })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  roleCodes!: string[];

  @ApiProperty({ example: 'Init1234!' })
  @IsString()
  @MinLength(12)
  initialPassword!: string;
}
