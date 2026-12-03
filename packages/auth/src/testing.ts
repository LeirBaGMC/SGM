import { exportJWK, generateKeyPair, jwtVerify, SignJWT, type KeyLike } from 'jose';
import { AccessTokenVerifier, AuthUser, Rol, rolesFromGroups } from './types';

/**
 * SOLO PARA PRUEBAS AUTOMATIZADAS. Firma tokens con una llave generada en memoria al
 * iniciar la prueba. La app en ejecución nunca usa este verificador: AuthModule.forRoot()
 * siempre construye el de Cognito.
 */
export interface TestAuth {
  verifier: AccessTokenVerifier;
  token(input: { sub: string; roles?: Rol[]; expiresIn?: string; tokenUse?: string; clientId?: string }): Promise<string>;
}

const ISSUER = 'https://pruebas.sgm.local';
const CLIENT_ID = 'cliente-pruebas';

export async function createTestAuth(): Promise<TestAuth> {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  await exportJWK(publicKey); // valida que la llave es exportable, como un JWKS real

  const verifier: AccessTokenVerifier = {
    async verify(accessToken: string): Promise<AuthUser> {
      const { payload } = await jwtVerify(accessToken, publicKey as KeyLike, { issuer: ISSUER });
      if (payload.token_use !== 'access') throw new Error('token_use debe ser access');
      if (payload.client_id !== CLIENT_ID) throw new Error('client_id no autorizado');
      return {
        sub: String(payload.sub),
        username: String(payload.username ?? payload.sub),
        roles: rolesFromGroups(payload['cognito:groups']),
        accessToken,
      };
    },
  };

  return {
    verifier,
    token: ({ sub, roles = [], expiresIn = '10m', tokenUse = 'access', clientId = CLIENT_ID }) =>
      new SignJWT({ token_use: tokenUse, client_id: clientId, username: sub, 'cognito:groups': roles })
        .setProtectedHeader({ alg: 'RS256' })
        .setSubject(sub)
        .setIssuer(ISSUER)
        .setIssuedAt()
        .setExpirationTime(expiresIn)
        .sign(privateKey),
  };
}
