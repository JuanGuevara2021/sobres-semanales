import { toStr, fromStr, addDays } from "./config";
import { calcEstimadoTarjeta, saldoEstado } from "./pagos";

/* ============================================================
   Logica pura de la QUINCENA (sin Supabase; `hoy` inyectable)

   Pregunta que responde: de mi sueldo de esta quincena, cuanto ya
   salio, cuanto ya esta comprometido y cuanto me va a quedar.

   Modelo de flujo de efectivo (decision 2026-11-13, ver DECISIONES.md):
   - El sueldo solo baja cuando el dinero SALE de verdad: gastos en
     efectivo, debito o transferencia, y los pagos de la tarjeta.
   - Una compra a credito NO baja el sueldo de esta quincena: saldra
     cuando se pague la tarjeta. Se informa aparte para no contarla dos
     veces (una al comprar y otra al pagar la tarjeta).
   - "Por pagar" = pagos fijos y pagos de tarjeta cuya fecha cae dentro
     de la quincena y que aun no tienen su gasto registrado.
   ============================================================ */

const soloDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const diasEnMes = (anio, mes) => new Date(anio, mes + 1, 0).getDate();
const diffDias = (a, b) => Math.round((soloDia(b) - soloDia(a)) / 86400000);
const num = (x) => Number(x) || 0;

/* Fecha del `dia` dentro del mes; si el mes no tiene ese dia (30 en febrero,
   31 en abril) usa el ultimo dia del mes. `mes` puede desbordarse (-1, 12). */
export function fechaDia(anio, mes, dia) {
  const base = new Date(anio, mes, 1);
  const y = base.getFullYear();
  const m = base.getMonth();
  return new Date(y, m, Math.min(Math.max(1, dia), diasEnMes(y, m)));
}

/* Quincena en curso: del ultimo dia de cobro (<= hoy) al dia anterior al
   siguiente cobro. dia 31 = "fin de mes". */
export function periodoQuincena(hoy = new Date(), dia1 = 15, dia2 = 30) {
  const h = soloDia(hoy);
  let dias = [...new Set([dia1, dia2].map(Number).filter((d) => d >= 1 && d <= 31))];
  if (!dias.length) dias = [15, 30];
  const candidatas = [];
  for (let dm = -1; dm <= 1; dm++) {
    for (const d of dias) candidatas.push(toStr(fechaDia(h.getFullYear(), h.getMonth() + dm, d)));
  }
  const fechas = [...new Set(candidatas)].sort().map(fromStr);
  const inicio = [...fechas].reverse().find((f) => f <= h);
  const siguiente = fechas.find((f) => f > h);
  return {
    inicio: toStr(inicio),
    fin: toStr(addDays(siguiente, -1)),
    siguienteCobro: toStr(siguiente),
    diasTotales: diffDias(inicio, siguiente),
    diaActual: diffDias(inicio, h) + 1,
    diasRestantes: diffDias(h, siguiente), // contando hoy
  };
}

/* Fechas en que cae un dia del mes dentro de [inicio, fin] */
function ocurrenciasDia(dia, inicio, fin) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const f = fechaDia(inicio.getFullYear(), inicio.getMonth() + i, dia);
    if (f >= inicio && f <= fin) out.push(f);
  }
  return out;
}

const mismoMes = (fechaStr, f) => {
  const g = fromStr(fechaStr);
  return g.getMonth() === f.getMonth() && g.getFullYear() === f.getFullYear();
};

/* Ciclo de la tarjeta que se liquida en `fechaPago`: el que cerro en el
   ultimo corte en o antes de esa fecha. */
export function cicloQueSePaga(diaCorte, fechaPago) {
  let fin = fechaDia(fechaPago.getFullYear(), fechaPago.getMonth(), diaCorte);
  if (fin > fechaPago) fin = fechaDia(fechaPago.getFullYear(), fechaPago.getMonth() - 1, diaCorte);
  const corteAnterior = fechaDia(fin.getFullYear(), fin.getMonth() - 1, diaCorte);
  return { inicio: toStr(addDays(corteAnterior, 1)), fin: toStr(fin) };
}

function estadoDe(pagado, fecha, hoy) {
  if (pagado) return "pagado";
  return fecha < hoy ? "vencido" : "pendiente";
}

