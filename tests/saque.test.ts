import { describe, expect, it } from 'vitest';
import { resolverTipoSaque } from '../src/engine/saque';
import type { GameInputState } from '../src/types/game';

function entradaSaque(
  cambios: Partial<
    Pick<
      GameInputState,
      | 'flatReleased'
      | 'topspinReleased'
      | 'sliceReleased'
      | 'lobReleased'
      | 'topspinHeld'
      | 'sliceHeld'
      | 'lobHeld'
      | 'downHeld'
    >
  > = {},
): Pick<
  GameInputState,
  | 'flatReleased'
  | 'topspinReleased'
  | 'sliceReleased'
  | 'lobReleased'
  | 'topspinHeld'
  | 'sliceHeld'
  | 'lobHeld'
  | 'downHeld'
> {
  return {
    flatReleased: false,
    topspinReleased: false,
    sliceReleased: false,
    lobReleased: false,
    topspinHeld: false,
    sliceHeld: false,
    lobHeld: false,
    downHeld: false,
    ...cambios,
  };
}

describe('Elección de efecto del saque', () => {
  it('separa plano, liftado y cortado del selector de golpes de peloteo', () => {
    expect(resolverTipoSaque(entradaSaque({ flatReleased: true }))).toBe('flat');
    expect(resolverTipoSaque(entradaSaque({ topspinReleased: true }))).toBe('topspin');
    expect(resolverTipoSaque(entradaSaque({ sliceReleased: true }))).toBe('slice');
  });

  it('interpreta abajo + liftado como saque cortado en teclado', () => {
    expect(
      resolverTipoSaque(entradaSaque({ topspinReleased: true, downHeld: true })),
    ).toBe('slice');
  });

  it('mantiene plano al soltar J aunque se esté apuntando hacia abajo', () => {
    expect(resolverTipoSaque(entradaSaque({ flatReleased: true, downHeld: true }))).toBe(
      'flat',
    );
  });

  it('conserva el efecto del botón mantenido si el cierre ejecuta el saque', () => {
    expect(resolverTipoSaque(entradaSaque({ topspinHeld: true }))).toBe('topspin');
    expect(
      resolverTipoSaque(entradaSaque({ topspinHeld: true, downHeld: true })),
    ).toBe('slice');
  });
});
