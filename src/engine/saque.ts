import type { GameInputState, ShotType } from '../types/game';

/** El saque tiene una elección de efecto explícita, independiente del peloteo. */
export function resolverTipoSaque(
  entrada: Pick<
    GameInputState,
    | 'flatReleased'
    | 'topspinReleased'
    | 'sliceReleased'
    | 'lobReleased'
    | 'topspinHeld'
    | 'sliceHeld'
    | 'lobHeld'
    | 'downHeld'
  >,
): ShotType {
  if (
    entrada.sliceReleased ||
    entrada.sliceHeld ||
    (entrada.downHeld &&
      (entrada.topspinReleased ||
        entrada.lobReleased ||
        entrada.topspinHeld ||
        entrada.lobHeld))
  ) {
    return 'slice';
  }
  if (entrada.topspinReleased || entrada.topspinHeld) return 'topspin';
  return 'flat';
}
