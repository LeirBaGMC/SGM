import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup, configure } from "@testing-library/react";

afterEach(() => cleanup());

// Las pantallas se descargan aparte (lazy); con la suite completa en paralelo y la máquina cargada 1 s se queda corto.
configure({ asyncUtilTimeout: 10_000 });

// jsdom no implementa <dialog>.showModal/close.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
}
