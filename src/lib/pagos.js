import { toStr, fromStr, addDays, fechaDia } from "./config";

/* ============================================================
   Logica pura de pagos recurrentes, tarjetas y MSI
   (sin Supabase; `hoy` inyectable para poder testear)
   ============================================================ */

const soloDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const diffDias = (a, b) => Math.round((soloDia(b) - soloDia(a)) / 86400000);
const norm = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/* ---------- pagos recurrentes ---------- */
/* A que vencimiento corresponde un pago hecho en `fecha`: el primero que no
   tenga mas de `gracia` dias de vencido. Comparar por mes calendario fallaba en
   los bordes: la renta del 29 pagada el dia 1 se tomaba como la del mes nuevo. */
function vencimientoDe(fecha, dias, gracia) {
  const g = fromStr(fecha);
  const candidatos = [];
  for (let m = -1; m <= 2; m++) for (const d of dias) candidatos.push(fechaDia(g.getFullYear(), g.getMonth() + m, d));
  candidatos.sort((a, b) => a - b);
  return toStr(candidatos.find((f) => diffDias(f, g) <= gracia));
}

const diasDe = (p) => (p.frecuencia === "quincenal" ? [p.dia_pago || 1, p.dia_pago_2 || 15] : [p.dia_pago || 1]);

/* El gasto que liquida el pago fijo que vence en `f` (Date), o undefined */
export function gastoDePago(p, f, gastos, weekOf) {
  const vence = toStr(f);
  return gastos.find((g) => {
    if (norm(g.nota) !== norm(p.nombre)) return false;
    if (p.frecuencia === "semanal") return weekOf(g.fecha) === weekOf(vence);
    return vencimientoDe(g.fecha, diasDe(p), p.frecuencia === "quincenal" ? 5 : 10) === vence;
  });
}

/* Vencimientos de -2 a +3 dias de hoy, aunque caigan en otro mes */
function vencimientosCerca(dias, hoy) {
  const out = [];
  for (let m = -1; m <= 1; m++) for (const d of dias) out.push(fechaDia(hoy.getFullYear(), hoy.getMonth() + m, d));
  return out.filter((f) => { const d = diffDias(hoy, f); return d >= -2 && d <= 3; }).sort((a, b) => a - b);
}

export function getPagosProximos(pagos, gastos, weekStartOf, weekOf, hoy = new Date()) {
  const hoyStr = toStr(hoy);
  return pagos.flatMap((p) => {
    if (!p.activo || p.categoria === "tarjetas") return [];
    if (p.pospuesto_hasta && p.pospuesto_hasta >= hoyStr) return [];
    let fechas;
    if (p.frecuencia === "semanal") {
      // el dia que toca y hasta 2 despues, sin salirse de la semana
      const inicio = weekStartOf(hoy);
      const f = p.dia_pago == null ? hoy : addDays(inicio, (p.dia_pago - inicio.getDay() + 7) % 7);
      const atraso = diffDias(f, hoy);
      fechas = atraso >= 0 && atraso <= 2 ? [f] : [];
    } else {
      fechas = vencimientosCerca(diasDe(p), hoy);
    }
    const f = fechas.find((x) => !(p.inicia_el && toStr(x) < p.inicia_el) && !gastoDePago(p, x, gastos, weekOf));
    if (!f) return [];
    return [{ ...p, _diaProximo: p.frecuencia === "semanal" ? null : f.getDate() }];
  });
}

/* ---------- tarjetas ---------- */
export function getCicloActual(diaCorte, hoy = new Date()) {
  const y = hoy.getFullYear(), m = hoy.getMonth();
  if (hoy.getDate() <= diaCorte) {
    return { inicio: toStr(new Date(y, m - 1, diaCorte + 1)), fin: toStr(new Date(y, m, diaCorte)) };
  }
  return { inicio: toStr(new Date(y, m, diaCorte + 1)), fin: toStr(new Date(y, m + 1, diaCorte)) };
}

export function calcEstimadoTarjeta(tarjeta, gastos, msiList, pagosRec, pagoEsteMes = false, hoy = new Date()) {
  const msiMensual = msiList
    .filter((m) => m.tarjeta_id === tarjeta.id && m.activo)
    .reduce((a, m) => {
      const st = calcMSI(m, pagoEsteMes, hoy);
      return st.estatus === "activo" ? a + st.mensual : a;
    }, 0);
  const numMSI = msiList.filter((m) => m.tarjeta_id === tarjeta.id && m.activo && calcMSI(m, pagoEsteMes, hoy).estatus === "activo").length;
  return { msi: msiMensual, numMSI, total: msiMensual };
}

