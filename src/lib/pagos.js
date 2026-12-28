import { toStr, fromStr } from "./config";

/* ============================================================
   Logica pura de pagos recurrentes, tarjetas y MSI
   (sin Supabase; `hoy` inyectable para poder testear)
   ============================================================ */

/* ---------- pagos recurrentes ---------- */
export function getPagosProximos(pagos, gastos, weekStartOf, weekOf, hoy = new Date()) {
  const diaHoy = hoy.getDate();
  const diaSemHoy = hoy.getDay();
  const mesHoy = hoy.getMonth();
  const anioHoy = hoy.getFullYear();
  const wsHoy = toStr(weekStartOf(hoy));
  const cercaDeDia = (dia) => { const d = dia - diaHoy; return d >= -2 && d <= 3; };
  return pagos.flatMap((p) => {
    if (!p.activo) return [];
    if (p.categoria === "tarjetas") return [];
    if (p.pospuesto_hasta && p.pospuesto_hasta >= toStr(hoy)) return [];
    if (p.frecuencia === "semanal") {
      if (p.dia_pago != null && diaSemHoy !== p.dia_pago) return [];
      if (gastos.some((g) => g.nota === p.nombre && weekOf(g.fecha) === wsHoy)) return [];
      return [{ ...p, _diaProximo: p.dia_pago }];
    }
    if (p.frecuencia === "quincenal") {
      const dia1 = p.dia_pago || 1;
      const dia2 = p.dia_pago_2 || 15;
      if (!cercaDeDia(dia1) && !cercaDeDia(dia2)) return [];
      const pagosEsteMes = gastos.filter((g) => g.nota === p.nombre && fromStr(g.fecha).getMonth() === mesHoy && fromStr(g.fecha).getFullYear() === anioHoy);
      const medio = Math.round((dia1 + dia2) / 2);
      if (cercaDeDia(dia1) && !pagosEsteMes.some((g) => fromStr(g.fecha).getDate() <= medio)) return [{ ...p, _diaProximo: dia1 }];
      if (cercaDeDia(dia2) && !pagosEsteMes.some((g) => fromStr(g.fecha).getDate() > medio)) return [{ ...p, _diaProximo: dia2 }];
      return [];
    }
    const dia = p.dia_pago || 1;
    if (!cercaDeDia(dia)) return [];
    if (gastos.some((g) => g.nota === p.nombre && fromStr(g.fecha).getMonth() === mesHoy && fromStr(g.fecha).getFullYear() === anioHoy)) return [];
    return [{ ...p, _diaProximo: dia }];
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

/* Cuanto va pagado y cuanto falta del estado de cuenta capturado en la tarjeta.
   Suma TODOS los pagos desde el corte: un abono no liquida la tarjeta, y el
   pago puede hacerse en un mes distinto al del vencimiento (31 dic / 4 ene).
   null si la tarjeta no tiene estado de cuenta. */
export function saldoEstado(tarjeta, gastos) {
  if (tarjeta.estado_monto == null || !tarjeta.estado_vence) return null;
  const vence = fromStr(tarjeta.estado_vence);
  const corteDelMes = (mes) => {
    const ultimo = new Date(vence.getFullYear(), mes + 1, 0).getDate();
    return new Date(vence.getFullYear(), mes, Math.min(tarjeta.dia_corte || 1, ultimo));
  };
  const m = vence.getMonth();
  const mesCorte = corteDelMes(m) <= vence ? m : m - 1;
  const corte = toStr(corteDelMes(mesCorte));
  const siguienteCorte = toStr(corteDelMes(mesCorte + 1));
  const pagado = gastos
    .filter((g) => g.categoria === "tarjetas" && g.medio_pago !== "credito" && g.fecha > corte && g.fecha <= siguienteCorte &&
      (g.tarjeta_id ? g.tarjeta_id === tarjeta.id : g.nota === `Pago ${tarjeta.nombre}`))
    .reduce((a, g) => a + Number(g.monto), 0);
  const falta = Number(tarjeta.estado_monto) - pagado;
  return { pagado, falta: falta < 1 ? 0 : falta }; // el formulario redondea a pesos
}

export function getTarjetaRecordatorios(tarjetas, pagosRec, gastos, hoy = new Date()) {
  const diaHoy = hoy.getDate();
  const mesHoy = hoy.getMonth();
  const anioHoy = hoy.getFullYear();
  return tarjetas.filter((t) => {
    if (!t.activo || !t.dia_pago) return false;
    const diff = t.dia_pago - diaHoy;
    if (diff < -2 || diff > 3) return false;
    if (t.estado_vence === toStr(new Date(anioHoy, mesHoy, t.dia_pago))) {
      const estado = saldoEstado(t, gastos);
      if (estado) return estado.falta > 0;
    }
    const notaPago = `Pago ${t.nombre}`;
    return !gastos.some((g) => g.nota === notaPago && fromStr(g.fecha).getMonth() === mesHoy && fromStr(g.fecha).getFullYear() === anioHoy);
  });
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
