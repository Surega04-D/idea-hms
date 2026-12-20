export function diamondMarkup() {
  return `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <g class="diamond-orbit"><circle cx="32" cy="32" r="30" stroke="#AFDBF5" stroke-width=".7" stroke-dasharray="3 7"/><circle cx="32" cy="2" r="1.8" fill="#6faed5"/></g>
    <g class="diamond-facets">
      <path class="facet facet-nw" fill="#c5e7fb" d="M32 5v27H5a6 6 0 0 1 2-4L28 7a6 6 0 0 1 4-2Z"/>
      <path class="facet facet-ne" fill="#AFDBF5" d="M32 5a6 6 0 0 1 4 2l21 21a6 6 0 0 1 2 4H32Z"/>
      <path class="facet facet-se" fill="#8fc9ec" d="M32 32h27a6 6 0 0 1-2 4L36 57a6 6 0 0 1-4 2Z"/>
      <path class="facet facet-sw" fill="#a8d7f3" d="M5 32h27v27a6 6 0 0 1-4-2L7 36a6 6 0 0 1-2-4Z"/>
    </g>
    <g class="diamond-plus" stroke="white" stroke-width="5" stroke-linecap="round">
      <path class="plus-arm arm-top" d="M32 23v9"/><path class="plus-arm arm-right" d="M41 32h-9"/>
      <path class="plus-arm arm-bottom" d="M32 41v-9"/><path class="plus-arm arm-left" d="M23 32h9"/>
    </g>
    <path class="diamond-sheen" d="m18 19 7-7" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}
class IdeaDiamond extends HTMLElement {
  connectedCallback() {
    this.innerHTML = diamondMarkup();
  }
}
customElements.define("idea-diamond", IdeaDiamond);
const updateVisibility = () =>
  document.documentElement.classList.toggle("page-hidden", document.hidden);
document.addEventListener("visibilitychange", updateVisibility);
updateVisibility();
