import { describe, it, expect } from "vitest";
import { periodoQuincena, fechaDia, cicloQueSePaga, compromisosQuincena, calcularQuincena, proyeccionQuincena, historialQuincenas, pronosticoQuincenas, sueldosQuincena, consumoPorCategoria, deudaPrestamos } from "./quincena";
import { createWeekHelpers, toStr, fromStr } from "./config";

/* "Hoy" fijo: miercoles 2026-11-18. Semana sabado-viernes → la actual
   empieza el sabado 2026-11-14. Con cobro los dias 15 y 30 la quincena
   en curso va del 15 al 29 de noviembre. */
const HOY = new Date(2026, 10, 18);
const { weekOf } = createWeekHelpers(6);

/* ============ periodoQuincena ============ */
describe("periodoQuincena", () => {
  it("a media quincena: del ultimo cobro al dia anterior al siguiente", () => {
    expect(periodoQuincena(HOY, 15, 30)).toEqual({
      inicio: "2026-11-15", fin: "2026-11-29", siguienteCobro: "2026-11-30",
      diasTotales: 15, diaActual: 4, diasRestantes: 12,
    });
  });

  it("el dia de cobro arranca una quincena nueva", () => {
    const p = periodoQuincena(new Date(2026, 10, 15), 15, 30);
    expect(p.inicio).toBe("2026-11-15");
    expect(p.diaActual).toBe(1);
    const q = periodoQuincena(new Date(2026, 10, 30), 15, 30);
    expect(q).toMatchObject({ inicio: "2026-11-30", fin: "2026-12-14", siguienteCobro: "2026-12-15" });
  });

  it("el dia antes del cobro es el ultimo de la quincena", () => {
    const p = periodoQuincena(new Date(2026, 10, 29), 15, 30);
    expect(p).toMatchObject({ inicio: "2026-11-15", fin: "2026-11-29", diasRestantes: 1 });
  });

  it("dia 30 en febrero usa el ultimo dia del mes", () => {
    const p = periodoQuincena(new Date(2027, 1, 20), 15, 30);
    expect(p).toMatchObject({ inicio: "2027-02-15", fin: "2027-02-27", siguienteCobro: "2027-02-28" });
    const q = periodoQuincena(new Date(2027, 2, 1), 15, 30);
    expect(q).toMatchObject({ inicio: "2027-02-28", fin: "2027-03-14" });
  });

  it("dia 31 significa fin de mes", () => {
    expect(periodoQuincena(new Date(2026, 10, 30), 15, 31).inicio).toBe("2026-11-30");
    expect(periodoQuincena(new Date(2026, 11, 30), 15, 31)).toMatchObject({ inicio: "2026-12-15", fin: "2026-12-30", siguienteCobro: "2026-12-31" });
  });

  it("cobro los dias 1 y 16", () => {
    expect(periodoQuincena(HOY, 1, 16)).toMatchObject({ inicio: "2026-11-16", fin: "2026-11-30", siguienteCobro: "2026-12-01" });
  });

  it("los dos dias iguales = sueldo mensual", () => {
    expect(periodoQuincena(HOY, 1, 1)).toMatchObject({ inicio: "2026-11-01", fin: "2026-11-30", diasTotales: 30 });
  });

  it("cruza el cambio de año", () => {
    expect(periodoQuincena(new Date(2027, 0, 3), 15, 30)).toMatchObject({ inicio: "2026-12-30", fin: "2027-01-14" });
  });
});

describe("fechaDia y cicloQueSePaga", () => {
  it("fechaDia recorta al ultimo dia y acepta meses desbordados", () => {
    expect(toStr(fechaDia(2027, 1, 30))).toBe("2027-02-28");
    expect(toStr(fechaDia(2026, 12, 5))).toBe("2027-01-05");
    expect(toStr(fechaDia(2027, -1, 31))).toBe("2026-12-31");
  });

  it("el pago liquida el ciclo que cerro en el ultimo corte", () => {
    expect(cicloQueSePaga(5, new Date(2026, 10, 25))).toEqual({ inicio: "2026-10-06", fin: "2026-11-05" });
    expect(cicloQueSePaga(15, new Date(2026, 11, 5))).toEqual({ inicio: "2026-10-16", fin: "2026-11-15" });
  });
});

/* ============ datos de ejemplo ============ */
const pago = (over = {}) => ({ id: "p", nombre: "Pago", monto_estimado: 100, dia_pago: 20, frecuencia: "mensual", medio_pago: "debito", categoria: "casa", destino_sobre_id: null, tarjeta_id: null, activo: true, ...over });
const gasto = (over = {}) => ({ id: Math.random().toString(36).slice(2), fecha: "2026-11-16", monto: 100, medio_pago: "efectivo", categoria: "casa", sobre_id: null, tarjeta_id: null, nota: "", ...over });

