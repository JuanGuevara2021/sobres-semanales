import { describe, it, expect } from "vitest";
import { getPagosProximos, getCicloActual, calcEstimadoTarjeta, getTarjetaRecordatorios, calcMSI, evolucionMSI, gastoDePago, pagoDeCompra, tarjetaParaUsar } from "./pagos";
import { createWeekHelpers, toStr } from "./config";

/* "Hoy" fijo: miercoles 2026-07-01 (dia 1 del mes, dia 3 de la semana).
   Semana sabado-viernes → la actual empieza el 2026-06-27. */
const HOY = new Date(2026, 6, 1);
const { weekStartOf, weekOf } = createWeekHelpers(6);

/* ============ calcMSI ============ */
describe("calcMSI", () => {
  const msi = (over = {}) => ({ monto_total: 1200, num_meses: 12, mes_primer_pago: "2026-05-01", ...over });

  it("pendiente si el primer pago es en el futuro", () => {
    const st = calcMSI(msi({ mes_primer_pago: "2026-08-01" }), false, HOY);
    expect(st).toEqual({ estatus: "pendiente", pagados: 0, meses: 12, mensual: 100, restante: 1200 });
  });

  it("activo: cuenta meses transcurridos desde el primer pago", () => {
    // may y jun transcurridos → 2 pagados, restan 10 meses
    const st = calcMSI(msi(), false, HOY);
    expect(st).toEqual({ estatus: "activo", pagados: 2, meses: 12, mensual: 100, restante: 1000 });
  });

  it("pagoEsteMes suma un mes pagado", () => {
    const st = calcMSI(msi(), true, HOY);
    expect(st.pagados).toBe(3);
    expect(st.restante).toBe(900);
  });

  it("el mes del primer pago cuenta como activo con 0 pagados", () => {
    const st = calcMSI(msi({ mes_primer_pago: "2026-07-15" }), false, HOY);
    expect(st.estatus).toBe("activo");
    expect(st.pagados).toBe(0);
  });

  it("liquidado cuando pagados >= meses, restante 0", () => {
    const st = calcMSI(msi({ num_meses: 3, mes_primer_pago: "2026-03-01" }), false, HOY);
    expect(st).toEqual({ estatus: "liquidado", pagados: 3, meses: 3, mensual: 400, restante: 0 });
  });

  it("pagoEsteMes puede liquidar el ultimo mes", () => {
    const st = calcMSI(msi({ num_meses: 3, mes_primer_pago: "2026-05-01" }), true, HOY);
    expect(st.estatus).toBe("liquidado");
  });
});

/* ============ getCicloActual ============ */
describe("getCicloActual", () => {
  it("antes o en el dia de corte: ciclo del mes pasado a este mes", () => {
    expect(getCicloActual(15, HOY)).toEqual({ inicio: "2026-06-16", fin: "2026-07-15" });
  });

  it("despues del corte: ciclo de este mes al siguiente", () => {
    expect(getCicloActual(15, new Date(2026, 6, 20))).toEqual({ inicio: "2026-07-16", fin: "2026-08-15" });
  });

  it("cruza el año", () => {
    expect(getCicloActual(15, new Date(2026, 0, 10))).toEqual({ inicio: "2025-12-16", fin: "2026-01-15" });
  });
});

/* ============ calcEstimadoTarjeta ============ */
describe("calcEstimadoTarjeta", () => {
  const tarjeta = { id: "t1" };
  const msis = [
    { tarjeta_id: "t1", activo: true, monto_total: 1200, num_meses: 12, mes_primer_pago: "2026-05-01" },  // activo, 100/mes
    { tarjeta_id: "t1", activo: true, monto_total: 900, num_meses: 3, mes_primer_pago: "2026-03-01" },    // liquidado
    { tarjeta_id: "t2", activo: true, monto_total: 600, num_meses: 6, mes_primer_pago: "2026-05-01" },    // otra tarjeta
    { tarjeta_id: "t1", activo: false, monto_total: 500, num_meses: 5, mes_primer_pago: "2026-05-01" },   // inactivo
  ];

  it("suma solo los MSI activos de esa tarjeta", () => {
    const est = calcEstimadoTarjeta(tarjeta, [], msis, [], false, HOY);
    expect(est).toEqual({ msi: 100, numMSI: 1, total: 100 });
  });
});

