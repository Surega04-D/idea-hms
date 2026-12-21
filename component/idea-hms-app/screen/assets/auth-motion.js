/*
 * CARE PixelCanvas interaction reference, adapted for idea HMS.
 * Copyright (c) 2024 Open Healthcare Network. MIT License.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
 * of the Software, and to permit persons to whom the Software is furnished to do
 * so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 * See docs/infra/care-login-reference.md for the pinned source.
 */
const CROSS = [
  [0, 0.4, 0, 0.4, 0],
  [0.4, 0, 0.8, 0, 0.4],
  [0, 0.8, 0.8, 0.8, 0],
  [0, 0, 0.8, 0, 0],
];
class IdeaAuthField extends HTMLElement {
  connectedCallback() {
    this.setAttribute("aria-hidden", "true");
    this.innerHTML = '<canvas class="auth-canvas"></canvas>';
    const canvas = this.querySelector("canvas");
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) {
      this.dataset.motion = "static";
      return;
    }
    const surface = this.parentElement;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(pointer: coarse)");
    const small = matchMedia("(max-width: 767px)");
    const controller = new AbortController();
    const signal = controller.signal;
    const connection = navigator.connection;
    let bounds,
      width = 0,
      height = 0,
      frame = 0,
      holdTimer = 0;
    let cells = [],
      pointer = null,
      focused = true;
    const disabled = () =>
      motion.matches ||
      coarse.matches ||
      small.matches ||
      navigator.maxTouchPoints > 0 ||
      (navigator.hardwareConcurrency || 4) <= 2 ||
      (navigator.deviceMemory || 4) <= 2 ||
      connection?.saveData;
    const active = () =>
      this.isConnected && !document.hidden && focused && !disabled();
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(holdTimer);
    };
    const schedule = () => {
      if (!frame && active()) frame = requestAnimationFrame(draw);
    };
    const reset = () => {
      stop();
      pointer = null;
      for (const cell of cells) cell.intensity = 0;
      context.clearRect(0, 0, width, height);
      this.dataset.motion = disabled() ? "static" : "idle";
    };
    function draw(now) {
      frame = 0;
      if (!active()) return;
      context.clearRect(0, 0, width, height);
      const held = pointer && now - pointer.changed >= 300;
      const t = held ? Math.min((now - pointer.changed - 300) / 700, 1) : 0;
      const progress = t * t * (3 - 2 * t);
      // Keep a successor frame through the hold boundary, even if the halo settles early.
      let unsettled = Boolean(pointer && t < 1);
      const column = pointer ? Math.floor(pointer.x / 12) : 0;
      const row = pointer ? Math.floor(pointer.y / 12) : 0;
      for (const cell of cells) {
        const distance = pointer
          ? Math.hypot(cell.x + 5.5 - pointer.x, cell.y + 5.5 - pointer.y)
          : Infinity;
        if (distance > 132 && cell.intensity <= 0.01) continue;
        const proximity = Math.pow(Math.max(0, 1 - distance / 120), 1.5);
        const cross = held
          ? CROSS[cell.row - row + 2]?.[cell.column - column + 2] || 0
          : 0;
        const halo = proximity * 0.25;
        const target = halo + ((cross || proximity * 0.12) - halo) * progress;
        const difference = target - cell.intensity;
        cell.intensity += difference * (difference > 0 ? 0.3 : 0.045);
        if (Math.abs(difference) > 0.005) unsettled = true;
        if (cell.intensity <= 0.01) continue;
        const phase = cell.phase * (1 - progress) + 0.5 * progress;
        context.fillStyle =
          phase < 0.3 ? "#245b7d" : phase > 0.75 ? "#b8def4" : "#62b0df";
        context.globalAlpha = Math.min(cell.intensity, 0.8);
        if (context.roundRect) {
          context.beginPath();
          context.roundRect(cell.x, cell.y, 11, 11, 1.32);
          context.fill();
        } else context.fillRect(cell.x, cell.y, 11, 11);
      }
      context.globalAlpha = 1;
      thisField.dataset.frames = String(
        Number(thisField.dataset.frames || 0) + 1,
      );
      thisField.dataset.motion = held
        ? t < 1
          ? "morph"
          : "cross"
        : pointer
          ? "halo"
          : "idle";
      if (unsettled) schedule();
    }
    const thisField = this;
    const resize = () => {
      bounds = surface.getBoundingClientRect();
      if (width === bounds.width && height === bounds.height) return;
      width = bounds.width;
      height = bounds.height;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(width * dpr);
      canvas.height = Math.ceil(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      cells = [];
      for (let row = 0; row * 12 < height; row++)
        for (let column = 0; column * 12 < width; column++)
          cells.push({
            x: column * 12,
            y: row * 12,
            row,
            column,
            phase: Math.random(),
            intensity: 0,
          });
      reset();
    };
    surface.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType !== "mouse" || !active()) return;
        // Re-read only for pointer events, never within the drawing loop.
        bounds = surface.getBoundingClientRect();
        pointer = {
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
          changed: performance.now(),
        };
        clearTimeout(holdTimer);
        holdTimer = setTimeout(schedule, 310);
        schedule();
      },
      { passive: true, signal },
    );
    surface.addEventListener(
      "pointerleave",
      () => {
        clearTimeout(holdTimer);
        pointer = null;
        schedule();
      },
      { signal },
    );
    document.addEventListener("visibilitychange", reset, { signal });
    window.addEventListener(
      "blur",
      () => {
        focused = false;
        reset();
      },
      { signal },
    );
    window.addEventListener(
      "focus",
      () => {
        focused = true;
        reset();
      },
      { signal },
    );
    for (const preference of [motion, coarse, small])
      preference.addEventListener("change", reset, { signal });
    connection?.addEventListener("change", reset, { signal });
    this.observer = new ResizeObserver(resize);
    this.observer.observe(surface);
    this.cleanup = () => {
      stop();
      controller.abort();
      this.observer.disconnect();
    };
    resize();
  }
  disconnectedCallback() {
    this.cleanup?.();
  }
}
customElements.define("idea-auth-field", IdeaAuthField);
