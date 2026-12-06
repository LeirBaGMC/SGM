import { AuthUser, Rol } from "@sgm/auth";

export interface IdentityProfile {
  email: string;
  nombres: string;
  apellidos: string;
}

/** El dominio no depende de llamadas directas a Cognito. */
export abstract class IdentityProvider {
  abstract profile(user: AuthUser): Promise<IdentityProfile>;
  abstract replaceRoles(username: string, roles: Rol[]): Promise<void>;
  abstract setEnabled(username: string, enabled: boolean): Promise<void>;
}