/* ============ getPagosProximos ============ */
describe("getPagosProximos", () => {
  const pago = (over = {}) => ({
    nombre: "Luz", activo: true, categoria: "casa", frecuencia: "mensual",
    dia_pago: 2, pospuesto_hasta: null, ...over,
  });
  const gasto = (fecha, nota) => ({ fecha, nota, sobre_id: null, monto: 100 });
  const run = (pagos, gastos = []) => getPagosProximos(pagos, gastos, weekStartOf, weekOf, HOY);

  it("mensual: aparece dentro de la ventana (-2 a +3 dias)", () => {
    expect(run([pago({ dia_pago: 2 })])).toHaveLength(1);  // mañana
    expect(run([pago({ dia_pago: 4 })])).toHaveLength(1);  // en 3 dias
    expect(run([pago({ dia_pago: 10 })])).toHaveLength(0); // lejos
  });

  it("mensual: no aparece si ya se pago este mes (por nota)", () => {
    expect(run([pago()], [gasto("2026-07-01", "Luz")])).toHaveLength(0);
    expect(run([pago()], [gasto("2026-06-02", "Luz")])).toHaveLength(1); // pago del mes pasado no cuenta
  });

  it("semanal: solo aparece el dia exacto de la semana", () => {
    // HOY es miercoles (dia 3)
    expect(run([pago({ frecuencia: "semanal", dia_pago: 3 })])).toHaveLength(1);
    expect(run([pago({ frecuencia: "semanal", dia_pago: 4 })])).toHaveLength(0);
  });

  it("semanal: no aparece si ya se pago esta semana", () => {
    const p = pago({ frecuencia: "semanal", dia_pago: 3 });
    expect(run([p], [gasto("2026-06-28", "Luz")])).toHaveLength(0); // domingo de esta semana
    expect(run([p], [gasto("2026-06-26", "Luz")])).toHaveLength(1); // viernes de la semana pasada
  });

  it("quincenal: avisa cerca del primer dia y distingue las dos quincenas", () => {
    const p = pago({ frecuencia: "quincenal", dia_pago: 1, dia_pago_2: 15 });
    const r = run([p]);
    expect(r).toHaveLength(1);
    expect(r[0]._diaProximo).toBe(1);
    // ya pagada la primera quincena (dia <= 8) → no avisa
    expect(run([p], [gasto("2026-07-01", "Luz")])).toHaveLength(0);
  });

  it("quincenal: cerca del dia 15 avisa la segunda quincena", () => {
    const p = pago({ frecuencia: "quincenal", dia_pago: 1, dia_pago_2: 15 });
    const hoy14 = new Date(2026, 6, 14);
    const r = getPagosProximos([p], [gasto("2026-07-01", "Luz")], weekStartOf, weekOf, hoy14);
    expect(r).toHaveLength(1);
    expect(r[0]._diaProximo).toBe(15); // el pago del dia 1 no tapa al del 15
  });

  it("mensual: avisa a fin de mes lo que vence al empezar el otro, y respeta inicia_el", () => {
    const hoy = new Date(2026, 6, 30);
    const p = pago({ dia_pago: 1 });
    expect(getPagosProximos([p], [], weekStartOf, weekOf, hoy)).toHaveLength(1);
    expect(getPagosProximos([{ ...p, inicia_el: "2026-09-01" }], [], weekStartOf, weekOf, hoy)).toHaveLength(0);
  });

  it("mensual: lo pagado tarde es del mes vencido, no del que sigue", () => {
    const renta = pago({ nombre: "Renta", dia_pago: 29 });
    const tarde = [gasto("2026-07-01", "renta ")]; // vencia el 29 de junio
    expect(gastoDePago(renta, new Date(2026, 5, 29), tarde, weekOf)).toBeTruthy();
    expect(gastoDePago(renta, new Date(2026, 6, 29), tarde, weekOf)).toBeUndefined();
  });

  it("excluye inactivos, categoria tarjetas y pospuestos", () => {
    expect(run([pago({ activo: false })])).toHaveLength(0);
    expect(run([pago({ categoria: "tarjetas" })])).toHaveLength(0);
    expect(run([pago({ pospuesto_hasta: "2026-07-05" })])).toHaveLength(0);
    expect(run([pago({ pospuesto_hasta: "2026-06-30" })])).toHaveLength(1); // posposicion vencida
  });
});