const TARJETA = { id: "t1", nombre: "BBVA", dia_corte: 5, dia_pago: 25, activo: true };
const MSI = [{ id: "m1", tarjeta_id: "t1", monto_total: 1200, num_meses: 12, mes_primer_pago: "2026-10-01", activo: true }];
const PAGOS = [
  pago({ id: "renta", nombre: "Renta", monto_estimado: 6000, dia_pago: 16, categoria: "renta" }),
  pago({ id: "internet", nombre: "Internet", monto_estimado: 500, dia_pago: 20, destino_sobre_id: "s2" }),
  pago({ id: "luz", nombre: "Luz", monto_estimado: 350, dia_pago: 5 }),
  pago({ id: "gym", nombre: "Gym", monto_estimado: 300, dia_pago: 1, dia_pago_2: 16, frecuencia: "quincenal", categoria: "salud" }),
  pago({ id: "mesada", nombre: "Mesada", monto_estimado: 100, dia_pago: 5, frecuencia: "semanal" }),
  pago({ id: "netflix", nombre: "Netflix", monto_estimado: 199, dia_pago: 22, medio_pago: "credito", tarjeta_id: "t1", categoria: "diversion" }),
  pago({ id: "viejo", nombre: "Cable", monto_estimado: 800, dia_pago: 18, activo: false }),
  pago({ id: "ptar", nombre: "Tarjeta BBVA", monto_estimado: 2500, dia_pago: 25, categoria: "tarjetas", tarjeta_id: "t1" }),
];
const SOBRES = [
  { id: "s1", nombre: "Despensa", aportacion_semanal: 700, es_ahorro: false },
  { id: "s2", nombre: "Servicios", aportacion_semanal: 700, es_ahorro: false },
  { id: "sa", nombre: "Ahorro", aportacion_semanal: 500, es_ahorro: true },
];
const GASTOS = [
  gasto({ fecha: "2026-11-16", monto: 320, medio_pago: "debito", categoria: "salud", nota: "Gym" }),
  gasto({ fecha: "2026-11-15", monto: 800, medio_pago: "efectivo", categoria: "casa", sobre_id: "s1", nota: "super" }),
  gasto({ fecha: "2026-11-17", monto: 200, medio_pago: "credito", tarjeta_id: "t1", categoria: "diversion", sobre_id: "s2", nota: "tacos" }),
  gasto({ fecha: "2026-11-17", monto: 150, medio_pago: "debito", categoria: "diversion", nota: "cine" }),
  // fuera de la quincena
  gasto({ fecha: "2026-11-10", monto: 999, medio_pago: "credito", tarjeta_id: "t1", nota: "ya en el ciclo siguiente" }),
  gasto({ fecha: "2026-10-20", monto: 400, medio_pago: "credito", tarjeta_id: "t1", nota: "compra del corte" }),
];
const BASE = { sueldo: 20000, dia1: 15, dia2: 30, gastos: GASTOS, pagos: PAGOS, tarjetas: [TARJETA], msi: MSI, sobres: SOBRES, weekOf, diaInicioSemana: 6, hoy: HOY };

