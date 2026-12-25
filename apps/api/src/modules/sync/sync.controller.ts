import { Body, Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { SyncService } from './sync.service';

@Controller('sync')
export class SyncController {
  constructor(
    private readonly authService: AuthService,
    private readonly syncService: SyncService,
  ) {}

  @Post('batch')
  public pushBatch(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: unknown,
  ) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      throw new UnauthorizedException('Bearer access token is required for cloud sync.');
    }
    const { sub: userId } = this.authService.verifyAccessToken(token);
    return this.syncService.processBatch(userId, body);
  }
}