/* ============ getTarjetaRecordatorios ============ */
describe("getTarjetaRecordatorios", () => {
  const tarjeta = (over = {}) => ({ id: "t1", nombre: "BBVA", activo: true, dia_pago: 3, ...over });
  const run = (tarjetas, gastos = []) => getTarjetaRecordatorios(tarjetas, gastos.map((g) => ({ categoria: "tarjetas", medio_pago: "debito", monto: 100, ...g })), HOY);

  it("avisa dentro de la ventana (-2 a +3 dias del dia de pago)", () => {
    expect(run([tarjeta({ dia_pago: 3 })])).toHaveLength(1);
    expect(run([tarjeta({ dia_pago: 10 })])).toHaveLength(0);
  });

  it("no avisa si ya se pago este mes (nota 'Pago <nombre>')", () => {
    expect(run([tarjeta()], [{ fecha: "2026-07-01", nota: "Pago BBVA" }])).toHaveLength(0);
    expect(run([tarjeta()], [{ fecha: "2026-06-03", nota: "Pago BBVA" }])).toHaveLength(1);
  });

  it("avisa aunque el vencimiento caiga en el mes que sigue", () => {
    const r = getTarjetaRecordatorios([tarjeta({ dia_pago: 2 })], [], new Date(2026, 6, 30));
    expect(r).toHaveLength(1);
    expect(toStr(r[0]._vence)).toBe("2026-08-02");
  });

  it("con un abono parcial al estado de cuenta sigue avisando", () => {
    const t = tarjeta({ dia_corte: 12, estado_monto: 5000, estado_vence: "2026-07-03" });
    const abono = (monto) => ({ fecha: "2026-06-30", nota: "Pago BBVA", categoria: "tarjetas", medio_pago: "debito", monto });
    expect(run([t], [abono(1000)])).toHaveLength(1);
    expect(run([t], [abono(1000), abono(4000)])).toHaveLength(0);
  });

  it("ignora tarjetas inactivas o sin dia de pago", () => {
    expect(run([tarjeta({ activo: false })])).toHaveLength(0);
    expect(run([tarjeta({ dia_pago: null })])).toHaveLength(0);
  });
});

/* ============================================================
   evolucionMSI: como bajan las mensualidades mes a mes
   ============================================================ */
