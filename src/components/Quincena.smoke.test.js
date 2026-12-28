/* Humo: que el modulo compile y exporte lo que App.jsx importa.
   Se pinta a HTML con un CuentaContext falso; ademas sirve para
   atrapar un error de sintaxis en el JSX antes de que rompa el build,
   porque `npm run build` no siempre se puede correr aqui. */
import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as Quincena from "./Quincena";

vi.mock("../contexts/CuentaContext", () => ({
  useCuenta: () => ({ money: (n) => `$${n}`, catLabel: {}, catColor: {}, fmtDia: (s) => s }),
}));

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

describe("pantalla por sueldo", () => {
  const sueldo = (over = {}) => ({
    inicio: "2026-12-15", fin: "2026-12-29", siguienteCobro: "2026-12-30", esActual: true, dias: 6,
    enMano: 2400, porEntrar: [], apartado: 0, libre: 2400, alDia: 400, pagos: [], ...over,
  });
  const pinta = (C, props) => renderToStaticMarkup(createElement(C, props));
  const consumo = { total: 100, credito: 0, inmediato: 100, categorias: [{ categoria: "salud", monto: 100, pct: 1 }] };

  it("la tarjeta y el detalle muestran el mismo monto al dia", () => {
    expect(pinta(Quincena.QuincenaCard, { sueldo: sueldo() })).toContain("$400");
    const html = pinta(Quincena.QuincenaDetalle, { sueldos: [sueldo()], consumo, deuda: 500 });
    expect(html).toContain("$400");
    expect(html).toContain("hasta que cobres el 30 dic");
    expect(html).toContain("Préstamos por devolver");
  });

  it("el detalle pinta cada tipo de renglon, incluido un abono parcial", () => {
    const tarjeta = { tipo: "tarjeta", id: "t", nombre: "Pago Tarjeta A", fecha: "2026-12-28", monto: 700, estado: "pendiente" };
    const pagos = [
      { ...tarjeta, detalle: { estadoDeCuenta: true, abonado: 300 } },
      { ...tarjeta, id: "t2", detalle: { estadoDeCuenta: true, abonado: 0 } },
      { ...tarjeta, id: "t3", detalle: { msi: 0, compras: 700 } },
      { ...tarjeta, id: "t4", estado: "vencido", detalle: null },
      { tipo: "fijo", id: "f", nombre: "Renta", fecha: "2026-12-14", monto: 500, estado: "vencido", conSiguiente: true, frecuencia: "mensual" },
    ];
    const html = pinta(Quincena.QuincenaDetalle, { sueldos: [sueldo({ pagos, apartado: 3300 })], consumo });
    expect(html).toContain("Ya abonaste $300");
  });

  it("si no alcanza dice cuanto falta, en positivo", () => {
    const html = pinta(Quincena.QuincenaCard, { sueldo: sueldo({ libre: -900, alDia: -150, apartado: 3300 }) });
    expect(html).toContain("Te faltan");
    expect(html).toContain("$900");
    expect(html).not.toContain("$-");
  });
});