/* Ciclo de la tarjeta que se liquida en `fechaPago`: el que cerro en el
   ultimo corte en o antes de esa fecha. */
export function cicloQueSePaga(diaCorte, fechaPago) {
  let fin = fechaDia(fechaPago.getFullYear(), fechaPago.getMonth(), diaCorte);
  if (fin > fechaPago) fin = fechaDia(fechaPago.getFullYear(), fechaPago.getMonth() - 1, diaCorte);
  const corteAnterior = fechaDia(fin.getFullYear(), fin.getMonth() - 1, diaCorte);
  return { inicio: toStr(addDays(corteAnterior, 1)), fin: toStr(fin) };
}

/* Pagos hechos a la tarjeta para el vencimiento `f`: desde que cerro el corte
   hasta el siguiente. Se ligan por tarjeta_id; la nota "Pago <tarjeta>" es el
   plan B. Lo pagado con credito no cuenta: una disposicion de efectivo tambien
   es categoria 'tarjetas' y no es un pago. */
function pagosDeTarjeta(t, f, gastos) {
  let enVentana;
  if (t.dia_corte) {
    const corte = cicloQueSePaga(t.dia_corte, f).fin;
    const c = fromStr(corte);
    const siguiente = toStr(fechaDia(c.getFullYear(), c.getMonth() + 1, t.dia_corte));
    enVentana = (g) => g.fecha > corte && g.fecha <= siguiente;
  } else {
    enVentana = (g) => vencimientoDe(g.fecha, [t.dia_pago], 10) === toStr(f);
  }
  return gastos.filter((g) => g.categoria === "tarjetas" && g.medio_pago !== "credito" && enVentana(g) &&
    (g.tarjeta_id ? g.tarjeta_id === t.id : norm(g.nota) === norm(`Pago ${t.nombre}`)));
}

/* Unica fuente de "cuanto hay que pagar de esta tarjeta en `f`": la usan la
   Quincena, los avisos de Semana y la pestaña Pagos, para que digan lo mismo.
   Con estado de cuenta manda el estado y un abono solo baja lo que falta; sin
   el, se estima con mensualidades + compras del corte. */
export function pagoTarjeta(t, f, { gastos = [], msi = [], pagos = [] } = {}) {
  const abonado = pagosDeTarjeta(t, f, gastos).reduce((a, g) => a + Number(g.monto), 0);
  if (t.estado_monto != null && t.estado_vence === toStr(f)) {
    const falta = Number(t.estado_monto) - abonado;
    const pagado = falta < 1; // tolera el redondeo a pesos
    return { pagado, monto: pagado ? abonado : falta, detalle: { estadoDeCuenta: true, abonado: pagado ? 0 : abonado } };
  }
  if (abonado > 0) return { pagado: true, monto: abonado, detalle: null };
  const msiMes = calcEstimadoTarjeta(t, gastos, msi, pagos, false, f).total;
  let compras = 0;
  if (t.dia_corte) {
    const ciclo = cicloQueSePaga(t.dia_corte, f);
    compras = gastos
      .filter((g) => g.medio_pago === "credito" && g.tarjeta_id === t.id && g.fecha >= ciclo.inicio && g.fecha <= ciclo.fin)
      .reduce((a, g) => a + Number(g.monto), 0);
  }
  let monto = msiMes + compras;
  if (monto === 0) {
    const rec = pagos.find((p) => p.activo && p.categoria === "tarjetas" && p.tarjeta_id === t.id);
    if (rec) monto = Number(rec.monto_estimado) || 0;
  }
  return { pagado: false, monto, detalle: { msi: msiMes, compras } };
}

/* Tarjetas por vencer (-2 a +3 dias) sin liquidar, con la fecha que les toca */
export function getTarjetaRecordatorios(tarjetas, gastos, hoy = new Date()) {
  return tarjetas.flatMap((t) => {
    if (!t.activo || !t.dia_pago) return [];
    const f = vencimientosCerca([t.dia_pago], hoy).find((x) => !pagoTarjeta(t, x, { gastos }).pagado);
    return f ? [{ ...t, _vence: f }] : [];
  });
}

/* ---------- que tarjeta usar ---------- */
/* Fecha en que se paga una compra hecha en `fecha`: el primer dia de pago
   despues del corte que la incluye. */
export function pagoDeCompra(t, fecha) {
  let corte = fechaDia(fecha.getFullYear(), fecha.getMonth(), t.dia_corte);
  if (soloDia(fecha) > corte) corte = fechaDia(fecha.getFullYear(), fecha.getMonth() + 1, t.dia_corte);
  const mismoMes = fechaDia(corte.getFullYear(), corte.getMonth(), t.dia_pago);
  return mismoMes > corte ? mismoMes : fechaDia(corte.getFullYear(), corte.getMonth() + 1, t.dia_pago);
}

