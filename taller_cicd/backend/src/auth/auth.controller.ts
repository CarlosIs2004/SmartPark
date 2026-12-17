import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegistroDto } from './dto/registro.dto';
import { VerificarDto } from './dto/verificar.dto';
import { LoginDto } from './dto/login.dto';
import { ReenviarDto } from './dto/reenviar.dto';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('registro')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  registro(@Body() dto: RegistroDto) { return this.service.registrar(dto); }

  @Post('verificar')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  verificar(@Body() dto: VerificarDto) { return this.service.verificar(dto); }

  @Post('reenviar')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  reenviar(@Body() dto: ReenviarDto) { return this.service.reenviar(dto.username); }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: LoginDto) { return this.service.login(dto); }

  // Parqueo asks here on every attendant request, always from its own address,
  // so the per-address limit (60 a minute) cut off the whole panel. The route
  // needs a valid JWT; the limits that stop password guessing stay above.
  @Get('perfil')
  @SkipThrottle()
  @UseGuards(AuthGuard('jwt'))
  perfil(@Req() req: { user: unknown }) { return req.user; }

  @Get('admin/usuarios')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('ADMINISTRADOR')
  usuarios() { return this.service.listarUsuarios(); }
}