/* ============ compromisosQuincena ============ */
describe("compromisosQuincena", () => {
  const lista = compromisosQuincena({ pagos: PAGOS, tarjetas: [TARJETA], msi: MSI, gastos: GASTOS, inicio: "2026-11-15", fin: "2026-11-29", hoy: HOY, weekOf, diaInicioSemana: 6 });
  const de = (nombre) => lista.filter((c) => c.nombre === nombre);

  it("solo incluye lo que cae dentro de la quincena y esta activo", () => {
    expect(de("Luz")).toHaveLength(0);    // dia 5: quincena anterior
    expect(de("Cable")).toHaveLength(0);  // inactivo
    expect(lista.map((c) => c.fecha)).toEqual([...lista.map((c) => c.fecha)].sort());
  });

  it("mensual: vencido si ya paso la fecha sin gasto, pendiente si aun no llega", () => {
    expect(de("Renta")[0]).toMatchObject({ fecha: "2026-11-16", monto: 6000, estado: "vencido", tipo: "fijo" });
    expect(de("Internet")[0]).toMatchObject({ fecha: "2026-11-20", estado: "pendiente", viaSobre: true });
  });

  it("quincenal: solo la mitad que toca, pagada con el monto real del gasto", () => {
    expect(de("Gym")).toHaveLength(1);
    expect(de("Gym")[0]).toMatchObject({ fecha: "2026-11-16", monto: 320, estado: "pagado" });
  });

  it("semanal: una vez por cada semana de la quincena", () => {
    expect(de("Mesada").map((c) => c.fecha)).toEqual(["2026-11-20", "2026-11-27"]);
  });

  it("un pago fijo con credito queda marcado: no sale de este sueldo", () => {
    expect(de("Netflix")[0]).toMatchObject({ aCredito: true, estado: "pendiente" });
  });

  it("tarjeta: estima MSI + compras a credito del corte que se paga", () => {
    // el pago recurrente 'Tarjeta BBVA' no se duplica: manda la tarjeta
    expect(de("Tarjeta BBVA")).toHaveLength(0);
    expect(de("Pago BBVA")[0]).toMatchObject({ tipo: "tarjeta", fecha: "2026-11-25", monto: 500, estado: "pendiente", detalle: { msi: 100, compras: 400 } });
  });

  it("tarjeta ya pagada usa el monto real", () => {
    const l = compromisosQuincena({ pagos: PAGOS, tarjetas: [TARJETA], msi: MSI, gastos: [...GASTOS, gasto({ fecha: "2026-11-25", monto: 640, medio_pago: "debito", categoria: "tarjetas", nota: "Pago BBVA" })], inicio: "2026-11-15", fin: "2026-11-29", hoy: new Date(2026, 10, 26), weekOf });
    expect(l.find((c) => c.nombre === "Pago BBVA")).toMatchObject({ monto: 640, estado: "pagado" });
  });

  it("tarjeta sin MSI ni compras cae al monto del pago recurrente", () => {
    const l = compromisosQuincena({ pagos: PAGOS, tarjetas: [TARJETA], msi: [], gastos: [], inicio: "2026-11-15", fin: "2026-11-29", hoy: HOY, weekOf });
    expect(l.find((c) => c.nombre === "Pago BBVA").monto).toBe(2500);
  });

  it("pago de categoria tarjetas sin tarjeta registrada se trata como pago fijo", () => {
    const l = compromisosQuincena({ pagos: [pago({ id: "x", nombre: "Tarjeta Liverpool", monto_estimado: 900, dia_pago: 28, categoria: "tarjetas" })], tarjetas: [], msi: [], gastos: [], inicio: "2026-11-15", fin: "2026-11-29", hoy: HOY, weekOf });
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ tipo: "fijo", monto: 900, fecha: "2026-11-28" });
  });
});

/* ============ calcularQuincena ============ */
describe("calcularQuincena", () => {
  const q = calcularQuincena(BASE);

  it("lo que ya salio: solo efectivo, debito y transferencia de la quincena", () => {
    expect(q.salidas).toEqual({ fijos: 320, tarjetas: 0, diario: 950, total: 1270 });
    expect(q.aCredito).toBe(200);
    expect(q.diarioPorCategoria).toEqual([{ categoria: "casa", monto: 800 }, { categoria: "diversion", monto: 150 }]);
  });

  it("lo comprometido: fijos y tarjetas pendientes, sin lo que va a credito", () => {
    expect(q.porPagar).toEqual({ fijos: 6700, tarjetas: 500, aCredito: 199, total: 7200 });
  });

  it("te va a quedar = sueldo - lo que salio - lo por pagar", () => {
    expect(q.disponibleHoy).toBe(18730);
    expect(q.teQueda).toBe(11530);
  });

  it("reserva de sobres: resto de la semana + plan diario, sin duplicar fijos que salen de un sobre", () => {
    // semana: 1400 - 1000 gastados = 400; despues 9 dias x 200 = 1800; menos Internet (500, via sobre)
    expect(q.reservaSobres).toBeCloseTo(1700, 6);
    expect(q.libre).toBeCloseTo(9830, 6);
  });

  it("las partes suman exactamente el sueldo cuando alcanza", () => {
    const suma = q.partes.reduce((a, p) => a + p.monto, 0);
    expect(suma).toBeCloseTo(20000, 6);
    expect(q.partes.map((p) => p.clave)).toEqual(["fijos_pagados", "diario", "fijos_por_pagar", "tarjetas_por_pagar", "sobres", "libre"]);
    expect(q.partes.find((p) => p.clave === "fijos_por_pagar").pct).toBeCloseTo(0.335, 6);
  });

  it("si el sueldo no alcanza: queda negativo y no hay parte libre", () => {
    const corto = calcularQuincena({ ...BASE, sueldo: 5000 });
    expect(corto.teQueda).toBe(5000 - 1270 - 7200);
    expect(corto.libre).toBeLessThan(0);
    expect(corto.partes.some((p) => p.clave === "libre")).toBe(false);
  });

  it("liga el pago por tarjeta_id aunque la nota diga otra cosa", () => {
    const r = calcularQuincena({ ...BASE, hoy: new Date(2026, 10, 26), gastos: [...GASTOS,
      gasto({ fecha: "2026-11-25", monto: 640, medio_pago: "debito", categoria: "tarjetas", tarjeta_id: "t1", nota: "Pago de la azul" })] });
    expect(r.porPagar.tarjetas).toBe(0);
    expect(r.salidas.tarjetas).toBe(640);
  });

  it("una disposicion de efectivo no se confunde con el pago de la tarjeta", () => {
    const r = calcularQuincena({ ...BASE, hoy: new Date(2026, 10, 26), gastos: [...GASTOS,
      gasto({ fecha: "2026-11-25", monto: 900, medio_pago: "credito", categoria: "tarjetas", tarjeta_id: "t1", nota: "Disposicion de efectivo" })] });
    expect(r.porPagar.tarjetas).toBeGreaterThan(0);   // la tarjeta sigue sin pagarse
  });

  it("el pago de la tarjeta registrado cuenta como salida y deja de estar por pagar", () => {
    const r = calcularQuincena({ ...BASE, hoy: new Date(2026, 10, 26), gastos: [...GASTOS, gasto({ fecha: "2026-11-25", monto: 640, medio_pago: "debito", categoria: "tarjetas", nota: "Pago BBVA" })] });
    expect(r.salidas.tarjetas).toBe(640);
    expect(r.porPagar.tarjetas).toBe(0);
  });

  it("sin datos no truena", () => {
    const vacio = calcularQuincena({ sueldo: 10000, weekOf, hoy: HOY });
    expect(vacio.teQueda).toBe(10000);
    expect(vacio.partes).toEqual([{ clave: "libre", etiqueta: "Libre", monto: 10000, grupo: "libre", pct: 1 }]);
  });
});

