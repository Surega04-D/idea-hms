import { diamondMarkup } from "./branding.js?v=0.2.0-r1";

// Facets separate and reunite while the medical-cross arms assemble.
class IdeaLoader extends HTMLElement {
  connectedCallback() {
    this.classList.add("mark-loading");
    this.innerHTML = diamondMarkup();
  }
}
customElements.define("idea-loader", IdeaLoader);