/* La tarjeta que mas tarda en cobrar lo que se compra en `hoy`, entre las que
   tienen tope (`tope_uso`; sin tope no entra a la rotacion). El periodo son los
   dias seguidos en que conviene la misma tarjeta con la misma fecha de pago. */
export function tarjetaParaUsar(tarjetas = [], gastos = [], hoy = new Date()) {
  const rotan = tarjetas.filter((t) => t.activo && t.dia_corte && t.dia_pago && Number(t.tope_uso) > 0);
  if (!rotan.length) return null;
  const mejor = (d) => rotan
    .map((t) => ({ tarjeta: t, pago: pagoDeCompra(t, d) }))
    .reduce((a, b) => (b.pago > a.pago ? b : a));
  const actual = mejor(hoy);
  const igual = (d) => { const x = mejor(d); return x.tarjeta.id === actual.tarjeta.id && toStr(x.pago) === toStr(actual.pago); };
  let inicio = soloDia(hoy);
  let fin = inicio;
  while (igual(addDays(inicio, -1))) inicio = addDays(inicio, -1);
  while (igual(addDays(fin, 1))) fin = addDays(fin, 1);
  const desde = toStr(inicio);
  const hasta = toStr(fin);
  const usado = gastos
    .filter((g) => g.medio_pago === "credito" && g.tarjeta_id === actual.tarjeta.id && g.fecha >= desde && g.fecha <= hasta)
    .reduce((a, g) => a + Number(g.monto), 0);
  const cambio = addDays(fin, 1);
  return {
    tarjeta: actual.tarjeta, pago: toStr(actual.pago), inicio: desde, fin: hasta,
    usado, tope: Number(actual.tarjeta.tope_uso), siguiente: mejor(cambio).tarjeta, cambio: toStr(cambio),
  };
}

/* ---------- MSI ---------- */
/* Cuanto vas a pagar de mensualidades cada mes, de aqui hasta que se acabe
   el ultimo plan. Responde "cuando me libero" — que no se ve en ninguna
   tarjeta porque cada banco solo te muestra la suya.

   `esAjeno` marca los planes que paga alguien mas (la lavadora de la hermana
   de Juan): salen en el total pero no en lo que de verdad te toca. */
export function evolucionMSI(msiList = [], { hoy = new Date(), maxMeses = 18, esAjeno = () => false } = {}) {
  const activos = msiList.filter((m) => m.activo !== false && m.mes_primer_pago && m.num_meses > 0);
  const serie = [];
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

  for (let i = 0; i < maxMeses; i++) {
    const mes = new Date(base.getFullYear(), base.getMonth() + i, 1);
    let total = 0;
    let propio = 0;
    const planes = [];
    for (const m of activos) {
      const pp = fromStr(m.mes_primer_pago);
      const desde = new Date(pp.getFullYear(), pp.getMonth(), 1);
      const hasta = new Date(pp.getFullYear(), pp.getMonth() + m.num_meses - 1, 1);
      if (mes < desde || mes > hasta) continue;
      const mensual = Number(m.monto_total) / m.num_meses;
      total += mensual;
      if (!esAjeno(m)) propio += mensual;
      planes.push({ concepto: m.concepto, mensual, ajeno: esAjeno(m) });
    }
    serie.push({
      mes: `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, "0")}`,
      anio: mes.getFullYear(), mesNum: mes.getMonth(),
      total, propio, nPlanes: planes.length, planes,
    });
  }

  // recorta la cola de meses en ceros: no sirve pintar barras vacias
  let fin = serie.length;
  while (fin > 1 && serie[fin - 1].total === 0) fin--;
  return serie.slice(0, fin);
}

export function calcMSI(msi, pagoEsteMes = false, hoy = new Date()) {
  const pp = fromStr(msi.mes_primer_pago);
  const total = Number(msi.monto_total);
  const meses = msi.num_meses;
  const mensual = total / meses;
  const mesesTranscurridos = (hoy.getFullYear() - pp.getFullYear()) * 12 + (hoy.getMonth() - pp.getMonth());
  if (mesesTranscurridos < 0) return { estatus: "pendiente", pagados: 0, meses, mensual, restante: total };
  const pagados = mesesTranscurridos + (pagoEsteMes ? 1 : 0);
  if (pagados >= meses) return { estatus: "liquidado", pagados: meses, meses, mensual, restante: 0 };
  return { estatus: "activo", pagados, meses, mensual, restante: mensual * (meses - pagados) };
}