describe("sueldosQuincena", () => {
  // cobra 15 y 30, la renta vence el 29
  const DIC = new Date(2026, 11, 24);
  const RENTA = pago({ id: "r", nombre: "Renta", monto_estimado: 7000, dia_pago: 29, medio_pago: "transferencia", categoria: "renta", con_siguiente_sueldo: true });
  const CLASES = pago({ id: "a", nombre: "Clases", monto_estimado: 600, dia_pago: 7, dia_pago_2: 21, frecuencia: "quincenal", inicia_el: "2027-01-07" });
  const AMEX = { id: "ax", nombre: "Tarjeta A", dia_corte: 6, dia_pago: 28, activo: true, estado_monto: 10000, estado_vence: "2026-12-28" };
  const BBVA = { id: "bb", nombre: "Tarjeta B", dia_corte: 12, dia_pago: 4, activo: true, estado_monto: 8000, estado_vence: "2027-01-04" };
  const PRESTAMO = { id: "i", fecha: "2026-12-28", monto: 10000, concepto: "Un familiar", tipo: "prestamo" };
  const CASO = { sueldo: 20000, gastos: [gasto({ fecha: "2026-12-16", monto: 17700, medio_pago: "debito" })], ingresos: [PRESTAMO], pagos: [RENTA, CLASES], tarjetas: [AMEX, BBVA], weekOf, hoy: DIC };

  it("la renta del 29 sale del sueldo del 30, no del que se acaba", () => {
    const [ahora, sig] = sueldosQuincena(CASO);
    expect(ahora.pagos.map((p) => p.nombre)).toEqual(["Pago Tarjeta A"]);
    expect(sig.pagos.map((p) => p.nombre)).toEqual(["Renta", "Pago Tarjeta B", "Clases"]);
  });

  it("un abono no liquida la tarjeta: se sigue apartando lo que falta", () => {
    const abono = gasto({ fecha: "2026-12-27", monto: 2500, medio_pago: "debito", categoria: "tarjetas", nota: "Pago Tarjeta A" });
    const [ahora] = sueldosQuincena({ ...CASO, gastos: [...CASO.gastos, abono] });
    expect(ahora.apartado).toBeCloseTo(7500, 6);
    expect(ahora.libre).toBeCloseTo(2300, 6); // abonar no cambia lo libre
    const resto = gasto({ fecha: "2026-12-28", monto: 7500, medio_pago: "debito", categoria: "tarjetas", nota: "otro texto", tarjeta_id: "ax" });
    const [liquidada] = sueldosQuincena({ ...CASO, gastos: [...CASO.gastos, abono, resto], hoy: new Date(2026, 11, 28) });
    expect(liquidada.apartado).toBe(0);
    expect(liquidada.libre).toBeCloseTo(2300, 6);
  });

  it("al cobrar, lo vencido sin pagar se sigue debiendo y conserva lo que se guardo para eso", () => {
    const [ahora] = sueldosQuincena({ ...CASO, hoy: new Date(2026, 11, 31) });
    expect(ahora.pagos.map((p) => p.nombre)).toContain("Pago Tarjeta A");
    // sobraron 12300 del sueldo anterior: alcanzan para los 10000 vencidos
    expect(ahora.apartado).toBeCloseTo(10000 + 7000 + 8000 + 600, 6);
    expect(ahora.libre).toBeCloseTo(20000 - 7000 - 8000 - 600, 6);
  });

  it("la renta pagada el dia 1 no cuenta como la del mes nuevo", () => {
    const tarde = gasto({ fecha: "2027-01-01", monto: 7000, medio_pago: "transferencia", categoria: "renta", nota: "Renta" });
    const s = sueldosQuincena({ ...CASO, gastos: [...CASO.gastos, tarde], hoy: new Date(2027, 0, 2) });
    expect(s[0].pagos.map((p) => p.nombre)).not.toContain("Renta");
    expect(s[2].pagos.map((p) => p.nombre)).toContain("Renta");
  });

  it("pagar en diciembre la tarjeta que vence en enero la quita del siguiente sueldo", () => {
    const pagoB = gasto({ fecha: "2026-12-26", monto: 8000, medio_pago: "debito", categoria: "tarjetas", nota: "Pago Tarjeta B" });
    const [, sig] = sueldosQuincena({ ...CASO, gastos: [...CASO.gastos, pagoB] });
    expect(sig.pagos.map((p) => p.nombre)).toEqual(["Renta", "Clases"]);
  });

  it("el prestamo por llegar cubre la tarjeta y no cuenta como dinero en mano", () => {
    const [ahora] = sueldosQuincena(CASO);
    expect(ahora.enMano).toBeCloseTo(2300, 6);
    expect(ahora.libre).toBeCloseTo(2300, 6);
    expect(ahora.dias).toBe(6);
    expect(ahora.alDia).toBeCloseTo(2300 / 6, 6);
  });

  it("el siguiente sueldo descuenta renta, tarjeta y clases", () => {
    const sig = sueldosQuincena(CASO)[1];
    expect(sig.inicio).toBe("2026-12-30");
    expect(sig.libre).toBeCloseTo(4400, 6);
    expect(sig.dias).toBe(16);
  });

  it("al llegar el 30, la renta pagada ya no se aparta ni se descuenta dos veces", () => {
    const pagada = gasto({ fecha: "2026-12-30", monto: 7000, medio_pago: "transferencia", categoria: "renta", nota: "Renta" });
    const base = { ...CASO, ingresos: [], hoy: new Date(2026, 11, 31) };
    const antes = sueldosQuincena(base)[0];
    const despues = sueldosQuincena({ ...base, gastos: [...CASO.gastos, pagada] })[0];
    expect(antes.pagos.some((p) => p.nombre === "Renta")).toBe(true);
    expect(despues.pagos.some((p) => p.nombre === "Renta")).toBe(false);
    expect(despues.libre).toBeCloseTo(antes.libre, 6);
  });

  it("si se paga en enero tambien se reconoce", () => {
    const pagada = gasto({ fecha: "2027-01-02", monto: 7000, medio_pago: "transferencia", categoria: "renta", nota: "Renta" });
    const s = sueldosQuincena({ ...CASO, gastos: [...CASO.gastos, pagada], hoy: new Date(2027, 0, 3) })[0];
    expect(s.pagos.some((p) => p.nombre === "Renta")).toBe(false);
  });

  it("no espera un pago antes de su fecha de inicio", () => {
    expect(sueldosQuincena(CASO)[0].pagos.some((p) => p.nombre === "Clases")).toBe(false);
  });

  it("lo que se carga a tarjeta no se aparta del sueldo", () => {
    const tel = pago({ nombre: "Telefono", dia_pago: 25, medio_pago: "credito" });
    expect(sueldosQuincena({ ...CASO, pagos: [tel] })[0].pagos.some((p) => p.nombre === "Telefono")).toBe(false);
  });
});

