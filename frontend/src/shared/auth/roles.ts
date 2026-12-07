export const ROLES = ["admin", "coordinador", "tutor", "postulante"] as const;
export type Rol = (typeof ROLES)[number];

/** Lee el payload de un JWT sin validarlo (la validación la hace cada servicio). */
export function leerPayload(token: string | undefined): Record<string, unknown> | null {
  const parte = token?.split(".")[1];
  if (!parte) return null;
  try {
    const base64 = parte.replace(/-/g, "+").replace(/_/g, "/");
    const relleno = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const bytes = Uint8Array.from(atob(relleno), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Roles = grupos de Cognito del Access Token (MASTER_PLAN §7).
 * Un usuario sin grupo se trata como postulante. Grupos desconocidos se ignoran.
 */
export function rolesDelToken(accessToken: string | undefined): Rol[] {
  const payload = leerPayload(accessToken);
  if (!payload) return [];
  const grupos = Array.isArray(payload["cognito:groups"]) ? payload["cognito:groups"] : [];
  const roles = ROLES.filter((r) => grupos.includes(r));
  return roles.length ? roles : ["postulante"];
}
