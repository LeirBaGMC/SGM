import { describe as describeText } from '../src/audit/recorder';

describe('descripción del historial', () => {
  it('incluye observaciones y compromisos del seguimiento', () => {
    expect(describeText('seguimiento.registrado', {
      observaciones: '  Tiene   poco tiempo ',
      compromisos: [{ descripcion: 'Entregar el proyecto' }, { descripcion: 'Subir certificado' }],
    }, 'Seguimiento registrado')).toBe(
      'Seguimiento registrado. Observaciones: Tiene poco tiempo. Compromisos: Entregar el proyecto; Subir certificado',
    );
    expect(describeText('seguimiento.registrado', {}, 'Seguimiento registrado')).toBe('Seguimiento registrado');
  });

  it('describe cada cambio de compromiso y recorta textos largos', () => {
    expect(describeText('compromiso.actualizado', { operacion: 'CUMPLIDO', descripcion: 'Entregar' }, 'x'))
      .toBe('Compromiso cumplido: Entregar');
    expect(describeText('compromiso.actualizado', { operacion: 'AGREGADO', descripcion: 'a'.repeat(400) }, 'x')!.length)
      .toBeLessThan(330);
    expect(describeText('evidencia.aprobada', {}, 'Evidencia aprobada')).toBe('Evidencia aprobada');
  });
});