describe("consumoPorCategoria y deudaPrestamos", () => {
  it("cuenta credito, ignora pagos de deuda y los porcentajes suman 1", () => {
    const c = consumoPorCategoria([
      gasto({ fecha: "2026-12-16", monto: 300, categoria: "salud" }),
      gasto({ fecha: "2026-12-17", monto: 100, categoria: "casa", medio_pago: "credito" }),
      gasto({ fecha: "2026-12-17", monto: 9000, categoria: "tarjetas", medio_pago: "debito" }),
      gasto({ fecha: "2026-12-10", monto: 50 }),
    ], "2026-12-15", "2026-12-29");
    expect(c).toMatchObject({ total: 400, credito: 100, inmediato: 300 });
    expect(c.categorias.reduce((a, x) => a + x.pct, 0)).toBeCloseTo(1, 6);
  });

  it("la deuda baja con los pagos posteriores al prestamo, no con los de antes", () => {
    const prestamo = [{ fecha: "2026-12-28", monto: 10000, tipo: "prestamo" }];
    const pagos = [
      gasto({ fecha: "2026-12-16", monto: 8000, medio_pago: "transferencia", nota: "Pago prestamo a un familiar" }),
      gasto({ fecha: "2027-01-16", monto: 2500, medio_pago: "transferencia", nota: "Pago préstamo a un familiar" }),
    ];
    expect(deudaPrestamos(prestamo, pagos)).toBe(7500);
    expect(deudaPrestamos([], pagos)).toBe(0);
  });
});

