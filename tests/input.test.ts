import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputManager } from '../src/core/input';

function crearMandoMock() {
  const ejes = [0, 0];
  const botones = Array.from({ length: 16 }, () =>
    ({ pressed: false, touched: false, value: 0 }) as GamepadButton,
  );
  const mando = {
    get axes() {
      return ejes;
    },
    get buttons() {
      return botones;
    },
    connected: true,
    id: 'Mando de prueba',
    index: 0,
    mapping: 'standard',
    timestamp: 0,
  } as unknown as Gamepad;

  const establecerBoton = (indice: number, valor: number): void => {
    botones[indice] = {
      pressed: valor > 0.5,
      touched: valor > 0,
      value: valor,
    } as GamepadButton;
  };

  return { mando, establecerBoton };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('entrada de mando estándar', () => {
  it('mantiene el estado y emite una sola pulsación y liberación por borde', () => {
    const { mando, establecerBoton } = crearMandoMock();
    vi.stubGlobal('navigator', { getGamepads: () => [mando] });
    const entrada = new InputManager();

    establecerBoton(0, 1);
    const pulsado = entrada.poll();
    expect(pulsado.flatHeld).toBe(true);
    expect(pulsado.flatPressed).toBe(true);

    const mantenido = entrada.poll();
    expect(mantenido.flatHeld).toBe(true);
    expect(mantenido.flatPressed).toBe(false);
    expect(mantenido.flatReleased).toBe(false);

    establecerBoton(0, 0);
    const soltado = entrada.poll();
    expect(soltado.flatHeld).toBe(false);
    expect(soltado.flatReleased).toBe(true);

    expect(entrada.poll().flatReleased).toBe(false);
  });

  it('asigna botones, cruceta, gatillos y eje analógico según el estándar', () => {
    const { mando, establecerBoton } = crearMandoMock();
    const gamepads: Array<Gamepad | null> = [mando];
    vi.stubGlobal('navigator', { getGamepads: () => gamepads });
    const entrada = new InputManager();

    establecerBoton(1, 1);
    establecerBoton(2, 1);
    establecerBoton(3, 1);
    establecerBoton(4, 1);
    establecerBoton(5, 1);
    establecerBoton(8, 1);
    establecerBoton(9, 1);
    establecerBoton(10, 1);
    establecerBoton(11, 1);
    establecerBoton(13, 1);
    establecerBoton(7, 0.6);
    (mando.axes as number[])[0] = 0.6;

    const estado = entrada.poll();
    expect(estado.topspinHeld).toBe(true);
    expect(estado.topspinPressed).toBe(true);
    expect(estado.sliceHeld).toBe(true);
    expect(estado.lobHeld).toBe(true);
    expect(estado.specialPressed).toBe(true);
    expect(estado.divePressed).toBe(true);
    expect(estado.orderPressed).toBe(true);
    expect(estado.pausePressed).toBe(true);
    expect(estado.cameraPressed).toBe(true);
    expect(estado.challengePressed).toBe(true);
    expect(estado.sprint).toBe(true);
    expect(estado.moveX).toBeGreaterThan(0);
    expect(estado.moveY).toBeGreaterThan(0);
    expect(estado.gamepadConnected).toBe(true);
    expect(estado.gamepadName).toBe('Mando de prueba');

    gamepads[0] = null;
    const desconectado = entrada.poll();
    expect(desconectado.gamepadConnected).toBe(false);
    expect(desconectado.flatHeld).toBe(false);
    expect(desconectado.moveX).toBe(0);
    expect(desconectado.moveY).toBe(0);
  });

  it('ignora la deriva pequeña del stick dentro de la zona muerta', () => {
    const { mando } = crearMandoMock();
    (mando.axes as number[])[0] = 0.12;
    (mando.axes as number[])[1] = -0.08;
    vi.stubGlobal('navigator', { getGamepads: () => [mando] });

    const estado = new InputManager().poll();
    expect(estado.moveX).toBe(0);
    expect(estado.moveY).toBe(0);
  });
});
