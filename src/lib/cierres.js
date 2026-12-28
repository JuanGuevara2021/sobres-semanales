import { toStr, fromStr } from "./config";

/* ============================================================
   Logica pura del cierre semanal v2.2 (sin Supabase, testeable)

   Reglas (ver CLAUDE.md):
   - Solo se cierran semanas pasadas con >=1 gasto; cada cierre es snapshot.
   - Sobre tipo `ahorro`: sobrante positivo pasa al Ahorro y el sobre reinicia a 0.
   - Sobre tipo `acumula`: el saldo positivo se arrastra entre semanas.
   - RESCATE (v2.2): cualquier sobre (ahorro o acumula) que cierre en negativo
     es rescatado por el Ahorro: el deficit se descuenta del Ahorro y el sobre
     reinicia a 0. El Ahorro SI puede quedar negativo — significa "me debo a
     mi mismo": dinero gastado que el plan semanal no cubrio.
   - SIN sobre Ahorro activo (2026-12-28) no hay quien rescate: el deficit se
     queda en el propio sobre como saldo negativo y se paga con sus
     aportaciones siguientes. Antes se borraba, como si no se hubiera gastado.
   - El sobre Ahorro recibe su aportacion por semana cerrada + sobrantes,
     menos rescates y menos sus propios gastos.
   ============================================================ */

export function calcularCierres({ sobres, gastos, cierresExistentes, weekStartOf, weekOf, hoy = new Date() }) {
  const todayWS = toStr(weekStartOf(hoy));
  const semanasConGastos = [...new Set(gastos.map((g) => weekOf(g.fecha)))]
    .filter((ws) => ws < todayWS)
    .sort();
  const hayAhorro = sobres.some((s) => s.es_ahorro);
  /* Por traslape y no por fecha exacta: si cambia el dia en que empieza la semana,
     las semanas viejas quedan recorridas y se volverian a cerrar todas. */
  const inicios = cierresExistentes.map((c) => fromStr(c.semana).getTime());
  const yaCerrada = (ws) => inicios.some((t) => Math.abs(fromStr(ws).getTime() - t) < 6.5 * 86400000);

  // Saldo corriente por sobre (arranca del valor en BD)
  const saldoR = {};
  for (const s of sobres) saldoR[s.id] = Number(s.saldo_acumulado) || 0;

  const nuevos = [];
  for (const ws of semanasConGastos) {
    if (yaCerrada(ws)) continue;
    const detalle = sobres
      .filter((s) => !s.es_ahorro)
      .map((s) => {
        const gastado = gastos.filter((g) => g.sobre_id === s.id && weekOf(g.fecha) === ws).reduce((a, g) => a + Number(g.monto), 0);
        const saldoInicio = saldoR[s.id];
        const neto = saldoR[s.id] + Number(s.aportacion_semanal) - gastado;
        let sobrante = 0;
        let rescate = 0;
        if (neto < 0 && !hayAhorro) {
          saldoR[s.id] = neto;      // nadie lo rescata: lo sigue debiendo el sobre
        } else if (neto < 0) {
          rescate = -neto;          // el Ahorro paga el deficit
          saldoR[s.id] = 0;
        } else if (s.tipo_cierre === "ahorro") {
          sobrante = neto;          // el sobrante pasa al Ahorro
          saldoR[s.id] = 0;
        } else {
          saldoR[s.id] = neto;      // acumula conserva su saldo positivo
        }
        return { sobre_id: s.id, nombre: s.nombre, emoji: s.emoji, aportacion: Number(s.aportacion_semanal), gastado, sobrante, rescate, tipo_cierre: s.tipo_cierre, saldo_inicio: saldoInicio };
      });
    const totalAAhorro = !hayAhorro ? 0 : detalle.reduce((a, x) => a + x.sobrante - x.rescate, 0);
    nuevos.push({ semana: ws, detalle, total_a_ahorro: totalAAhorro });
  }

  const totalAhorrado = nuevos.reduce((a, c) => a + c.total_a_ahorro, 0);

  // Saldos finales de sobres regulares (solo los que cambiaron)
  const saldosActualizados = sobres
    .filter((s) => !s.es_ahorro && saldoR[s.id] !== Number(s.saldo_acumulado))
    .map((s) => ({ sobre_id: s.id, saldo_acumulado: saldoR[s.id] }));

  // Ahorro: aportacion propia + sobrantes - rescates - gastos desde ahorro.
  // Puede quedar negativo ("me debo a mi mismo").
  let ahorroActualizado = null;
  const sobreAhorro = sobres.find((s) => s.es_ahorro);
  if (sobreAhorro && nuevos.length) {
    const ahorroAport = Number(sobreAhorro.aportacion_semanal) * nuevos.length;
    const semanasCerradas = nuevos.map((c) => c.semana);
    const gastadoDeAhorro = gastos
      .filter((g) => g.sobre_id === sobreAhorro.id && semanasCerradas.includes(weekOf(g.fecha)))
      .reduce((a, g) => a + Number(g.monto), 0);
    const netChange = ahorroAport + totalAhorrado - gastadoDeAhorro;
    if (netChange !== 0) {
      ahorroActualizado = { sobre_id: sobreAhorro.id, saldo_acumulado: Number(sobreAhorro.saldo_acumulado) + netChange };
    }
  }

  return { nuevos, saldosActualizados, ahorroActualizado, totalAhorrado };
}