/* Pagos fijos y pagos de tarjeta que caen dentro de la quincena */
export function compromisosQuincena({ pagos = [], tarjetas = [], msi = [], gastos = [], inicio, fin, hoy, weekOf, diaInicioSemana = 6 }) {
  const ini = fromStr(inicio);
  const fn = fromStr(fin);
  const h = soloDia(hoy);
  const lista = [];

  const tarjetasConPago = tarjetas.filter((t) => t.activo && t.dia_pago);
  const idsTarjetasConPago = new Set(tarjetasConPago.map((t) => t.id));

  for (const p of pagos) {
    if (!p.activo) continue;
    // el pago de una tarjeta registrada se calcula abajo, desde la tarjeta
    if (p.categoria === "tarjetas" && p.tarjeta_id && idsTarjetasConPago.has(p.tarjeta_id)) continue;

    const base = {
      tipo: "fijo", id: p.id, nombre: p.nombre, categoria: p.categoria,
      aCredito: p.medio_pago === "credito", viaSobre: !!p.destino_sobre_id, frecuencia: p.frecuencia,
    };
    const agregar = (fecha, gasto) => {
      if (p.inicia_el && toStr(fecha) < p.inicia_el) return; // aun no empieza
      lista.push({
        ...base, fecha: toStr(fecha), conSiguiente: !!p.con_siguiente_sueldo,
        monto: gasto ? num(gasto.monto) : num(p.monto_estimado),
        estado: estadoDe(!!gasto, fecha, h),
      });
    };
    const delPago = gastos.filter((g) => g.nota === p.nombre);

    if (p.frecuencia === "semanal") {
      const diaSem = p.dia_pago != null ? p.dia_pago : diaInicioSemana;
      for (let f = ini; f <= fn; f = addDays(f, 1)) {
        if (f.getDay() !== diaSem) continue;
        const semana = weekOf(toStr(f));
        agregar(f, delPago.find((g) => weekOf(g.fecha) === semana));
      }
    } else if (p.frecuencia === "quincenal") {
      const d1 = p.dia_pago || 1;
      const d2 = p.dia_pago_2 || 15;
      const medio = Math.round((d1 + d2) / 2);
      for (const f of ocurrenciasDia(d1, ini, fn)) agregar(f, delPago.find((g) => mismoMes(g.fecha, f) && fromStr(g.fecha).getDate() <= medio));
      for (const f of ocurrenciasDia(d2, ini, fn)) agregar(f, delPago.find((g) => mismoMes(g.fecha, f) && fromStr(g.fecha).getDate() > medio));
    } else {
      for (const f of ocurrenciasDia(p.dia_pago || 1, ini, fn)) agregar(f, delPago.find((g) => mismoMes(g.fecha, f)));
    }
  }

  for (const t of tarjetasConPago) {
    const notaPago = `Pago ${t.nombre}`;
    for (const f of ocurrenciasDia(t.dia_pago, ini, fn)) {
      /* Ligar el pago por tarjeta_id cuando el gasto lo trae; la nota exacta
         "Pago <tarjeta>" queda de plan B para registros viejos. Antes solo
         miraba la nota, asi que un pago bien capturado con otro texto se
         seguia viendo como pendiente.
         Se excluye lo pagado con la tarjeta misma: una disposicion de efectivo
         tambien es categoria 'tarjetas' y no es un pago. */
      const gasto = gastos.find((g) =>
        mismoMes(g.fecha, f) && g.categoria === "tarjetas" && g.medio_pago !== "credito" &&
        (g.tarjeta_id ? g.tarjeta_id === t.id : g.nota === notaPago));
      const estado = t.estado_vence === toStr(f) ? saldoEstado(t, gastos) : null;
      const pagado = estado ? estado.falta === 0 : !!gasto;
      let monto = 0;
      let detalle = null;
      if (estado) { // el estado de cuenta manda: un abono solo baja lo que falta
        monto = pagado ? estado.pagado : estado.falta;
        detalle = { estadoDeCuenta: true, abonado: pagado ? 0 : estado.pagado };
      } else if (gasto) {
        monto = num(gasto.monto);
      } else {
        const msiMes = calcEstimadoTarjeta(t, gastos, msi, pagos, false, f).total;
        let compras = 0;
        if (t.dia_corte) {
          const ciclo = cicloQueSePaga(t.dia_corte, f);
          compras = gastos
            .filter((g) => g.medio_pago === "credito" && g.tarjeta_id === t.id && g.fecha >= ciclo.inicio && g.fecha <= ciclo.fin)
            .reduce((a, g) => a + num(g.monto), 0);
        }
        monto = msiMes + compras;
        detalle = { msi: msiMes, compras };
        if (monto === 0) {
          const rec = pagos.find((p) => p.activo && p.categoria === "tarjetas" && p.tarjeta_id === t.id);
          if (rec) monto = num(rec.monto_estimado);
        }
      }
      lista.push({
        tipo: "tarjeta", id: t.id, nombre: notaPago, categoria: "tarjetas",
        aCredito: false, viaSobre: false, fecha: toStr(f), monto, detalle,
        estado: estadoDe(pagado, f, h),
      });
    }
  }

  return lista.sort((a, b) => (a.fecha === b.fecha ? a.nombre.localeCompare(b.nombre) : a.fecha < b.fecha ? -1 : 1));
}

