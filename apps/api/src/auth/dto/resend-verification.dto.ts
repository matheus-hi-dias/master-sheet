import { PickType } from '@nestjs/swagger';
import { RegisterDto } from './register.dto';

export class ResendVerificationDto extends PickType(RegisterDto, [
  'email',
] as const) {}
