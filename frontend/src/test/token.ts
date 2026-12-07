/** JWT sin firma para pruebas de UI (la firma la valida el backend). */
export function tokenFalso(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "none" })}.${b64(payload)}.firma`;
}
