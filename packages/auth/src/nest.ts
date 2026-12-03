import {
  CanActivate, createParamDecorator, DynamicModule, ExecutionContext, ForbiddenException,
  Global, Inject, Injectable, Module, SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import { AccessTokenVerifier, AuthUser, Rol } from './types';
import { cognitoVerifierFromEnv } from './cognito';

export const ACCESS_TOKEN_VERIFIER = Symbol('ACCESS_TOKEN_VERIFIER');
const PUBLIC_KEY = 'sgm:public';
const ROLES_KEY = 'sgm:roles';
const INTERNAL_KEY = 'sgm:internal';

/** Ruta sin login (solo /health y la FAQ pública). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
/** Roles permitidos. Además de esto, el servicio valida que el recurso sea del usuario. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);
/** Ruta interna /internal/v1/...: exige la cabecera X-Internal-Token. */
export const Internal = () => SetMetadata(INTERNAL_KEY, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = ctx.switchToHttp().getRequest().user as AuthUser | undefined;
  if (!user) throw new UnauthorizedException();
  return user;
});

function metadata<T>(reflector: Reflector, key: string, ctx: ExecutionContext): T | undefined {
  return reflector.getAllAndOverride<T>(key, [ctx.getHandler(), ctx.getClass()]);
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ACCESS_TOKEN_VERIFIER) private readonly verifier: AccessTokenVerifier,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (metadata<boolean>(this.reflector, PUBLIC_KEY, ctx)) return true;
    const req = ctx.switchToHttp().getRequest();

    if (metadata<boolean>(this.reflector, INTERNAL_KEY, ctx)) {
      const expected = process.env.INTERNAL_TOKEN ?? '';
      const received = String(req.headers['x-internal-token'] ?? '');
      if (!expected || !sameSecret(received, expected)) throw new UnauthorizedException('Token interno inválido');
      // Si la llamada interna nace de un usuario, también trae su Access Token.
      const header = String(req.headers.authorization ?? '');
      if (header.startsWith('Bearer ')) req.user = await this.verify(header.slice(7));
      return true;
    }

    const header = String(req.headers.authorization ?? '');
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('Falta el Access Token');
    const user = await this.verify(header.slice(7));
    req.user = user;

    const roles = metadata<Rol[]>(this.reflector, ROLES_KEY, ctx);
    if (roles && roles.length > 0 && !roles.some((r) => user.roles.includes(r))) {
      throw new ForbiddenException('Tu rol no permite esta acción');
    }
    return true;
  }

  private async verify(token: string): Promise<AuthUser> {
    try {
      return await this.verifier.verify(token);
    } catch {
      throw new UnauthorizedException('Access Token inválido o vencido');
    }
  }
}

@Global()
@Module({})
export class AuthModule {
  /** En la app: verificador de Cognito desde variables de entorno. Las pruebas lo reemplazan con overrideProvider. */
  static forRoot(): DynamicModule {
    return {
      module: AuthModule,
      providers: [
        { provide: ACCESS_TOKEN_VERIFIER, useFactory: () => cognitoVerifierFromEnv() },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
      exports: [ACCESS_TOKEN_VERIFIER],
    };
  }
}
