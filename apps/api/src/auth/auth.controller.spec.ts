jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { authRegisterResponseSchema } from '@master-sheet/contracts';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import type { RegisterDto } from './dto/register.dto';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {},
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn() },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('returns the unwrapped flat AuthRegisterResponse payload', async () => {
      const registerMock = jest.fn().mockResolvedValue({
        payload: {
          user: {
            id: '00000000-0000-4000-8000-000000000001',
            email: 'hero@example.com',
            name: 'Hero',
            emailVerified: false,
          },
          email_verification_required: true,
        },
      });
      (
        controller['authService'] as unknown as { register: jest.Mock }
      ).register = registerMock;

      const dto: RegisterDto = {
        email: 'hero@example.com',
        password: 'Password123!',
        name: 'Hero',
      };
      const req = {
        ip: '127.0.0.1',
        headers: { 'user-agent': 'jest-test' },
      } as unknown as Request;

      const response = await controller.register(dto, req, 'web');

      expect(registerMock).toHaveBeenCalledWith(dto, 'web', {
        ip: '127.0.0.1',
        userAgent: 'jest-test',
      });
      expect(authRegisterResponseSchema.parse(response)).toEqual({
        user: {
          id: '00000000-0000-4000-8000-000000000001',
          email: 'hero@example.com',
          name: 'Hero',
          emailVerified: false,
        },
        email_verification_required: true,
      });
      expect('payload' in response).toBe(false);
    });
  });

  describe('verifyEmailGet', () => {
    let authServiceMock: { verifyEmail: jest.Mock };
    let configServiceMock: { get: jest.Mock };

    beforeEach(() => {
      authServiceMock = controller['authService'] as any;
      authServiceMock.verifyEmail = jest.fn();
      configServiceMock = controller['config'] as any;
      configServiceMock.get.mockReturnValue('http://localhost:3000');
    });

    it('redirects to default base URL when external malicious redirect is supplied', async () => {
      authServiceMock.verifyEmail.mockResolvedValue({});
      const req = { accepts: jest.fn().mockReturnValue('html') } as any;
      const res = { redirect: jest.fn() } as any;

      await controller.verifyEmailGet(
        req,
        'valid-token',
        res,
        'https://evil-attacker-site.com',
      );

      expect(res.redirect).toHaveBeenCalledWith(
        'http://localhost:3000/email-verified?status=success',
      );
    });

    it('allows redirect when origin matches configured base URL', async () => {
      authServiceMock.verifyEmail.mockResolvedValue({});
      const req = { accepts: jest.fn().mockReturnValue('html') } as any;
      const res = { redirect: jest.fn() } as any;

      await controller.verifyEmailGet(
        req,
        'valid-token',
        res,
        'http://localhost:3000/custom-path',
      );

      expect(res.redirect).toHaveBeenCalledWith(
        'http://localhost:3000/custom-path/email-verified?status=success',
      );
    });

    it('allows relative path redirects', async () => {
      authServiceMock.verifyEmail.mockResolvedValue({});
      const req = { accepts: jest.fn().mockReturnValue('html') } as any;
      const res = { redirect: jest.fn() } as any;

      await controller.verifyEmailGet(req, 'valid-token', res, '/welcome');

      expect(res.redirect).toHaveBeenCalledWith(
        'http://localhost:3000/welcome/email-verified?status=success',
      );
    });

    it('falls back to base URL on protocol-relative, backslash, or array redirects', async () => {
      authServiceMock.verifyEmail.mockResolvedValue({});
      const req = { accepts: jest.fn().mockReturnValue('html') } as any;
      const res = { redirect: jest.fn() } as any;

      await controller.verifyEmailGet(req, 'valid-token', res, '//evil.com');
      await controller.verifyEmailGet(req, 'valid-token', res, '/\\evil.com');
      await controller.verifyEmailGet(req, 'valid-token', res, [
        '/a',
        '/b',
      ] as unknown as string);

      expect(res.redirect).toHaveBeenNthCalledWith(
        1,
        'http://localhost:3000/email-verified?status=success',
      );
      expect(res.redirect).toHaveBeenNthCalledWith(
        2,
        'http://localhost:3000/email-verified?status=success',
      );
      expect(res.redirect).toHaveBeenNthCalledWith(
        3,
        'http://localhost:3000/email-verified?status=success',
      );
    });

    it('avoids duplicating trailing email-verified path segment', async () => {
      authServiceMock.verifyEmail.mockResolvedValue({});
      const req = { accepts: jest.fn().mockReturnValue('html') } as any;
      const res = { redirect: jest.fn() } as any;

      await controller.verifyEmailGet(
        req,
        'valid-token',
        res,
        '/auth/email-verified',
      );

      expect(res.redirect).toHaveBeenCalledWith(
        'http://localhost:3000/auth/email-verified?status=success',
      );
    });
  });

  describe('logout', () => {
    it('clears the refresh cookie using matching cookie attributes returned by AuthService', async () => {
      const clearOptions = {
        httpOnly: true,
        secure: true,
        sameSite: 'lax' as const,
        path: '/',
      };
      (controller['authService'] as unknown as { logout: jest.Mock }).logout =
        jest.fn().mockResolvedValue({
          message: 'Sessão encerrada com sucesso.',
          clearRefreshCookie: {
            name: 'master-sheet-refresh-token',
            options: clearOptions,
          },
        });
      const req = { headers: { cookie: '' } } as unknown as Request;
      const clearCookie = jest.fn();
      const res = { clearCookie } as unknown as Response;

      const body = await controller.logout({}, req, res, 'web');

      expect(clearCookie).toHaveBeenCalledWith(
        'master-sheet-refresh-token',
        clearOptions,
      );
      expect(body).toEqual({ message: 'Sessão encerrada com sucesso.' });
    });
  });
});
