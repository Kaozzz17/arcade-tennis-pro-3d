import type { GameInputState } from '../types/game';

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly pressedKeys = new Set<string>();
  private readonly releasedKeys = new Set<string>();
  private mouseLeftHeld = false;
  private mouseRightHeld = false;
  private mouseLeftReleased = false;
  private mouseRightReleased = false;
  private prevGamepadButtons: boolean[] = [];
  private gamepadEnabled = true;
  private attachedElement: HTMLElement | null = null;
  private enabled = true;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
      return;
    }
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) {
      this.pressedKeys.add(code);
    }
    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.keys.has(code)) {
      this.releasedKeys.add(code);
    }
    this.keys.delete(code);
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button === 0) {
      this.mouseLeftHeld = true;
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
    }
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0 && this.mouseLeftHeld) {
      this.mouseLeftHeld = false;
      this.mouseLeftReleased = true;
    } else if (e.button === 2 && this.mouseRightHeld) {
      this.mouseRightHeld = false;
      this.mouseRightReleased = true;
    }
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
  };

  attach(surfaceEl: HTMLElement): void {
    this.detach();
    this.attachedElement = surfaceEl;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    surfaceEl.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    surfaceEl.addEventListener('contextmenu', this.onContextMenu);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mouseup', this.onMouseUp);
    if (this.attachedElement) {
      this.attachedElement.removeEventListener('mousedown', this.onMouseDown);
      this.attachedElement.removeEventListener('contextmenu', this.onContextMenu);
      this.attachedElement = null;
    }
  }

  setGamepadEnabled(enabled: boolean): void {
    this.gamepadEnabled = enabled;
  }

  setMatchControlsEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  poll(): GameInputState {
    let moveX = 0;
    let moveY = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    let sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    let flatHeld = this.keys.has('KeyJ') || this.mouseLeftHeld;
    let topspinHeld = this.keys.has('KeyK') || this.mouseRightHeld;
    let lobHeld = this.keys.has('KeyL');
    let flatReleased = this.releasedKeys.has('KeyJ') || this.mouseLeftReleased;
    let topspinReleased = this.releasedKeys.has('KeyK') || this.mouseRightReleased;
    let lobReleased = this.releasedKeys.has('KeyL');
    let specialPressed = this.pressedKeys.has('Space');
    let divePressed = this.pressedKeys.has('KeyE');
    let orderPressed = this.pressedKeys.has('KeyQ');
    let cameraPressed = this.pressedKeys.has('KeyV');
    let challengePressed = this.pressedKeys.has('KeyC');
    const mutePressed = this.pressedKeys.has('KeyM');
    const pausePressed = this.pressedKeys.has('Escape');
    let anyConfirmPressed =
      this.pressedKeys.has('Enter') ||
      this.pressedKeys.has('Space') ||
      this.pressedKeys.has('KeyJ') ||
      this.mouseLeftReleased;

    let gamepadConnected = false;
    let gamepadName = '';

    if (this.gamepadEnabled && typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
      if (pad) {
        gamepadConnected = true;
        gamepadName = pad.id || 'Gamepad';

        const deadzone = 0.2;
        const ax = pad.axes[0] ?? 0;
        const ay = pad.axes[1] ?? 0;
        if (Math.abs(ax) > deadzone) moveX += ax;
        if (Math.abs(ay) > deadzone) moveY += ay;

        const btn = (idx: number): boolean => Boolean(pad.buttons[idx]?.pressed);
        const justPressed = (idx: number): boolean => btn(idx) && !this.prevGamepadButtons[idx];
        const justReleased = (idx: number): boolean => !btn(idx) && Boolean(this.prevGamepadButtons[idx]);

        if (btn(14)) moveX -= 1;
        if (btn(15)) moveX += 1;
        if (btn(12)) moveY -= 1;
        if (btn(13)) moveY += 1;

        if (btn(6) || btn(7)) sprint = true;
        if (btn(0) || btn(2)) flatHeld = true;
        if (btn(1)) topspinHeld = true;
        if (btn(3)) lobHeld = true;

        if (justReleased(0) || justReleased(2)) flatReleased = true;
        if (justReleased(1)) topspinReleased = true;
        if (justReleased(3)) lobReleased = true;

        if (justPressed(4)) specialPressed = true;
        if (justPressed(5)) divePressed = true;
        if (justPressed(8) || justPressed(11)) orderPressed = true;
        if (justPressed(10)) cameraPressed = true;
        if (justPressed(15)) challengePressed = true;
        if (justPressed(0) || justPressed(9)) anyConfirmPressed = true;

        this.prevGamepadButtons = pad.buttons.map((b) => b.pressed);
      }
    }

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const downHeld = moveY > 0.45;

    this.pressedKeys.clear();
    this.releasedKeys.clear();
    this.mouseLeftReleased = false;
    this.mouseRightReleased = false;

    return {
      moveX,
      moveY,
      sprint,
      downHeld,
      flatHeld,
      topspinHeld,
      lobHeld,
      specialPressed,
      divePressed,
      orderPressed,
      cameraPressed,
      challengePressed,
      mutePressed,
      pausePressed,
      flatReleased,
      topspinReleased,
      lobReleased,
      anyConfirmPressed,
      gamepadConnected,
      gamepadName,
    };
  }
}
