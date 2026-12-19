import { describe, it, expect } from "vitest";
import { construirCSV } from "./exportar";

const sobres = [
  { id: "s1", nombre: "Despensa" },
  { id: "s2", nombre: "Transporte" },
];
const tarjetas = [
  { id: "t1", nombre: "BBVA Vive" },
  { id: "t2", nombre: "Mercado Pago" },
];

describe("construirCSV", () => {
  it("incluye la columna Tarjeta en el encabezado", () => {
    const csv = construirCSV([], sobres, tarjetas);
    expect(csv).toBe("Fecha,Monto,Sobre,Categoria,Medio de pago,Tarjeta,Nota");
  });

  it("pone el nombre de la tarjeta en los gastos a credito", () => {
    const csv = construirCSV(
      [{ fecha: "2026-12-07", monto: 570, sobre_id: "s1", categoria: "casa", medio_pago: "credito", tarjeta_id: "t1", nota: "Totalplay" }],
      sobres, tarjetas
    );
    expect(csv.split("\n")[1]).toBe('2026-12-07,570,"Despensa","casa","credito","BBVA Vive","Totalplay"');
  });

  it("deja la tarjeta vacia cuando el gasto no es a credito", () => {
    const csv = construirCSV(
      [{ fecha: "2026-12-05", monto: 24, sobre_id: "s2", categoria: "transporte", medio_pago: "efectivo", nota: "Combi" }],
      sobres, tarjetas
    );
    expect(csv.split("\n")[1]).toBe('2026-12-05,24,"Transporte","transporte","efectivo","","Combi"');
  });

  it("marca 'Fuera de sobres' cuando no hay sobre", () => {
    const csv = construirCSV(
      [{ fecha: "2026-11-30", monto: 7600, sobre_id: null, categoria: "renta", medio_pago: "transferencia", nota: "Renta" }],
      sobres, tarjetas
    );
    expect(csv.split("\n")[1]).toBe('2026-11-30,7600,"Fuera de sobres","renta","transferencia","","Renta"');
  });

  it("escapa las comillas dobles de la nota", () => {
    const csv = construirCSV(
      [{ fecha: "2026-11-10", monto: 50, sobre_id: "s1", categoria: "casa", medio_pago: "efectivo", nota: 'Pan "integral"' }],
      sobres, tarjetas
    );
    expect(csv.split("\n")[1]).toContain('"Pan ""integral"""');
  });

  it("tolera una tarjeta borrada o desconocida sin romper la fila", () => {
    const csv = construirCSV(
      [{ fecha: "2026-10-01", monto: 100, sobre_id: "s1", categoria: "casa", medio_pago: "credito", tarjeta_id: "borrada", nota: "" }],
      sobres, tarjetas
    );
    expect(csv.split("\n")[1]).toBe('2026-10-01,100,"Despensa","casa","credito","",""');
  });

  it("funciona si no se le pasan tarjetas (llamada vieja)", () => {
    const csv = construirCSV(
      [{ fecha: "2026-10-01", monto: 100, sobre_id: "s1", categoria: "casa", medio_pago: "credito", tarjeta_id: "t1", nota: "" }],
      sobres
    );
    expect(csv.split("\n")[1]).toBe('2026-10-01,100,"Despensa","casa","credito","",""');
  });
});