describe("proyeccionQuincena", () => {
  it("proyecta el gasto diario a los dias que faltan", () => {
    const q = calcularQuincena({ ...BASE });                 // HOY = 18 nov, quincena 15–29
    const p = proyeccionQuincena(q);
    expect(p.transcurridos).toBe(q.periodo.diaActual);
    expect(p.restantes).toBe(q.periodo.diasRestantes);
    expect(p.ritmo).toBeCloseTo(q.salidas.diario / q.periodo.diaActual, 6);
    expect(p.porGastar).toBeCloseTo(p.ritmo * p.restantes, 6);
    expect(p.estimadoFinal).toBeCloseTo(q.teQueda - p.porGastar, 6);
  });

  it("el ritmo ignora pagos fijos y de tarjeta, solo cuenta el dia a dia", () => {
    const conPagoGordo = calcularQuincena({ ...BASE, gastos: [...GASTOS, gasto({ fecha: "2026-11-17", monto: 15000, medio_pago: "debito", categoria: "tarjetas", nota: "Pago BBVA" })] });
    const p = proyeccionQuincena(conPagoGordo);
    const sinPago = proyeccionQuincena(calcularQuincena({ ...BASE }));
    expect(p.ritmo).toBeCloseTo(sinPago.ritmo, 6);           // el pagote no mueve el ritmo
    expect(p.estimadoFinal).toBeLessThan(sinPago.estimadoFinal); // pero si lo que queda
  });

  it("limiteDiario reparte lo que queda entre los dias que faltan", () => {
    const q = calcularQuincena({ ...BASE });
    const p = proyeccionQuincena(q);
    expect(p.limiteDiario).toBeCloseTo(q.teQueda / q.periodo.diasRestantes, 6);
  });

  it("el ultimo dia no divide entre cero", () => {
    const ultimo = calcularQuincena({ ...BASE, hoy: new Date(2026, 10, 29) });
    const p = proyeccionQuincena(ultimo);
    expect(Number.isFinite(p.limiteDiario)).toBe(true);
    expect(Number.isFinite(p.estimadoFinal)).toBe(true);
  });
});

