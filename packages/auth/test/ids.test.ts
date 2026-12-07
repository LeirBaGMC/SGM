import { BadRequestException } from '@nestjs/common';
import { esId, ParseIdPipe } from '../src';

describe('identificadores', () => {
  const cognito = 'b408d4d8-a0b1-70c2-f3d4-0123456789ab'; // versión 7, variante f (formato real de Cognito)
  const propio = '3f1c2b9e-4d5a-4b6c-8d7e-9f0a1b2c3d4e'; // UUID v4

  it('acepta los sub de Cognito y los UUID v4', () => {
    expect(esId(cognito)).toBe(true);
    expect(esId(propio)).toBe(true);
    expect(esId(propio.toUpperCase())).toBe(true);
  });

  it('rechaza lo que no tiene forma 8-4-4-4-12 hexadecimal', () => {
    for (const v of ['', 'abc', `${propio}0`, propio.replace(/-/g, ''), 'g408d4d8-a0b1-70c2-f3d4-0123456789ab', 12, null])
      expect(esId(v)).toBe(false);
  });

  it('ParseIdPipe devuelve el valor o responde 400', () => {
    const pipe = new ParseIdPipe();
    expect(pipe.transform(cognito)).toBe(cognito);
    expect(() => pipe.transform('../etc')).toThrow(BadRequestException);
  });
});
