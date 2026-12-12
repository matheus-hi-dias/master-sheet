import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Query,
  Headers,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { Throttle } from '@nestjs/throttler';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { ConfirmPasswordResetDto } from './dto/confirm-password-reset.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { GetCurrentUser } from './decorators/get-user.decorator';
import type { ActiveUser, ClientPlatform } from './types/auth.types';
import { THROTTLE_POLICIES } from '../common/throttler/throttle-policies';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private config: ConfigService,
  ) {}

  private resolvePlatform(platform?: string): ClientPlatform {
    return platform === 'mobile' ? 'mobile' : 'web';
  }

  private encodePathSegments(pathname: string): string[] {
    return pathname
      .split('/')
      .filter(
        (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
      )
      .map((segment) => encodeURIComponent(segment));
  }

  private sanitizeRedirectPath(
    allowedUrl: URL,
    redirectUrl?: string,
  ): string[] {
    const defaultSegments = this.encodePathSegments(allowedUrl.pathname);

    if (
      typeof redirectUrl !== 'string' ||
      !redirectUrl ||
      redirectUrl.includes('\\') ||
      redirectUrl.startsWith('//')
    ) {
      return defaultSegments;
    }

    try {
      const candidate = new URL(redirectUrl, allowedUrl.origin);
      if (
        candidate.origin !== allowedUrl.origin ||
        (candidate.protocol !== 'http:' && candidate.protocol !== 'https:')
      ) {
        return defaultSegments;
      }

      return this.encodePathSegments(candidate.pathname);
    } catch {
      return defaultSegments;
    }
  }

  private buildRequestMeta(request: Request) {
    return {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    };
  }

  private applySessionResponse(
    response: Response,
    result: Awaited<ReturnType<AuthService['login']>>,
  ) {
    if (result.refreshTokenCookie) {
      response.cookie(
        result.refreshTokenCookie.name,
        result.refreshTokenCookie.value,
        result.refreshTokenCookie.options,
      );
    }

    return result.payload;
  }

  private clearSessionResponse(
    response: Response,
    result: Awaited<ReturnType<AuthService['logout']>>,
  ) {
    response.clearCookie(
      result.clearRefreshCookie.name,
      result.clearRefreshCookie.options,
    );
    return { message: result.message };
  }

  @Post('register')
  @Throttle(THROTTLE_POLICIES.register)
  @ApiOperation({ summary: 'Registra um novo usuário no sistema.' })
  @ApiResponse({ status: 201, description: 'Usuário registrado com sucesso.' })
  @ApiResponse({ status: 409, description: 'E-mail indisponível.' })
  async register(
    @Body() user: RegisterDto,
    @Req() request: Request,
    @Headers('x-client-platform') platform = 'web',
  ) {
    const result = await this.authService.register(
      user,
      this.resolvePlatform(platform),
      this.buildRequestMeta(request),
    );

    return result.payload;
  }

  @Post('login')
  @Throttle(THROTTLE_POLICIES.login)
  @ApiOperation({ summary: 'Autentica o usuário e retorna o token JWT.' })
  @ApiResponse({ status: 201, description: 'Login feito com sucesso.' })
  @ApiResponse({ status: 401, description: 'Credenciais inválidas.' })
  async login(
    @Body() loginDto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Headers('x-client-platform') platform = 'web',
  ) {
    const result = await this.authService.login(
      loginDto,
      this.resolvePlatform(platform),
      this.buildRequestMeta(request),
    );

    return this.applySessionResponse(response, result);
  }

  @Post('refresh')
  @Throttle(THROTTLE_POLICIES.tokenRefresh)
  @ApiOperation({
    summary: 'Rotaciona o refresh token e retorna um novo access token.',
  })
  @ApiResponse({ status: 201, description: 'Tokens renovados com sucesso.' })
  @ApiResponse({
    status: 401,
    description: 'Refresh token inválido ou expirado.',
  })
  async refresh(
    @Body() refreshTokenDto: RefreshTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Headers('x-client-platform') platform = 'web',
  ) {
    const result = await this.authService.refresh(
      {
        refreshToken: refreshTokenDto.refreshToken,
        cookieHeader: request.headers.cookie,
      },
      this.resolvePlatform(platform),
      this.buildRequestMeta(request),
    );

    return this.applySessionResponse(response, result);
  }

  @Post('logout')
  @Throttle(THROTTLE_POLICIES.logout)
  @ApiOperation({ summary: 'Revoga a sessão atual do usuário.' })
  @ApiResponse({ status: 200, description: 'Sessão encerrada com sucesso.' })
  async logout(
    @Body() refreshTokenDto: RefreshTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Headers('x-client-platform') platform = 'web',
  ) {
    return this.clearSessionResponse(
      response,
      await this.authService.logout(
        {
          cookieHeader: request.headers.cookie,
          refreshToken: refreshTokenDto.refreshToken,
        },
        this.resolvePlatform(platform),
      ),
    );
  }

  @Post('verify-email')
  @Throttle(THROTTLE_POLICIES.verifyEmail)
  @ApiOperation({ summary: 'Valida o token de verificação de e-mail.' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Get('verify-email')
  @Throttle(THROTTLE_POLICIES.verifyEmail)
  @ApiOperation({
    summary: 'Verifica o e-mail por link e redireciona para a UI.',
  })
  async verifyEmailGet(
    @Req() request: Request,
    @Query('token') token: string,
    @Res() res: Response,
    @Query('redirect') redirect?: string,
  ) {
    const wantsJson = request.accepts(['json', 'html']) === 'json';
    const configuredBase =
      this.config.get<string>('EMAIL_VERIFY_REDIRECT_BASE') ||
      this.config.get<string>('FRONTEND_URL') ||
      this.config.get<string>('APP_URL') ||
      'http://localhost:3000';
    const allowedUrl = new URL(configuredBase);
    const segments = this.sanitizeRedirectPath(allowedUrl, redirect);
    if (segments[segments.length - 1] !== 'email-verified') {
      segments.push('email-verified');
    }
    const safePath = segments.join('/');

    const respond = (status: 'success' | 'expired' | 'invalid') => {
      if (wantsJson) {
        return res.status(200).json({ status });
      }

      return res.redirect(`${allowedUrl.origin}/${safePath}?status=${status}`);
    };

    if (!token) {
      return respond('invalid');
    }

    try {
      await this.authService.verifyEmail({ token });
      return respond('success');
    } catch (err) {
      // Map known verification errors to specific statuses
      const message = (err as Error).message || '';
      if (message.toLowerCase().includes('expired')) {
        return respond('expired');
      }

      return respond('invalid');
    }
  }

  @Post('resend-verification')
  @Throttle(THROTTLE_POLICIES.resendVerification)
  @ApiOperation({
    summary:
      'Reenvia o link de verificação de e-mail para contas não verificadas.',
  })
  async resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerification(dto);
  }

  @Post('password-reset/request')
  @Throttle(THROTTLE_POLICIES.passwordResetRequest)
  @ApiOperation({ summary: 'Gera um token de redefinição de senha.' })
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @Post('password-reset/confirm')
  @Throttle(THROTTLE_POLICIES.passwordResetConfirm)
  @ApiOperation({ summary: 'Redefine a senha usando um token de uso único.' })
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto) {
    return this.authService.confirmPasswordReset(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Recupera as informações do usuário atual (logado).',
  })
  @ApiResponse({ status: 200, description: 'Usuário atual.' })
  @ApiResponse({ status: 401, description: 'Token inválido ou expirado.' })
  getMe(@GetCurrentUser() user: ActiveUser) {
    return user;
  }
}
