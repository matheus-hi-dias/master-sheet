import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MinLength } from 'class-validator';
import { PASSWORD_POLICY_PATTERN } from '@master-sheet/contracts';

export class ConfirmPasswordResetDto {
  @ApiProperty({ description: 'Token único de reset de senha.' })
  @IsString()
  @MinLength(16)
  token!: string;

  @ApiProperty({
    description:
      'Nova senha da conta com pelo menos 8 caracteres, incluindo letra minúscula, maiúscula, número e caractere especial.',
    example: 'Password123!',
  })
  @IsString()
  @Matches(PASSWORD_POLICY_PATTERN, {
    message:
      'Password must be at least 8 characters long and include lowercase, uppercase, number, and special character',
    context: { passwordPolicy: true },
  })
  password!: string;
}