/* ------------------------------------------------------------
   Sueldo por sueldo: cada pago le toca al sueldo que de verdad lo cubre.

   La fecha de vencimiento no basta: la renta vence el 29 y se paga con el
   sueldo del 30. Los pagos marcados con_siguiente_sueldo salen de su quincena
   y entran en la que sigue.

   El primero es el sueldo en curso y parte del dinero que hay hoy; los demas
   parten del sueldo completo. Ninguno arrastra lo que sobre del anterior.
   ------------------------------------------------------------ */
export function sueldosQuincena({ sueldo = 0, dia1 = 15, dia2 = 30, gastos = [], ingresos = [], pagos = [], tarjetas = [], msi = [], weekOf, diaInicioSemana = 6, hoy = new Date(), cuantos = 3 }) {
  const h = soloDia(hoy);
  const hoyStr = toStr(h);
  const suma = (arr) => arr.reduce((a, x) => a + num(x.monto), 0);
  const compromisosDe = (p) => compromisosQuincena({ pagos, tarjetas, msi, gastos, inicio: p.inicio, fin: p.fin, hoy, weekOf, diaInicioSemana });
  /* Un pago que se corrio al siguiente sueldo puede registrarse ya en otro mes */
  const pagadoTarde = (c) => gastos.some((g) => g.nota === c.nombre && Math.abs(diffDias(fromStr(c.fecha), fromStr(g.fecha))) <= 10);

  const actual = periodoQuincena(h, dia1, dia2);
  let anterior = compromisosDe(periodoQuincena(addDays(fromStr(actual.inicio), -1), dia1, dia2));
  let periodo = actual;
  const sueldos = [];

  for (let k = 0; k < cuantos; k++) {
    const propios = compromisosDe(periodo);
    const heredados = anterior.filter((c) => c.conSiguiente && c.estado !== "pagado" && !pagadoTarde(c));
    const porPagar = [...heredados, ...propios.filter((c) => !c.conSiguiente && c.estado !== "pagado")]
      .filter((c) => !c.aCredito) // lo que va a tarjeta sale al pagar la tarjeta
      .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

    const entradas = ingresos.filter((i) => i.fecha >= periodo.inicio && i.fecha <= periodo.fin);
    const porEntrar = entradas.filter((i) => i.fecha > hoyStr);
    const esActual = k === 0;
    const salio = esActual
      ? suma(gastos.filter((g) => g.fecha >= periodo.inicio && g.fecha <= periodo.fin && g.medio_pago !== "credito"))
      : 0;
    const enMano = num(sueldo) + suma(entradas) - suma(porEntrar) - salio;
    const apartado = suma(porPagar);
    const libre = enMano + suma(porEntrar) - apartado;
    const dias = esActual ? periodo.diasRestantes : periodo.diasTotales;

    sueldos.push({
      inicio: periodo.inicio, fin: periodo.fin, siguienteCobro: periodo.siguienteCobro,
      esActual, dias, enMano, porEntrar, apartado, libre, alDia: libre / Math.max(1, dias), pagos: porPagar,
    });
    anterior = propios;
    periodo = periodoQuincena(fromStr(periodo.siguienteCobro), dia1, dia2);
  }
  return sueldos;
}

