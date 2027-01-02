import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputManager } from '../src/core/input';

type Handler = (ev: unknown) => void;

function crearEntornoPointer(rect = { left: 0, top: 0, width: 640, height: 360 }) {
  const handlers = new Map<string, Handler[]>();
  const add = (tipo: string, fn: Handler): void => {
    const lista = handlers.get(tipo) ?? [];
    lista.push(fn);
    handlers.set(tipo, lista);
  };
  const remove = (tipo: string, fn: Handler): void => {
    handlers.set(
      tipo,
      (handlers.get(tipo) ?? []).filter((h) => h !== fn),
    );
  };
  const fakeWindow = { addEventListener: add, removeEventListener: remove };
  vi.stubGlobal('window', fakeWindow);
  const el = {
    style: {} as Record<string, string>,
    getBoundingClientRect: () => rect,
    addEventListener: add,
    removeEventListener: remove,
    setPointerCapture: () => undefined,
    releasePointerCapture: () => undefined,
    hasPointerCapture: () => false,
  };
  const input = new InputManager();
  input.attach(el as unknown as HTMLElement);
  const disparar = (tipo: string, ev: Record<string, unknown>): void => {
    for (const fn of handlers.get(tipo) ?? []) fn(ev);
  };
  const pointer = (tipo: string, clientX: number, clientY: number, pointerId = 1): void => {
    disparar(tipo, {
      pointerId,
      pointerType: 'mouse',
      button: 0,
      clientX,
      clientY,
      preventDefault: () => undefined,
    });
  };
  return { input, pointer, el };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('controles pointer (ratón y táctil)', () => {
  it('tocar la parte superior de la bola ejecuta un topspin', () => {
    const { input, pointer } = crearEntornoPointer();
    input.setContextoCombate({ bola: { x: 0.5, y: 0.5, r: 0.03 }, esSaque: false });
    pointer('pointerdown', 320, 150);
    pointer('pointerup', 320, 150);
    const estado = input.poll();
    expect(estado.topspinReleased).toBe(true);
    expect(estado.golpeRaton).toBe('topspin');
    expect(estado.ratonGolpe).toBe(true);
    expect(estado.punteroX).toBeTypeOf('number');
    expect(estado.gamepadConnected).toBe(false);
  });

  it('tocar los laterales ejecuta slice y la parte inferior dejada/backspin', () => {
    const { input, pointer } = crearEntornoPointer();
    input.setContextoCombate({ bola: { x: 0.5, y: 0.5, r: 0.03 }, esSaque: false });
    pointer('pointerdown', 365, 180);
    pointer('pointerup', 365, 180);
    const lateral = input.poll();
    expect(lateral.sliceReleased).toBe(true);
    expect(lateral.golpeRaton).toBe('slice');

    pointer('pointerdown', 320, 212);
    pointer('pointerup', 320, 212);
    const abajo = input.poll();
    expect(abajo.lobReleased).toBe(true);
    expect(abajo.downHeld).toBe(true);
    expect(abajo.golpeRaton).toBe('drop');
  });

  it('mantener y arrastrar hacia atrás carga potencia y soltar golpea con puntería', () => {
    const { input, pointer } = createSetup();
    pointer('pointerdown', 500, 120);
    pointer('pointermove', 250, 250, 1);
    const cargando = input.poll();
    expect(cargando.flatHeld).toBe(true);
    expect(cargando.ratonGolpe).toBe(true);
    expect(cargando.punteroX).toBeLessThan(0);
    pointer('pointerup', 250, 250);
    const soltado = input.poll();
    expect(soltado.flatReleased).toBe(true);
    expect(soltado.flatHeld).toBe(false);
  });

  it('deslizar hacia arriba sobre la bola elige globo y fuera de la bola sube a la red', () => {
    const { input, pointer } = crearEntornoPointer();
    input.setContextoCombate({ bola: { x: 0.5, y: 0.5, r: 0.03 }, esSaque: false });
    pointer('pointerdown', 320, 185);
    pointer('pointermove', 320, 80, 1);
    pointer('pointerup', 320, 80);
    const globo = input.poll();
    expect(globo.lobReleased).toBe(true);
    expect(globo.golpeRaton).toBe('lob');

    // Swipe rápido hacia arriba lejos de la bola: subida a la red (moveY negativo).
    pointer('pointerdown', 100, 300);
    pointer('pointermove', 100, 100, 1);
    pointer('pointerup', 100, 100);
    const subida = input.poll();
    expect(subida.moveY).toBeLessThan(-0.5);
    expect(subida.flatReleased).toBe(false);
  });

  it('el saque usa el mismo gesto y el arrastre horizontal apunta', () => {
    const { input, pointer } = crearEntornoPointer();
    input.setContextoCombate({ bola: { x: 0.5, y: 0.8, r: 0.03 }, esSaque: true });
    pointer('pointerdown', 420, 288);
    pointer('pointermove', 500, 310, 1);
    const cargando = input.poll();
    expect(cargando.flatHeld).toBe(true);
    expect(cargando.moveX).toBeGreaterThan(0.2);
    pointer('pointerup', 500, 310);
    expect(input.poll().flatReleased).toBe(true);
  });

  it('en modo fases expone el gesto bruto sin disparar golpes en tiempo real', () => {
    const { input, pointer } = crearEntornoPointer();
    input.setModoFases(true);
    pointer('pointerdown', 320, 300);
    pointer('pointermove', 400, 340, 1);
    const estado = input.poll();
    const gesto = input.getGestoFases();
    expect(gesto.presionado).toBe(true);
    expect(gesto.inicio).toBe(true);
    expect(gesto.inicioX).toBeCloseTo(0.5, 5);
    expect(gesto.x).toBeGreaterThan(0.5);
    expect(gesto.y).toBeGreaterThan(gesto.inicioY);
    expect(estado.flatHeld).toBe(false);
    expect(estado.ratonGolpe).toBe(false);

    pointer('pointerup', 400, 340);
    input.poll();
    const fin = input.getGestoFases();
    expect(fin.presionado).toBe(false);
    expect(fin.fin).toBe(true);
    expect(fin.inicio).toBe(false);
    expect(fin.x).toBeGreaterThan(0.5);

    // Al desactivar el modo fases se limpia el gesto y vuelve el comportamiento normal.
    input.setModoFases(false);
    expect(input.getGestoFases().presionado).toBe(false);
    expect(input.getGestoFases().fin).toBe(false);
  });

  it('ignora por completo el gamepad aunque el navegador exponga un mando pulsado', () => {
    const botones = Array.from({ length: 16 }, () => ({ pressed: true, value: 1 }));
    vi.stubGlobal('navigator', {
      getGamepads: () => [{ connected: true, id: 'Mando', index: 0, axes: [1, 1], buttons: botones }],
    });
    const { input } = crearEntornoPointer();
    const estado = input.poll();
    expect(estado.gamepadConnected).toBe(false);
    expect(estado.gamepadName).toBe('');
    expect(estado.flatHeld).toBe(false);
    expect(estado.moveX).toBe(0);
  });
});

function createSetup() {
  return crearEntornoPointer();
}
