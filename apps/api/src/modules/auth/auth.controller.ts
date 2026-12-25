import { Body, Controller, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  public register(@Body() body: unknown) {
    return this.authService.register(body);
  }

  @Post('login')
  @HttpCode(200)
  public login(@Body() body: unknown) {
    return this.authService.login(body);
  }

  @Post('refresh')
  @HttpCode(200)
  public refresh(@Body() body: { refreshToken?: string }) {
    if (!body?.refreshToken) {
      throw new UnauthorizedException('Refresh token is required.');
    }
    return this.authService.rotateRefreshToken(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  public logout(@Body() body: { refreshToken?: string }) {
    if (body?.refreshToken) {
      this.authService.revokeRefreshToken(body.refreshToken);
    }
  }

  @Post('verify')
  @HttpCode(200)
  public verify(@Headers('authorization') authHeader?: string) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : '';
    return this.authService.verifyAccessToken(token);
  }
}
