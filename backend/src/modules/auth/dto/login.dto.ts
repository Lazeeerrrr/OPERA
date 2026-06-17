import { IsEmail, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'admin@opera.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Admin1234!', minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;
}
