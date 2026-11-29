import { ApiProperty, PickType } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { RegisterDto } from './register.dto';

export class ConfirmPasswordResetDto extends PickType(RegisterDto, [
  'password',
] as const) {
  @ApiProperty({ description: 'Token único de reset de senha.' })
  @IsString()
  @MinLength(16)
  token!: string;
}
