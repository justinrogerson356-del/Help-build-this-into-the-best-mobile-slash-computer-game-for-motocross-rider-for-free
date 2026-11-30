import type { ControllerSettings } from './catalog';
import type { BikeInputFrame } from './BikeController';

export interface GamepadStatus {
  connected: boolean;
  id: string;
  controllerType: 'DualShock / DualSense' | 'Xbox Controller' | 'Standard Gamepad' | 'Keyboard / Touch';
}

export class BikeGamepadInput {
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private prevPadButtons: boolean[] = [];

  // Optional touch overrides for mobile play
  public touchControls = {
    throttle: 0,
    brake: 0,
    steer: 0,
    clutch: 0,
  };

  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onBlurBound = () => this.clearAll();

  public attach(): void {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onBlurBound);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onBlurBound);
  }

  public clearAll(): void {
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.touchControls.throttle = 0;
    this.touchControls.brake = 0;
    this.touchControls.steer = 0;
    this.touchControls.clutch = 0;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (!this.heldKeys.has(code)) {
      this.justPressedKeys.add(code);
    }
    this.heldKeys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  private applyDeadzone(val: number, deadzone: number, sensitivity: number): number {
    if (Math.abs(val) < deadzone) return 0;
    const sign = Math.sign(val);
    const norm = (Math.abs(val) - deadzone) / Math.max(0.01, 1 - deadzone);
    return Math.max(-1, Math.min(1, sign * Math.pow(norm, 1 / Math.max(0.4, sensitivity)) * sensitivity));
  }

  public getGamepadStatus(): GamepadStatus {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (pad && pad.connected) {
        const idLower = pad.id.toLowerCase();
        const type = idLower.includes('sony') || idLower.includes('dualshock') || idLower.includes('dualsense') || idLower.includes('054c')
          ? 'DualShock / DualSense'
          : idLower.includes('xbox') || idLower.includes('xinput') || idLower.includes('045e')
            ? 'Xbox Controller'
            : 'Standard Gamepad';
        return { connected: true, id: pad.id, controllerType: type };
      }
    }
    return { connected: false, id: '', controllerType: 'Keyboard / Touch' };
  }

  public rumble(intensity: number, durationMs: number, enabled: boolean): void {
    if (!enabled) return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      const actuator = (pad as Gamepad & { vibrationActuator?: { playEffect?: (type: string, opts: Record<string, number>) => void } })?.vibrationActuator;
      if (pad && pad.connected && actuator && typeof actuator.playEffect === 'function') {
        try {
          actuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude: Math.min(1, intensity * 0.7),
            strongMagnitude: Math.min(1, intensity),
          });
        } catch {
          // Ignore unsupported haptic driver
        }
      }
    }
  }

  public poll(settings: ControllerSettings): BikeInputFrame & { cameraJustPressed: boolean; pauseJustPressed: boolean } {
    let throttle = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0;
    let frontBrake = this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0;
    let rearBrake = this.heldKeys.has('Space') ? 1 : 0;
    let clutch = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') ? 1 : 0;

    let steer = 0;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) steer -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) steer += 1;

    let riderLeanX = 0;
    if (this.heldKeys.has('KeyJ')) riderLeanX -= 1;
    if (this.heldKeys.has('KeyL')) riderLeanX += 1;

    let riderLeanY = 0;
    if (this.heldKeys.has('KeyI')) riderLeanY += 1; // Lean forward
    if (this.heldKeys.has('KeyK')) riderLeanY -= 1; // Lean back (wheelie / whoops)

    let shiftUpJustPressed = this.justPressedKeys.has('KeyE');
    let shiftDownJustPressed = this.justPressedKeys.has('KeyQ');
    let resetJustPressed = this.justPressedKeys.has('KeyR');
    let cameraJustPressed = this.justPressedKeys.has('KeyC');
    const pauseJustPressed = this.justPressedKeys.has('Escape') || this.justPressedKeys.has('KeyP');

    // Merge touch controls
    throttle = Math.max(throttle, this.touchControls.throttle);
    frontBrake = Math.max(frontBrake, this.touchControls.brake);
    clutch = Math.max(clutch, this.touchControls.clutch);
    if (Math.abs(this.touchControls.steer) > 0.05) steer = this.touchControls.steer;

    // Merge Standard Gamepad (DualShock 4 / Xbox):
    // Button 7 = R2/RT (Throttle), Button 6 = L2/LT (Front Brake), Button 1 = Circle/B (Rear Brake),
    // Button 0 = Cross/A (Clutch), Button 2 = Square/X (Shift Down), Button 3 = Triangle/Y (Shift Up),
    // Button 4 = L1/LB (Reset), Button 5 = R1/RB (Camera)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const r2 = pad.buttons[7]?.value ?? 0;
      const l2 = pad.buttons[6]?.value ?? 0;
      if (r2 > settings.deadzone) throttle = Math.max(throttle, r2);
      if (l2 > settings.deadzone) frontBrake = Math.max(frontBrake, l2);
      if (pad.buttons[1]?.pressed) rearBrake = 1;
      if (pad.buttons[0]?.pressed) clutch = 1;

      const ax0 = this.applyDeadzone(pad.axes[0] ?? 0, settings.deadzone, settings.sensitivity);
      const ax1 = this.applyDeadzone(pad.axes[1] ?? 0, settings.deadzone, settings.sensitivity);
      const ax2 = this.applyDeadzone(pad.axes[2] ?? 0, settings.deadzone, settings.sensitivity);
      const ax3 = this.applyDeadzone(pad.axes[3] ?? 0, settings.deadzone, settings.sensitivity);

      if (Math.abs(ax0) > 0.01) steer = ax0;
      if (Math.abs(ax2) > 0.01) riderLeanX = ax2;
      if (Math.abs(ax1) > 0.01 || Math.abs(ax3) > 0.01) riderLeanY = Math.abs(ax3) > Math.abs(ax1) ? -ax3 : -ax1;

      const edge = (idx: number) => Boolean(pad.buttons[idx]?.pressed && !this.prevPadButtons[idx]);
      if (edge(3)) shiftUpJustPressed = true;
      if (edge(2)) shiftDownJustPressed = true;
      if (edge(4)) resetJustPressed = true;
      if (edge(5)) cameraJustPressed = true;

      this.prevPadButtons = pad.buttons.map((b) => Boolean(b?.pressed));
      break;
    }

    this.justPressedKeys.clear();

    return {
      throttle,
      frontBrake,
      rearBrake,
      clutch,
      steer: Math.max(-1, Math.min(1, steer * settings.sensitivity)),
      riderLeanX,
      riderLeanY,
      shiftUpJustPressed,
      shiftDownJustPressed,
      resetJustPressed,
      cameraJustPressed,
      pauseJustPressed,
    };
  }
}
