// Adapted from CARE's SVG loader motion: 50 ms ripple rings, 300 ms cells,
// 650 ms holds and a 580 ms double pulse. Both identities are idea's diamond.
// CARE copyright/MIT notice is retained in LICENSES/CARE-Frontend-MIT.txt.
class IdeaLoader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="loader-beat"><g class="loader-grid"></g><g class="loader-facet" opacity="0"><path fill="#AFDBF5" d="M42 7a11 11 0 0 1 16 0l35 35a11 11 0 0 1 0 16L58 93a11 11 0 0 1-16 0L7 58a11 11 0 0 1 0-16Z"/><path fill="#c7e7fa" d="M50 4v46H4a11 11 0 0 1 3-8L42 7a11 11 0 0 1 8-3Z"/><path fill="#8fc9ec" d="M50 50h46a11 11 0 0 1-3 8L58 93a11 11 0 0 1-8 3Z"/></g></g></svg>`;
    this.timers = [];
    const grid = this.querySelector(".loader-grid");
    const facet = this.querySelector(".loader-facet");
    const beat = this.querySelector(".loader-beat");
    const cells = [];
    for (let row = 0; row < 8; row++)
      for (let col = 0; col < 8; col++) {
        if (Math.abs(row - 3.5) + Math.abs(col - 3.5) > 4) continue;
        const rect = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "rect",
        );
        rect.setAttribute("x", String(col * 10 + 10));
        rect.setAttribute("y", String(row * 10 + 10));
        rect.setAttribute("width", "10.1");
        rect.setAttribute("height", "10.1");
        rect.setAttribute("rx", "1.5");
        rect.setAttribute("opacity", "0");
        rect.setAttribute(
          "fill",
          col < 4 && row < 4
            ? "#c7e7fa"
            : col >= 4 && row >= 4
              ? "#8fc9ec"
              : "#AFDBF5",
        );
        grid.append(rect);
        cells.push({
          el: rect,
          ring: Math.floor(Math.hypot(row - 3.5, col - 3.5)),
        });
      }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      facet.setAttribute("opacity", "1");
      return;
    }
    const schedule = (fn, delay) =>
      this.timers.push(
        setTimeout(() => {
          if (this.isConnected) fn();
        }, delay),
      );
    const pulse = () =>
      beat.animate(
        [
          { transform: "scale(1)", offset: 0 },
          { transform: "scale(1.08)", offset: 0.2 },
          { transform: "scale(1)", offset: 0.46 },
          { transform: "scale(1.03)", offset: 0.68 },
          { transform: "scale(1)", offset: 1 },
        ],
        { duration: 580, easing: "ease-in-out" },
      );
    const cycle = () => {
      facet.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 220,
        fill: "forwards",
      });
      cells.forEach(({ el, ring }) =>
        schedule(
          () =>
            el.animate(
              [
                { opacity: 0, transform: "scale(.68)" },
                { opacity: 1, transform: "scale(1)" },
              ],
              { duration: 300, easing: "ease-out", fill: "forwards" },
            ),
          ring * 50,
        ),
      );
      schedule(pulse, 90);
      schedule(() => {
        cells.forEach(({ el, ring }) =>
          schedule(
            () =>
              el.animate(
                [
                  { opacity: 1, transform: "scale(1)" },
                  { opacity: 0, transform: "scale(.68)" },
                ],
                { duration: 300, fill: "forwards" },
              ),
            (4 - ring) * 50,
          ),
        );
        schedule(() => {
          facet.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 300,
            fill: "forwards",
          });
          pulse();
        }, 180);
      }, 1150);
      schedule(cycle, 2500);
    };
    cycle();
  }
  disconnectedCallback() {
    (this.timers || []).forEach(clearTimeout);
    this.querySelectorAll("*").forEach((el) =>
      el.getAnimations().forEach((a) => a.cancel()),
    );
  }
}
customElements.define("idea-loader", IdeaLoader);