/* En que se ha gastado: consumo real, con credito y sin pagos de deuda */
export function consumoPorCategoria(gastos = [], inicio, fin) {
  const mapa = {};
  let total = 0;
  let credito = 0;
  for (const g of gastos) {
    if (g.fecha < inicio || g.fecha > fin || g.categoria === "tarjetas") continue;
    const m = num(g.monto);
    mapa[g.categoria] = (mapa[g.categoria] || 0) + m;
    total += m;
    if (g.medio_pago === "credito") credito += m;
  }
  const categorias = Object.entries(mapa)
    .map(([categoria, monto]) => ({ categoria, monto, pct: total > 0 ? monto / total : 0 }))
    .sort((a, b) => b.monto - a.monto);
  return { total, credito, inmediato: total - credito, categorias };
}

/* Lo que se debe de prestamos: lo que entro como prestamo menos los pagos
   registrados desde entonces ("Pago prestamo ..."). */
export function deudaPrestamos(ingresos = [], gastos = []) {
  const prestamos = ingresos.filter((i) => i.tipo === "prestamo");
  if (!prestamos.length) return 0;
  const desde = prestamos.reduce((a, i) => (i.fecha < a ? i.fecha : a), prestamos[0].fecha);
  const pagado = gastos
    .filter((g) => g.fecha >= desde && g.medio_pago !== "credito" && /^pago pr[eé]stamo/i.test(g.nota || ""))
    .reduce((a, g) => a + num(g.monto), 0);
  return Math.max(0, prestamos.reduce((a, i) => a + num(i.monto), 0) - pagado);
}

/* Lo que falta gastar del plan de sobres de hoy al fin de la quincena:
   lo que queda de la semana en curso + el plan diario de los dias siguientes. */
function reservaDeSobres({ sobres, gastos, periodo, hoy, weekOf }) {
  const gastables = sobres.filter((s) => !s.es_ahorro);
  const semanal = gastables.reduce((a, s) => a + num(s.aportacion_semanal), 0);
  if (semanal <= 0 || !weekOf) return 0;
  const h = soloDia(hoy);
  const semanaHoy = weekOf(toStr(h));
  const diasSemanaRestan = 7 - diffDias(fromStr(semanaHoy), h); // contando hoy
  const dentro = Math.min(diasSemanaRestan, periodo.diasRestantes);
  const despues = periodo.diasRestantes - dentro;
  const ids = new Set(gastables.map((s) => s.id));
  const gastadoSemana = gastos
    .filter((g) => ids.has(g.sobre_id) && weekOf(g.fecha) === semanaHoy)
    .reduce((a, g) => a + num(g.monto), 0);
  const restanteSemana = Math.max(0, semanal - gastadoSemana) * (dentro / diasSemanaRestan);
  return restanteSemana + (semanal / 7) * despues;
}

/* ------------------------------------------------------------
   Proyeccion: al ritmo que llevas, con cuanto cierras la quincena.

   El ritmo se saca SOLO del gasto del dia a dia, no de los pagos fijos ni
   de las tarjetas: esos son puntuales y repetirlos cada dia inflaria el
   estimado. Lo que falta por pagar ya viene descontado en q.teQueda.
   ------------------------------------------------------------ */
export function proyeccionQuincena(q) {
  const transcurridos = Math.max(1, q.periodo.diaActual);
  const restantes = q.periodo.diasRestantes;
  const ritmo = q.salidas.diario / transcurridos;
  const porGastar = ritmo * restantes;
  return {
    transcurridos,
    restantes,
    ritmo,                                  // promedio por dia hasta hoy
    porGastar,                              // lo que gastarias si sigues igual
    estimadoFinal: q.teQueda - porGastar,   // con cuanto cierras
    // lo que PUEDES gastar al dia sin pasarte de lo que te queda
    limiteDiario: restantes > 0 ? q.teQueda / restantes : 0,
  };
}

/* ------------------------------------------------------------
   Historial: una fila por quincena, de la mas reciente hacia atras.
   `gastado` es todo (credito incluido); `salio` es solo el dinero que
   dejo el banco, que es lo que de verdad descuenta del sueldo.
   ------------------------------------------------------------ */