describe("pronosticoQuincenas", () => {
  const ARGS = { gastos: GASTOS, pagos: PAGOS, tarjetas: [TARJETA], msi: MSI, sueldo: 20000, weekOf, hoy: HOY };

  it("devuelve las quincenas que pidas, todas despues de la actual", () => {
    const p = pronosticoQuincenas({ ...ARGS, cuantas: 2 });
    expect(p.quincenas).toHaveLength(2);
    const actual = periodoQuincena(HOY, 15, 30);
    expect(p.quincenas[0].inicio).toBe(actual.siguienteCobro);
    expect(p.quincenas[0].inicio > actual.inicio).toBe(true);
    expect(p.quincenas[1].inicio > p.quincenas[0].inicio).toBe(true);
  });

  it("no deja huecos ni traslapes entre una quincena y la siguiente", () => {
    const p = pronosticoQuincenas({ ...ARGS, cuantas: 3 });
    for (let i = 1; i < p.quincenas.length; i++) {
      expect(p.quincenas[i].inicio).toBe(toStr(new Date(fromStr(p.quincenas[i - 1].fin).getTime() + 86400000)));
    }
  });

  it("el ritmo ignora credito y pagos de tarjeta", () => {
    const sucio = [...GASTOS,
      gasto({ fecha: "2026-11-16", monto: 50000, medio_pago: "credito" }),
      gasto({ fecha: "2026-11-16", monto: 90000, medio_pago: "debito", categoria: "tarjetas", nota: "Pago BBVA" }),
    ];
    expect(pronosticoQuincenas({ ...ARGS, gastos: sucio }).ritmoDiario)
      .toBeCloseTo(pronosticoQuincenas({ ...ARGS }).ritmoDiario, 6);
  });

  it("teQuedaria = sueldo - fijos - variable", () => {
    const p = pronosticoQuincenas({ ...ARGS });
    for (const q of p.quincenas) {
      expect(q.teQuedaria).toBeCloseTo(q.sueldo - q.fijos - q.variable, 6);
      expect(q.variable).toBeCloseTo(p.ritmoDiario * q.dias, 6);
    }
  });

  it("encadena los saldos: lo que sobra de una cubre a la siguiente", () => {
    const p = pronosticoQuincenas({ ...ARGS, cuantas: 2 });
    expect(p.quincenas[0].arrastre).toBe(0);
    expect(p.quincenas[0].acumulado).toBeCloseTo(p.quincenas[0].teQuedaria, 6);
    expect(p.quincenas[1].arrastre).toBeCloseTo(p.quincenas[0].acumulado, 6);
    expect(p.quincenas[1].acumulado).toBeCloseTo(p.quincenas[0].teQuedaria + p.quincenas[1].teQuedaria, 6);
    expect(p.total).toBeCloseTo(p.quincenas[1].acumulado, 6);
  });

  it("una quincena con sobrante compensa a una con deficit", () => {
    const p = pronosticoQuincenas({ ...ARGS, cuantas: 2 });
    const [a, b] = p.quincenas;
    // el acumulado final nunca es peor que la peor quincena sola si la otra sobra
    if (a.teQuedaria > 0 && b.teQuedaria < 0) {
      expect(p.total).toBeGreaterThan(b.teQuedaria);
    }
    expect(p.total).toBeCloseTo(a.teQuedaria + b.teQuedaria, 6);
  });

  it("arrastreInicial siembra la cadena", () => {
    const sin = pronosticoQuincenas({ ...ARGS, cuantas: 2 });
    const con = pronosticoQuincenas({ ...ARGS, cuantas: 2, arrastreInicial: 5000 });
    expect(con.quincenas[0].arrastre).toBe(5000);
    expect(con.total).toBeCloseTo(sin.total + 5000, 6);
  });

  it("sin historial de gasto el ritmo es cero y solo pesan los fijos", () => {
    const p = pronosticoQuincenas({ ...ARGS, gastos: [] });
    expect(p.ritmoDiario).toBe(0);
    expect(p.quincenas[0].variable).toBe(0);
    expect(p.quincenas[0].teQuedaria).toBeCloseTo(20000 - p.quincenas[0].fijos, 6);
  });
});

describe("historialQuincenas", () => {
  const GASTOS_HIST = [
    gasto({ fecha: "2026-11-17", monto: 500, medio_pago: "efectivo" }),
    gasto({ fecha: "2026-11-20", monto: 300, medio_pago: "credito" }),
    gasto({ fecha: "2026-11-25", monto: 2000, medio_pago: "debito", categoria: "tarjetas", nota: "Pago BBVA" }),
    gasto({ fecha: "2026-11-05", monto: 800, medio_pago: "efectivo" }),   // quincena anterior
    gasto({ fecha: "2026-10-20", monto: 1200, medio_pago: "efectivo" }),  // dos atras
  ];

  it("agrupa por quincena, la mas reciente primero", () => {
    const h = historialQuincenas({ gastos: GASTOS_HIST, sueldo: 20000, hoy: HOY });
    expect(h.map((f) => f.inicio)).toEqual(["2026-11-15", "2026-10-30", "2026-10-15"]);
    expect(h[0].actual).toBe(true);
    expect(h[1].actual).toBe(false);
  });

  it("separa lo gastado de lo que salio del banco", () => {
    const h = historialQuincenas({ gastos: GASTOS_HIST, sueldo: 20000, hoy: HOY });
    expect(h[0].gastado).toBe(2800);      // 500 + 300 credito + 2000
    expect(h[0].salio).toBe(2500);        // sin el credito
    expect(h[0].aCredito).toBe(300);
    expect(h[0].pagosTarjeta).toBe(2000);
    expect(h[0].teQueda).toBe(17500);     // 20000 - 2500
    expect(h[0].n).toBe(3);
  });

  it("los ingresos suben lo disponible de su quincena", () => {
    const h = historialQuincenas({ gastos: GASTOS_HIST, ingresos: [ingreso({ fecha: "2026-11-18", monto: 5000 })], sueldo: 20000, hoy: HOY });
    expect(h[0].extra).toBe(5000);
    expect(h[0].disponible).toBe(25000);
    expect(h[0].teQueda).toBe(22500);
    expect(h[1].extra).toBe(0);
  });

  it("respeta el limite de filas", () => {
    expect(historialQuincenas({ gastos: GASTOS_HIST, sueldo: 20000, hoy: HOY, limite: 2 })).toHaveLength(2);
  });

  it("sin gastos regresa lista vacia", () => {
    expect(historialQuincenas({ sueldo: 20000, hoy: HOY })).toEqual([]);
  });
});

