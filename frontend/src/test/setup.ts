import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup, configure } from "@testing-library/react";

afterEach(() => cleanup());

// Las pantallas se descargan aparte (lazy); con la suite completa en paralelo y la máquina cargada 1 s se queda corto.
configure({ asyncUtilTimeout: 10_000 });

// jsdom no implementa <dialog>.showModal/close.
if (
  typeof HTMLDialogElement !== "undefined" &&
  !HTMLDialogElement.prototype.showModal
) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
}

// lottie-web dibuja con canvas al importarse y jsdom no lo implementa: en pruebas la animación no hace nada.
vi.mock("lottie-web/build/player/lottie_svg", () => ({
  default: {
    loadAnimation: () => ({ destroy() {}, goToAndStop() {}, totalFrames: 0 }),
  },
}));
