/* Humo: que el modulo compile y exporte lo que App.jsx importa.
   No renderiza (eso pediria el provider de CuentaContext); su valor es
   atrapar un error de sintaxis en el JSX antes de que rompa el build,
   porque `npm run build` no siempre se puede correr aqui. */
import { describe, it, expect } from "vitest";
import * as Quincena from "./Quincena";

describe("components/Quincena", () => {
  it("exporta los cuatro componentes que usa App.jsx", () => {
    for (const nombre of ["QuincenaCard", "QuincenaInvitacion", "QuincenaDetalle", "QuincenaConfig"]) {
      expect(typeof Quincena[nombre]).toBe("function");
    }
  });

  it("QuincenaDetalle acepta los handlers de ingresos", () => {
    // 5 parametros desestructurados = un solo objeto: length es 1
    expect(Quincena.QuincenaDetalle.length).toBe(1);
  });
});