/* Gasto agregado, editado o borrado en la ultima semana ya cerrada (tipico: anotar
   el sabado lo del viernes). El cierre ya habia calculado el saldo, asi que sin esto
   ese gasto no descontaba de ningun lado. Solo la ultima: los saldos de semanas mas
   viejas ya se movieron o se ajustaron a mano.
   `cambios`: [{ gasto, signo }] con +1 si entra y -1 si sale. Devuelve null si no toca. */
export function ajustarUltimoCierre({ cierres, sobres, cambios, weekOf }) {
  const cierre = cierres.reduce((a, c) => (!a || c.semana > a.semana ? c : a), null);
  if (!cierre || !Array.isArray(cierre.detalle)) return null;
  const sobreAhorro = sobres.find((s) => s.es_ahorro);
  const deltaSaldo = {};
  const mover = (id, m) => { if (m) deltaSaldo[id] = (deltaSaldo[id] || 0) + m; };
  const cerrar = (d, gastado) => {
    const neto = Number(d.saldo_inicio || 0) + Number(d.aportacion) - gastado;
    if (neto < 0) return sobreAhorro ? { fin: 0, sobrante: 0, rescate: -neto } : { fin: neto, sobrante: 0, rescate: 0 };
    return d.tipo_cierre === "ahorro" ? { fin: 0, sobrante: neto, rescate: 0 } : { fin: neto, sobrante: 0, rescate: 0 };
  };

  let detalle = cierre.detalle;
  let toco = false;
  for (const { gasto, signo } of cambios) {
    if (!gasto?.sobre_id || weekOf(gasto.fecha) !== cierre.semana) continue;
    const delta = signo * Number(gasto.monto);
    if (gasto.sobre_id === sobreAhorro?.id) { mover(sobreAhorro.id, -delta); toco = true; continue; }
    detalle = detalle.map((d) => {
      if (d.sobre_id !== gasto.sobre_id) return d;
      const antes = cerrar(d, Number(d.gastado));
      const despues = cerrar(d, Number(d.gastado) + delta);
      mover(d.sobre_id, despues.fin - antes.fin);
      if (sobreAhorro) mover(sobreAhorro.id, (despues.sobrante - despues.rescate) - (antes.sobrante - antes.rescate));
      toco = true;
      return { ...d, gastado: Number(d.gastado) + delta, sobrante: despues.sobrante, rescate: despues.rescate };
    });
  }
  if (!toco) return null;
  const total = sobreAhorro ? detalle.reduce((a, d) => a + Number(d.sobrante) - Number(d.rescate), 0) : 0;
  const saldos = sobres
    .filter((s) => deltaSaldo[s.id])
    .map((s) => ({ sobre_id: s.id, saldo_acumulado: Number(s.saldo_acumulado) + deltaSaldo[s.id] }));
  return { cierre: { ...cierre, detalle, total_a_ahorro: total }, saldos };
}
