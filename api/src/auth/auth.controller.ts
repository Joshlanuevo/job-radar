import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { SESSION_COOKIE, sessionCookieOptions } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';
import { Public } from './public.decorator.js';

@Controller('auth')
export class AuthController {
  private readonly isProd: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.isProd = config.get('NODE_ENV') === 'production';
  }

  @Public()
  @Post('google')
  @HttpCode(200)
  async google(@Body() dto: GoogleLoginDto, @Res({ passthrough: true }) res: Response) {
    const { user, token } = await this.auth.loginWithGoogle(dto.credential);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(this.isProd));
    return user;
  }

  @Get('me')
  me(@CurrentUser() userId: string) {
    return this.auth.getUser(userId);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }
}