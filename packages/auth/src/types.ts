export const ROLES = ['admin', 'coordinador', 'tutor', 'postulante'] as const;
export type Rol = (typeof ROLES)[number];

/** Usuario autenticado. El ID sale SIEMPRE del token (sub), nunca del cuerpo de la petición. */
export interface AuthUser {
  sub: string;
  username: string;
  roles: Rol[];
  /** Access Token original, para reenviarlo en llamadas internas iniciadas por el usuario. */
  accessToken: string;
}

export interface AccessTokenVerifier {
  verify(accessToken: string): Promise<AuthUser>;
}

/** Convierte los grupos de Cognito en roles. Sin grupo = postulante (MASTER_PLAN §7). */
export function rolesFromGroups(groups: unknown): Rol[] {
  const list = Array.isArray(groups) ? groups.filter((g): g is string => typeof g === 'string') : [];
  const roles = list.filter((g): g is Rol => (ROLES as readonly string[]).includes(g));
  return roles.length > 0 ? roles : ['postulante'];
}
