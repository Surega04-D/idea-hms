// CARE's pointer-responsive sign-in field inspired this diamond lattice.
// This version uses diamond tiles, a resting medical cross and click ripples.
class IdeaAuthField extends HTMLElement {
  connectedCallback() {
    this.setAttribute("aria-hidden", "true");
    this.innerHTML = '<canvas class="auth-canvas"></canvas>';
    const canvas = this.querySelector("canvas");
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;
    const surface = this.parentElement;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(pointer: coarse)");
    const controller = new AbortController();
    this.controller = controller;
    let width = 0,
      height = 0,
      frame = 0,
      lastFrame = 0;
    let pointer = { x: -1000, y: -1000, changed: 0 };
    let ripples = [];
    let tiles = [];
    let active = !document.hidden;
    const spacing = 23;
    const paintDiamond = (x, y, size, opacity) => {
      context.globalAlpha = opacity;
      context.beginPath();
      context.moveTo(x, y - size);
      context.lineTo(x + size, y);
      context.lineTo(x, y + size);
      context.lineTo(x - size, y);
      context.closePath();
      context.fill();
    };
    const draw = (now, still = false) => {
      context.clearRect(0, 0, width, height);
      context.fillStyle = "#76b6df";
      const reduced = motion.matches || coarse.matches;
      const held = !reduced && now - pointer.changed > 550;
      const centerX = Math.round((pointer.x - 13) / spacing) * spacing + 13;
      const centerY = Math.round((pointer.y - 13) / spacing) * spacing + 13;
      ripples = ripples.filter((r) => now - r.at < 1500);
      for (const tile of tiles) {
        const distance = Math.hypot(tile.x - pointer.x, tile.y - pointer.y);
        const proximity = reduced ? 0 : Math.max(0, 1 - distance / 160);
        const dx = Math.round((tile.x - centerX) / spacing);
        const dy = Math.round((tile.y - centerY) / spacing);
        const ring = Math.abs(dx) + Math.abs(dy);
        const cross =
          (Math.abs(dx) <= 1 && dy === 0) || (Math.abs(dy) <= 1 && dx === 0);
        const shape = held && (ring === 4 || cross) ? (cross ? 0.64 : 0.24) : 0;
        const ambient = reduced
          ? 0.035
          : 0.02 +
            Math.max(0, Math.sin((tile.x + tile.y) / 160 - now / 1400)) * 0.035;
        const wave = reduced
          ? 0
          : ripples.reduce((value, ripple) => {
              const radius = (now - ripple.at) / 3;
              const offset = Math.abs(
                Math.hypot(tile.x - ripple.x, tile.y - ripple.y) - radius,
              );
              return (
                value +
                Math.max(0, 1 - offset / 36) *
                  0.23 *
                  (1 - (now - ripple.at) / 1500)
              );
            }, 0);
        const target = ambient + proximity * 0.17 + shape + wave;
        tile.intensity = reduced
          ? target
          : tile.intensity + (target - tile.intensity) * 0.16;
        paintDiamond(
          tile.x,
          tile.y,
          2.3 + tile.intensity * 4,
          Math.min(tile.intensity, 0.72),
        );
      }
      context.globalAlpha = 1;
      this.dataset.motion = reduced
        ? "static"
        : held && pointer.x > 0
          ? "cross"
          : "lattice";
      if (!still)
        this.dataset.frames = String(Number(this.dataset.frames || 0) + 1);
    };
    const resize = () => {
      const bounds = surface.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.ceil(width * dpr);
      canvas.height = Math.ceil(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      tiles = [];
      for (let x = 13; x < width; x += spacing)
        for (let y = 13; y < height; y += spacing)
          tiles.push({ x, y, intensity: 0 });
      draw(performance.now(), true);
    };
    const tick = (now) => {
      frame = 0;
      if (!this.isConnected || !active || motion.matches || coarse.matches)
        return;
      if (now - lastFrame > 32) {
        draw(now);
        lastFrame = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!frame && active && !motion.matches && !coarse.matches)
        frame = requestAnimationFrame(tick);
    };
    const visibility = () => {
      active = !document.hidden;
      if (!active) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else start();
    };
    const preferences = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      draw(performance.now(), true);
      start();
    };
    surface.addEventListener(
      "pointermove",
      (event) => {
        const bounds = surface.getBoundingClientRect();
        pointer = {
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
          changed: performance.now(),
        };
      },
      { passive: true, signal: controller.signal },
    );
    surface.addEventListener(
      "pointerdown",
      (event) => {
        const bounds = surface.getBoundingClientRect();
        ripples.push({
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
          at: performance.now(),
        });
      },
      { passive: true, signal: controller.signal },
    );
    surface.addEventListener(
      "pointerleave",
      () => {
        pointer = { x: -1000, y: -1000, changed: performance.now() };
      },
      { signal: controller.signal },
    );
    document.addEventListener("visibilitychange", visibility, {
      signal: controller.signal,
    });
    motion.addEventListener("change", preferences);
    coarse.addEventListener("change", preferences);
    this.observer = new ResizeObserver(resize);
    this.observer.observe(surface);
    this.cleanup = () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", preferences);
      coarse.removeEventListener("change", preferences);
    };
    resize();
    start();
  }
  disconnectedCallback() {
    this.controller?.abort();
    this.observer?.disconnect();
    this.cleanup?.();
  }
}
customElements.define("idea-auth-field", IdeaAuthField);
