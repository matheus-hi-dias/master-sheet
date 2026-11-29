import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class ResendVerificationDto {
  @ApiProperty({
    description: 'Endereço de e-mail para reenvio do link de verificação.',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;
}