describe("evolucionMSI", () => {
  const HOY = new Date(2027, 0, 15); // 15-ene-2027
  const plan = (over = {}) => ({ concepto: "Algo", monto_total: 1200, num_meses: 12, mes_primer_pago: "2027-01-04", activo: true, ...over });

  it("reparte el monto entre los meses del plan", () => {
    const s = evolucionMSI([plan()], { hoy: HOY });
    expect(s[0].mes).toBe("2027-01");
    expect(s[0].total).toBeCloseTo(100, 6);
    expect(s[11].total).toBeCloseTo(100, 6);
  });

  it("corta la cola de meses en cero", () => {
    const s = evolucionMSI([plan({ num_meses: 3 })], { hoy: HOY, maxMeses: 18 });
    expect(s).toHaveLength(3);
    expect(s.at(-1).mes).toBe("2027-03");
  });

  it("un plan que arranca despues no cuenta antes de su primer pago", () => {
    const s = evolucionMSI([plan({ num_meses: 3, mes_primer_pago: "2027-03-04", monto_total: 3000 })], { hoy: HOY });
    expect(s[0].total).toBe(0);
    expect(s[1].total).toBe(0);
    expect(s[2].total).toBeCloseTo(1000, 6);
    expect(s[2].nPlanes).toBe(1);
  });

  it("suma varios planes y separa lo que paga alguien mas", () => {
    const s = evolucionMSI(
      [plan({ concepto: "Mio", num_meses: 2, monto_total: 200 }), plan({ concepto: "De mi hermana", num_meses: 2, monto_total: 1000 })],
      { hoy: HOY, esAjeno: (m) => m.concepto.includes("hermana") }
    );
    expect(s[0].total).toBeCloseTo(600, 6);
    expect(s[0].propio).toBeCloseTo(100, 6);
    expect(s[0].nPlanes).toBe(2);
  });

  it("ignora planes inactivos o sin fecha", () => {
    const s = evolucionMSI([plan({ activo: false }), plan({ mes_primer_pago: null })], { hoy: HOY });
    expect(s[0].total).toBe(0);
  });

  it("sin planes regresa un mes en cero y no truena", () => {
    expect(evolucionMSI([], { hoy: HOY })).toHaveLength(1);
  });
});

/* ============ que tarjeta usar ============ */
describe("tarjetaParaUsar", () => {
  const A = { id: "a", nombre: "A", activo: true, dia_corte: 27, dia_pago: 17, tope_uso: 1000 };
  const B = { id: "b", nombre: "B", activo: true, dia_corte: 12, dia_pago: 4, tope_uso: 800 };
  const sinTope = { id: "c", nombre: "C", activo: true, dia_corte: 6, dia_pago: 28, tope_uso: null };
  const dia = (y, m, d) => new Date(y, m - 1, d);

  it("fecha de pago segun el corte, incluso el mismo mes", () => {
    expect(toStr(pagoDeCompra(A, dia(2026, 12, 27)))).toBe("2027-01-17");
    expect(toStr(pagoDeCompra(A, dia(2026, 12, 28)))).toBe("2027-02-17");
    expect(toStr(pagoDeCompra(sinTope, dia(2027, 1, 6)))).toBe("2027-01-28");
  });

  it("cambia de tarjeta en cada corte, tambien al cruzar el año", () => {
    const u = tarjetaParaUsar([A, B, sinTope], [], dia(2026, 12, 30));
    expect(u).toMatchObject({ inicio: "2026-12-28", fin: "2027-01-12", pago: "2027-02-17", cambio: "2027-01-13" });
    expect([u.tarjeta.id, u.siguiente.id]).toEqual(["a", "b"]);
    const v = tarjetaParaUsar([A, B], [], dia(2027, 1, 13));
    expect(v).toMatchObject({ inicio: "2027-01-13", fin: "2027-01-27", pago: "2027-03-04", tope: 800 });
    expect([v.tarjeta.id, v.siguiente.id]).toEqual(["b", "a"]);
  });

  it("suma solo las compras a credito de esa tarjeta en el periodo", () => {
    const g = (fecha, monto, over = {}) => ({ fecha, monto, medio_pago: "credito", tarjeta_id: "a", ...over });
    const gastos = [g("2026-12-28", 100), g("2026-12-30", 50), g("2026-12-27", 999), g("2026-12-30", 999, { tarjeta_id: "b" }), g("2026-12-30", 999, { medio_pago: "debito" })];
    expect(tarjetaParaUsar([A, B], gastos, dia(2026, 12, 30)).usado).toBe(150);
  });

  it("con una sola tarjeta el periodo es su corte; sin topes no sugiere nada", () => {
    expect(tarjetaParaUsar([A], [], dia(2026, 12, 30))).toMatchObject({ inicio: "2026-12-28", fin: "2027-01-27" });
    expect(tarjetaParaUsar([sinTope], [], dia(2026, 12, 30))).toBeNull();
  });
});