export function historialQuincenas({ gastos = [], ingresos = [], sueldo = 0, dia1 = 15, dia2 = 30, hoy = new Date(), limite = 6 }) {
  const base = num(sueldo);
  const mapa = new Map();
  const fila = (fechaStr) => {
    const p = periodoQuincena(fromStr(fechaStr), dia1, dia2);
    if (!mapa.has(p.inicio)) {
      mapa.set(p.inicio, { inicio: p.inicio, fin: p.fin, gastado: 0, salio: 0, aCredito: 0, pagosTarjeta: 0, extra: 0, n: 0 });
    }
    return mapa.get(p.inicio);
  };

  for (const g of gastos) {
    const f = fila(g.fecha);
    const m = num(g.monto);
    f.n++;
    f.gastado += m;
    if (g.medio_pago === "credito") f.aCredito += m;
    else f.salio += m;
    if (g.categoria === "tarjetas") f.pagosTarjeta += m;
  }
  for (const i of ingresos) fila(i.fecha).extra += num(i.monto);

  const actual = periodoQuincena(hoy, dia1, dia2).inicio;
  return [...mapa.values()]
    .map((f) => ({ ...f, disponible: base + f.extra, teQueda: base + f.extra - f.salio, actual: f.inicio === actual }))
    .sort((a, b) => (a.inicio < b.inicio ? 1 : -1))
    .slice(0, limite);
}

/* ------------------------------------------------------------
   Pronostico de las quincenas que vienen.

   Para cada una: el sueldo, menos los pagos fijos y de tarjeta que caen
   dentro, menos lo que gastarias al dia a tu ritmo historico. No inventa
   ingresos extra (un aguinaldo no se puede adivinar), asi que es el
   escenario conservador.

   El ritmo sale de los ultimos `ventanaDias` dias de gasto del dia a dia:
   ni credito (sale al pagar la tarjeta) ni pagos de tarjeta (ya van en
   los compromisos), para no contar lo mismo dos veces.
   ------------------------------------------------------------ */
export function pronosticoQuincenas({ gastos = [], pagos = [], tarjetas = [], msi = [], sueldo = 0, dia1 = 15, dia2 = 30, weekOf, diaInicioSemana = 6, hoy = new Date(), cuantas = 2, ventanaDias = 60, arrastreInicial = 0 }) {
  const base = num(sueldo);
  const h = soloDia(hoy);
  const desde = toStr(addDays(h, -ventanaDias));
  const hasta = toStr(h);

  const gastadoEnVentana = gastos
    .filter((g) => g.fecha >= desde && g.fecha <= hasta && g.medio_pago !== "credito" && g.categoria !== "tarjetas")
    .reduce((a, g) => a + num(g.monto), 0);
  const ritmoDiario = gastadoEnVentana / ventanaDias;

  const quincenas = [];
  let acumulado = num(arrastreInicial);
  let cursor = fromStr(periodoQuincena(h, dia1, dia2).siguienteCobro);
  for (let k = 0; k < cuantas; k++) {
    const p = periodoQuincena(cursor, dia1, dia2);
    const compromisos = compromisosQuincena({
      pagos, tarjetas, msi, gastos,
      inicio: p.inicio, fin: p.fin, hoy: fromStr(p.inicio), weekOf, diaInicioSemana,
    });
    // los que se cargan a la tarjeta no bajan ese sueldo: salen al pagarla
    const fijos = compromisos.filter((c) => !c.aCredito).reduce((a, c) => a + c.monto, 0);
    const variable = ritmoDiario * p.diasTotales;
    const teQuedaria = base - fijos - variable;
    /* Lo que sobra de una quincena sigue ahi el dia 15: `acumulado` encadena
       los saldos para que un mes bueno compense al siguiente. Sin esto, una
       quincena cargada con todas las tarjetas se lee como catastrofe aunque
       la anterior la cubra. */
    acumulado += teQuedaria;
    quincenas.push({
      inicio: p.inicio, fin: p.fin, dias: p.diasTotales,
      sueldo: base, fijos, variable, teQuedaria,
      arrastre: acumulado - teQuedaria,
      acumulado,
      compromisos,
    });
    cursor = addDays(fromStr(p.fin), 1);
  }
  return { ritmoDiario, ventanaDias, quincenas, total: acumulado };
}

