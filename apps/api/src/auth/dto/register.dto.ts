import { IsEmail, IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PASSWORD_POLICY_PATTERN } from '@master-sheet/contracts';

export class RegisterDto {
  @ApiProperty({
    description: 'Endereço de email',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description:
      'Senha de acesso com pelo menos 8 caracteres, incluindo letra minúscula, maiúscula, número e caractere especial',
    example: 'Password123!',
  })
  @IsString()
  @Matches(PASSWORD_POLICY_PATTERN, {
    message:
      'Password must be at least 8 characters long and include lowercase, uppercase, number, and special character',
    context: { passwordPolicy: true },
  })
  password!: string;

  @ApiProperty({ description: 'Nome de exibição', example: 'Mestre do Jogo' })
  @IsString()
  name!: string;
}
