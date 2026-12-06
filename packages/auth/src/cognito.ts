import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { AccessTokenVerifier, AuthUser, rolesFromGroups } from './types';

export interface CognitoConfig {
  userPoolId: string;
  clientId: string | string[];
}

/**
 * Verificador real. aws-jwt-verify comprueba: firma con el JWKS del User Pool, `iss`,
 * `exp`, `token_use = access` y `client_id`. Es el ÚNICO verificador que usa la app en ejecución.
 */
export function cognitoAccessTokenVerifier(config: CognitoConfig): AccessTokenVerifier {
  if (!config.userPoolId || !config.clientId || (Array.isArray(config.clientId) && config.clientId.length === 0)) {
    throw new Error('Falta COGNITO_USER_POOL_ID o COGNITO_CLIENT_IDS');
  }
  const verifier = CognitoJwtVerifier.create({
    userPoolId: config.userPoolId,
    tokenUse: 'access',
    clientId: config.clientId,
  });
  return {
    async verify(accessToken: string): Promise<AuthUser> {
      const payload = await verifier.verify(accessToken);
      return {
        sub: payload.sub,
        username: String(payload.username ?? payload.sub),
        roles: rolesFromGroups(payload['cognito:groups']),
        accessToken,
      };
    },
  };
}

/** Lee la configuración desde variables de entorno. */
export function cognitoVerifierFromEnv(env: NodeJS.ProcessEnv = process.env): AccessTokenVerifier {
  return cognitoAccessTokenVerifier({
    userPoolId: env.COGNITO_USER_POOL_ID ?? '',
    clientId: (env.COGNITO_CLIENT_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  });
}