export function calcularQuincena({ sueldo, dia1 = 15, dia2 = 30, gastos = [], ingresos = [], pagos = [], tarjetas = [], msi = [], sobres = [], weekOf, diaInicioSemana = 6, hoy = new Date() }) {
  const sueldoBase = num(sueldo);
  const periodo = periodoQuincena(hoy, dia1, dia2);
  const delPeriodo = gastos.filter((g) => g.fecha >= periodo.inicio && g.fecha <= periodo.fin);

  /* Dinero que ENTRA aparte del sueldo: aguinaldo, un prestamo, un reembolso.
     Sin esto el "te queda" miente cada vez que no todo viene de la nomina. */
  const ingresosDelPeriodo = ingresos
    .filter((i) => i.fecha >= periodo.inicio && i.fecha <= periodo.fin)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const extra = ingresosDelPeriodo.reduce((a, i) => a + num(i.monto), 0);
  const total = sueldoBase + extra;

  // --- lo que ya salio (y lo cargado a credito, que no sale de este sueldo) ---
  const nombresPagos = new Set(pagos.map((p) => p.nombre));
  const salidas = { fijos: 0, tarjetas: 0, diario: 0, total: 0 };
  const porCategoria = {};
  let aCredito = 0;
  for (const g of delPeriodo) {
    const m = num(g.monto);
    if (g.medio_pago === "credito") { aCredito += m; continue; }
    if (g.categoria === "tarjetas") salidas.tarjetas += m;
    else if (g.nota && nombresPagos.has(g.nota)) salidas.fijos += m;
    else { salidas.diario += m; porCategoria[g.categoria] = (porCategoria[g.categoria] || 0) + m; }
    salidas.total += m;
  }
  const diarioPorCategoria = Object.entries(porCategoria)
    .map(([categoria, monto]) => ({ categoria, monto }))
    .sort((a, b) => b.monto - a.monto);

  // --- lo comprometido ---
  const compromisos = compromisosQuincena({ pagos, tarjetas, msi, gastos, inicio: periodo.inicio, fin: periodo.fin, hoy, weekOf, diaInicioSemana });
  const pendientes = compromisos.filter((c) => c.estado !== "pagado");
  const suma = (arr) => arr.reduce((a, c) => a + c.monto, 0);
  const porPagar = {
    fijos: suma(pendientes.filter((c) => c.tipo === "fijo" && !c.aCredito)),
    tarjetas: suma(pendientes.filter((c) => c.tipo === "tarjeta")),
    aCredito: suma(pendientes.filter((c) => c.aCredito)), // se cargara a la tarjeta, no a este sueldo
  };
  porPagar.total = porPagar.fijos + porPagar.tarjetas;

  // --- lo que queda ---
  const disponibleHoy = total - salidas.total;
  const teQueda = disponibleHoy - porPagar.total;
  // los fijos pendientes que salen de un sobre ya estan contados en "por pagar"
  const fijosViaSobre = suma(pendientes.filter((c) => c.tipo === "fijo" && !c.aCredito && c.viaSobre));
  const reservaSobres = Math.max(0, reservaDeSobres({ sobres, gastos, periodo, hoy, weekOf }) - fijosViaSobre);
  const libre = teQueda - reservaSobres;

  const pct = (m) => (total > 0 ? m / total : 0);
  const partes = [
    { clave: "fijos_pagados", etiqueta: "Pagos fijos ya pagados", monto: salidas.fijos, grupo: "salio" },
    { clave: "tarjetas_pagadas", etiqueta: "Tarjetas ya pagadas", monto: salidas.tarjetas, grupo: "salio" },
    { clave: "diario", etiqueta: "Gastos del día a día", monto: salidas.diario, grupo: "salio" },
    { clave: "fijos_por_pagar", etiqueta: "Pagos fijos por pagar", monto: porPagar.fijos, grupo: "comprometido" },
    { clave: "tarjetas_por_pagar", etiqueta: "Tarjetas por pagar", monto: porPagar.tarjetas, grupo: "comprometido" },
    { clave: "sobres", etiqueta: "Reservado para tus sobres", monto: reservaSobres, grupo: "plan" },
    { clave: "libre", etiqueta: "Libre", monto: Math.max(0, libre), grupo: "libre" },
  ].filter((p) => p.monto > 0.005).map((p) => ({ ...p, pct: pct(p.monto) }));

  return {
    periodo,
    sueldo: sueldoBase,          // solo la nomina
    extra,                       // aguinaldo, prestamos, reembolsos
    ingresos: ingresosDelPeriodo,
    disponible: total,           // sueldo + extra: el pastel real de la quincena
    salidas, aCredito, diarioPorCategoria,
    /* Todo lo que gastaste, credito incluido. No es flujo de efectivo (lo de
       credito sale al pagar la tarjeta) pero responde "cuanto gaste de verdad". */
    gastoTotal: salidas.total + aCredito,
    compromisos: compromisos.map((c) => ({ ...c, pct: pct(c.monto) })),
    porPagar, disponibleHoy, teQueda, reservaSobres, libre, partes,
  };
}