/* ============================================================
   Ingresos: dinero que entra aparte del sueldo.
   Sin esto, un aguinaldo o un prestamo hacian que "te queda"
   mintiera por el monto completo que entro.
   ============================================================ */
const ingreso = (over = {}) => ({ id: Math.random().toString(36).slice(2), fecha: "2026-11-17", monto: 5000, concepto: "Aguinaldo", tipo: "extra", ...over });

describe("calcularQuincena · ingresos", () => {
  it("sin ingresos, disponible es solo el sueldo", () => {
    const q = calcularQuincena({ ...BASE });
    expect(q.extra).toBe(0);
    expect(q.disponible).toBe(20000);
    expect(q.sueldo).toBe(20000);
    expect(q.ingresos).toEqual([]);
  });

  it("un aguinaldo sube lo disponible y lo que te queda", () => {
    const sin = calcularQuincena({ ...BASE });
    const con = calcularQuincena({ ...BASE, ingresos: [ingreso({ monto: 13261.52 })] });
    expect(con.extra).toBeCloseTo(13261.52, 6);
    expect(con.disponible).toBeCloseTo(33261.52, 6);
    expect(con.sueldo).toBe(20000);
    expect(con.teQueda).toBeCloseTo(sin.teQueda + 13261.52, 6);
  });

  it("solo cuenta los ingresos que caen dentro de la quincena", () => {
    const q = calcularQuincena({ ...BASE, ingresos: [
      ingreso({ monto: 1000, fecha: "2026-11-17" }),   // dentro (15–29 nov)
      ingreso({ monto: 9999, fecha: "2026-11-14" }),   // antes
      ingreso({ monto: 8888, fecha: "2026-12-02" }),   // despues
    ] });
    expect(q.extra).toBe(1000);
    expect(q.ingresos).toHaveLength(1);
  });

  it("suma varios ingresos de tipos distintos", () => {
    const q = calcularQuincena({ ...BASE, ingresos: [
      ingreso({ monto: 8000, tipo: "prestamo", concepto: "Un familiar" }),
      ingreso({ monto: 700, tipo: "reembolso", concepto: "Companeros" }),
    ] });
    expect(q.extra).toBe(8700);
    expect(q.ingresos).toHaveLength(2);
  });

  it("un ingreso puede sacar del rojo una quincena negativa", () => {
    const corto = calcularQuincena({ ...BASE, sueldo: 5000 });
    expect(corto.teQueda).toBeLessThan(0);
    const rescatada = calcularQuincena({ ...BASE, sueldo: 5000, ingresos: [ingreso({ monto: 10000 })] });
    expect(rescatada.teQueda).toBeCloseTo(corto.teQueda + 10000, 6);
    expect(rescatada.teQueda).toBeGreaterThan(0);
  });

  it("gastoTotal incluye el credito; salidas.total no", () => {
    const q = calcularQuincena({ ...BASE, gastos: [...GASTOS, gasto({ fecha: "2026-11-17", monto: 3000, medio_pago: "credito", categoria: "ropa" })] });
    expect(q.aCredito).toBeGreaterThanOrEqual(3000);
    expect(q.gastoTotal).toBeCloseTo(q.salidas.total + q.aCredito, 6);
    expect(q.salidas.total).toBeLessThan(q.gastoTotal);
  });
});

describe("renta en febrero", () => {
  it("la renta del 29 le toca al sueldo del 28 de febrero, no al del 15 de marzo", () => {
    const renta = { id: "r", nombre: "Renta", activo: true, frecuencia: "mensual", dia_pago: 29, monto_estimado: 100, medio_pago: "transferencia", categoria: "renta", con_siguiente_sueldo: true };
    const r = sueldosQuincena({ sueldo: 1000, dia1: 15, dia2: 30, pagos: [renta], weekOf: (f) => f, hoy: new Date(2027, 0, 30), cuantos: 5 });
    expect(r.map((x) => [x.inicio, x.apartado])).toEqual([
      ["2027-01-30", 100], ["2027-02-15", 0], ["2027-02-28", 100], ["2027-03-15", 0], ["2027-03-30", 100],
    ]);
  });
});
