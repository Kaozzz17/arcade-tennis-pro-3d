/**
 * Panel de depuración oculto para ajustar el balance en vivo.
 * Los valores por defecto (1) no alteran el juego; se restauran al recargar.
 */
export interface BalanceDebug {
  velocidadBola: number;
  gravedad: number;
  dispersionGolpe: number;
  errorIA: number;
  regeneracionEstamina: number;
}

export const BALANCE_DEBUG_DEFECTO: BalanceDebug = {
  velocidadBola: 1,
  gravedad: 1,
  dispersionGolpe: 1,
  errorIA: 1,
  regeneracionEstamina: 1,
};

export const balanceDebug: BalanceDebug = { ...BALANCE_DEBUG_DEFECTO };

export function reiniciarBalanceDebug(): void {
  Object.assign(balanceDebug, BALANCE_DEBUG_DEFECTO);
}
