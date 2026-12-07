import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/**
 * Identificador con forma de UUID (8-4-4-4-12 hexadecimal), sin exigir versión ni variante.
 * Los `sub` de Cognito no cumplen la variante RFC 4122 (p. ej. `xxxxxxxx-xxxx-70xx-fxxx-...`),
 * así que IsUUID/ParseUUIDPipe los rechazan. Sirve también para los UUID v4 propios.
 */
export const ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const esId = (valor: unknown): valor is string => typeof valor === 'string' && ID_REGEX.test(valor);

/** Reemplazo de ParseUUIDPipe para parámetros de ruta. */
@Injectable()
export class ParseIdPipe implements PipeTransform<unknown, string> {
  transform(valor: unknown): string {
    if (!esId(valor)) throw new BadRequestException('Identificador inválido.');
    return valor;
  }
}
