import { useState } from "react";
import { useCuenta } from "../contexts/CuentaContext";
import { fromStr, toStr, MESES } from "../lib/config";
import { proyeccionQuincena } from "../lib/quincena";

/* ============================================================
   Quincena: cuanto queda del sueldo, ya descontados los gastos
   que salieron y los pagos fijos / tarjetas que faltan.
   Los numeros vienen de calcularQuincena (lib/quincena.js);
   aqui solo se pintan.
   ============================================================ */

const COLOR = {
  fijos_pagados: "var(--ink)",
  tarjetas_pagadas: "color-mix(in srgb, var(--ink) 60%, var(--red))",
  diario: "var(--ink-soft)",
  fijos_por_pagar: "var(--amber)",
  tarjetas_por_pagar: "var(--red)",
  sobres: "color-mix(in srgb, var(--green) 40%, var(--card))",
  libre: "var(--green)",
};

const PRESETS_COBRO = [
  { label: "15 y 30", dias: [15, 30] },
  { label: "15 y fin de mes", dias: [15, 31] },
  { label: "1 y 16", dias: [1, 16] },
];

const pctTxt = (p) => (p > 0 && p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

function rango(inicio, fin) {
  const a = fromStr(inicio);
  const b = fromStr(fin);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${MESES[b.getMonth()]}`
    : `${a.getDate()} ${MESES[a.getMonth()]} – ${b.getDate()} ${MESES[b.getMonth()]}`;
}

const cobroTxt = (dias) => (dias === 0 ? "Cobras hoy" : dias === 1 ? "Cobras mañana" : `Cobras en ${dias} días`);

/* Barra apilada: cada pedazo del sueldo con su color. Si lo comprometido
   rebasa el sueldo, la barra se escala para que quepa todo. */
function Barra({ partes, sueldo, alto = 10 }) {
  const total = Math.max(sueldo, partes.reduce((a, p) => a + p.monto, 0)) || 1;
  return (
    <div className="flex rounded-full overflow-hidden" style={{ height: alto, background: "var(--line)", gap: 1 }}>
      {partes.map((p) => (
        <div key={p.clave} style={{ width: `${(p.monto / total) * 100}%`, background: COLOR[p.clave] }} />
      ))}
    </div>
  );
}

/* Una quincena en una barra: lo que ya salio, lo que esta comprometido y lo
   que sigue siendo tuyo (verde). Solo tres pedazos a proposito — con mas, la
   barra deja de leerse.

   La barra se escala al mayor entre tu dinero y lo que debes. Cuando lo que
   debes se pasa, no hay verde y una marca oscura senala donde se te acabo el
   dinero: asi el desborde se ve en vez de esconderse. */
function BarraQuincena({ etiqueta, disponible, salio, comprometido, queda, futuro, actual }) {
  const { money } = useCuenta();
  const tope = Math.max(disponible, salio + comprometido) || 1;
  const ancho = (v) => `${Math.max(0, (v / tope) * 100)}%`;
  const falta = queda < 0;
  return (
    <div style={{ opacity: futuro ? 0.75 : 1 }}>
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <span className="text-sm min-w-0 truncate" style={{ color: "var(--ink)", fontWeight: actual ? 700 : 400 }}>
          {etiqueta}
          {actual && <span className="text-[11px] font-normal" style={{ color: "var(--ink-soft)" }}> · en curso</span>}
          {futuro && <span className="text-[11px] font-normal" style={{ color: "var(--ink-soft)" }}> · estimado</span>}
        </span>
        <span className="num text-sm font-bold shrink-0" style={{ color: falta ? "var(--red)" : "var(--green)" }}>
          {money(Math.round(queda))}
        </span>
      </div>
      <div className="relative flex rounded-full overflow-hidden" style={{ height: 12, background: "var(--line)", gap: 2 }}>
        {salio > 0 && <div style={{ width: ancho(salio), background: "var(--ink-soft)" }} />}
        {comprometido > 0 && <div style={{ width: ancho(comprometido), background: "var(--amber)" }} />}
        {queda > 0 && <div style={{ width: ancho(queda), background: "var(--green)" }} />}
        {falta && (
          <div className="absolute top-0 bottom-0" aria-hidden="true"
            style={{ left: `${(disponible / tope) * 100}%`, width: 2, background: "var(--ink)" }} />
        )}
      </div>
      {falta && (
        <div className="text-[11px] mt-1" style={{ color: "var(--red)" }}>
          Te faltan {money(Math.round(-queda))}. La marca es hasta dónde alcanza tu dinero.
        </div>
      )}
    </div>
  );
}

/* ---------- Tarjeta compacta (va en la pestaña Semana) ---------- */
export function QuincenaCard({ q, onAbrir }) {
  const { money } = useCuenta();
  return (
    <button onClick={onAbrir} className="sobre-card w-full text-left p-4 mb-3 block">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs font-bold" style={{ color: "var(--ink)" }}>💵 Quincena · {rango(q.periodo.inicio, q.periodo.fin)}</span>
        <span className="text-[11px] font-semibold shrink-0" style={{ color: "var(--ink-soft)" }}>{cobroTxt(q.periodo.diasRestantes)}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-xs" style={{ color: "var(--ink-soft)" }}>Te va a quedar</div>
          <div className="num text-2xl font-bold" style={{ color: q.teQueda < 0 ? "var(--red)" : "var(--ink)" }}>{money(Math.round(q.teQueda))}</div>
        </div>
        <div className="text-[11px] text-right pb-1" style={{ color: "var(--ink-soft)" }}>
          de {money(q.disponible)}
        </div>
      </div>
      <div className="mt-2"><Barra partes={q.partes} sueldo={q.disponible} alto={8} /></div>
      <div className="flex items-center justify-between gap-2 mt-2 text-[11px]" style={{ color: "var(--ink-soft)" }}>
        <span>Ya salió <span className="num font-semibold">{money(Math.round(q.salidas.total))}</span></span>
        <span>Por pagar <span className="num font-semibold">{money(Math.round(q.porPagar.total))}</span></span>
        <span className="font-bold" style={{ color: "var(--green)" }}>Ver detalle ›</span>
      </div>
    </button>
  );
}

/* ---------- Invitacion a configurar (cuando aun no hay sueldo) ---------- */
export function QuincenaInvitacion({ onConfigurar, onOcultar }) {
  return (
    <div className="rounded-2xl px-4 py-3 mb-3" style={{ border: "1.5px dashed var(--line)", background: "color-mix(in srgb, var(--card) 60%, transparent)" }}>
      <div className="flex items-start gap-2">
        <span className="text-lg">💵</span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold" style={{ color: "var(--ink)" }}>¿Cuánto te queda de la quincena?</div>
          <div className="text-xs" style={{ color: "var(--ink-soft)" }}>Pon tu sueldo y la app le descuenta tus pagos fijos y tarjetas.</div>
        </div>
        <button onClick={onOcultar} aria-label="Ocultar" className="text-sm px-1 -mt-0.5 shrink-0" style={{ color: "var(--ink-soft)" }}>✕</button>
      </div>
      <button onClick={onConfigurar} className="w-full text-xs font-bold py-2 mt-2.5 md3-btn-tonal">Poner mi sueldo</button>
    </div>
  );
}

const TIPO_INGRESO = {
  extra: "Ingreso extra",
  prestamo: "Préstamo",
  reembolso: "Reembolso",
};

const ESTADO = {
  pagado: { txt: "Pagado", color: "var(--green)" },
  pendiente: { txt: "Pendiente", color: "var(--amber)" },
  vencido: { txt: "Sin pagar", color: "var(--red)" },
};

function Renglon({ etiqueta, monto, signo = "", fuerte = false, color }) {
  const { money } = useCuenta();
  return (
    <div className="flex items-baseline justify-between py-1">
      <span className={fuerte ? "text-sm font-bold" : "text-sm"} style={{ color: fuerte ? "var(--ink)" : "var(--ink-soft)" }}>{etiqueta}</span>
      <span className={`num ${fuerte ? "text-xl font-bold" : "text-sm font-semibold"}`} style={{ color: color || "var(--ink)" }}>{signo}{money(Math.round(monto))}</span>
    </div>
  );
}

/* ---------- Form para registrar dinero que entro ---------- */
function IngresoForm({ onGuardar, onCerrar, hoy }) {
  const [monto, setMonto] = useState("");
  const [concepto, setConcepto] = useState("");
  const [tipo, setTipo] = useState("extra");
  const [fecha, setFecha] = useState(hoy);
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    const m = parseFloat(monto);
    if (isNaN(m) || m <= 0) return setMsg("Pon un monto mayor a cero.");
    if (!concepto.trim()) return setMsg("Dile de qué fue.");
    setGuardando(true);
    try {
      await onGuardar({ fecha, monto: m, concepto: concepto.trim(), tipo });
      onCerrar();
    } catch (err) {
      setMsg(err.message || "No se pudo guardar.");
      setGuardando(false);
    }
  };

  return (
    <div className="sobre-card p-4 mt-2">
      <div className="flex gap-1.5 mb-3">
        {Object.entries(TIPO_INGRESO).map(([v, l]) => (
          <button key={v} onClick={() => setTipo(v)}
            className="text-xs font-semibold py-1.5 px-2.5 rounded-xl flex-1"
            style={tipo === v
              ? { background: "var(--green)", color: "#fff" }
              : { background: "var(--paper)", color: "var(--ink)", border: "1px solid var(--line)" }}>
            {l}
          </button>
        ))}
      </div>
      <input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="¿De qué fue? (aguinaldo, me prestaron…)"
        className="w-full text-sm rounded-xl px-3 py-2.5 mb-2"
        style={{ background: "var(--paper)", border: "1px solid var(--line)", color: "var(--ink)" }} />
      <div className="flex gap-2 mb-2">
        <input value={monto} onChange={(e) => setMonto(e.target.value)} type="number" inputMode="decimal" placeholder="Monto"
          className="num flex-1 min-w-0 text-sm rounded-xl px-3 py-2.5"
          style={{ background: "var(--paper)", border: "1px solid var(--line)", color: "var(--ink)" }} />
        <input value={fecha} onChange={(e) => setFecha(e.target.value)} type="date"
          className="num text-sm rounded-xl px-3 py-2.5"
          style={{ background: "var(--paper)", border: "1px solid var(--line)", color: "var(--ink)" }} />
      </div>
      {msg && <div className="text-xs mb-2" style={{ color: "var(--red)" }}>{msg}</div>}
      <div className="flex gap-2">
        <button onClick={guardar} disabled={guardando} className="flex-1 text-xs font-bold py-2.5 md3-btn-tonal"
          style={{ background: "var(--green)", color: "#fff", opacity: guardando ? 0.6 : 1 }}>
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <button onClick={onCerrar} className="text-xs font-semibold py-2.5 px-4" style={{ color: "var(--ink-soft)" }}>Cancelar</button>
      </div>
    </div>
  );
}

/* ---------- Detalle a pantalla completa ---------- */
export function QuincenaDetalle({ q, onClose, onConfigurar, onAddIngreso, onDeleteIngreso, historial = [], pronostico = null }) {
  const [agregando, setAgregando] = useState(false);
  const proy = proyeccionQuincena(q);

  /* Una sola serie: las quincenas pasadas (mas vieja primero) seguidas de
     las que vienen. El futuro se pinta translucido para que no se lea como
     dato cerrado. */
  const serie = [
    ...[...historial].reverse().map((h) => (h.actual
      /* la quincena en curso tiene ademas lo que falta por pagar, que las
         cerradas ya no tienen: esos numeros salen de q, no del historial */
      ? { etiqueta: rango(h.inicio, h.fin), disponible: q.disponible, salio: q.salidas.total,
          comprometido: q.porPagar.total, queda: q.teQueda, actual: true, futuro: false }
      : { etiqueta: rango(h.inicio, h.fin), disponible: h.disponible, salio: h.salio,
          comprometido: 0, queda: h.teQueda, actual: false, futuro: false })),
    ...(pronostico?.quincenas || []).map((f) => ({
      etiqueta: rango(f.inicio, f.fin),
      disponible: f.sueldo,
      salio: 0,
      comprometido: f.fijos + f.variable,
      queda: f.teQuedaria,
      actual: false,
      futuro: true,
    })),
  ];
  const { money, fmtDia, catLabel, catColor } = useCuenta();
  const { periodo } = q;
  const usado = q.disponible > 0 ? (q.salidas.total + q.porPagar.total) / q.disponible : 0;
  // puede pasar de 1: se puede deber mas de lo que se tiene
  const comprometidoPct = q.disponible > 0 ? (q.salidas.total + q.porPagar.total + q.reservaSobres) / q.disponible : 0;
  const titulo = "text-xs font-bold mb-2 mt-5";
  const tituloStyle = { color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.05em" };

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto" style={{ background: "var(--paper)" }}>
      <div className="max-w-md mx-auto px-4 pt-5 pb-10">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-extrabold" style={{ color: "var(--ink)" }}>Tu quincena</h2>
          <button className="text-sm px-2 py-1 font-semibold" style={{ color: "var(--ink-soft)" }} onClick={onClose}>Cerrar</button>
        </div>
        <p className="text-xs mb-4" style={{ color: "var(--ink-soft)" }}>
          {rango(periodo.inicio, periodo.fin)} · día {periodo.diaActual} de {periodo.diasTotales} · {cobroTxt(periodo.diasRestantes).toLowerCase()}
        </p>

        {/* Resumen: la cuenta completa, de arriba hacia abajo */}
        <div className="sobre-card p-4">
          <Renglon etiqueta="Tu sueldo" monto={q.sueldo} />
          {q.extra > 0 && <Renglon etiqueta="Entró aparte" monto={q.extra} signo="+ " color="var(--green)" />}
          <Renglon etiqueta="Ya salió" monto={q.salidas.total} signo="− " />
          <Renglon etiqueta="Por pagar esta quincena" monto={q.porPagar.total} signo="− " />
          <div className="my-1" style={{ borderTop: "1px solid var(--line)" }} />
          <Renglon etiqueta="Te va a quedar" monto={q.teQueda} fuerte color={q.teQueda < 0 ? "var(--red)" : "var(--green)"} />
          {q.reservaSobres > 0 && (
            <>
              <Renglon etiqueta="Reservado para tus sobres" monto={q.reservaSobres} signo="− " />
              <Renglon etiqueta="Libre de verdad" monto={q.libre} color={q.libre < 0 ? "var(--red)" : "var(--ink)"} />
            </>
          )}
          <div className="text-xs mt-2 rounded-xl px-3 py-2" style={{ background: "var(--paper)", color: "var(--ink-soft)" }}>
            {q.teQueda < 0
              ? `Con lo que falta por pagar, esta quincena te faltan ${money(Math.round(-q.teQueda))}.`
              : `De cada $100 de tu sueldo, $${Math.round(usado * 100)} ya salieron o están apartados para pagos.`}
          </div>
        </div>

        {/* Historial + pronostico, en una sola grafica */}
        {serie.length > 1 && (
          <>
            <p className={titulo} style={tituloStyle}>Quincena por quincena</p>
            <div className="sobre-card p-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-[11px]" style={{ color: "var(--ink-soft)" }}>
                <span><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1 align-[-1px]" style={{ background: "var(--ink-soft)" }} />Ya salió</span>
                <span><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1 align-[-1px]" style={{ background: "var(--amber)" }} />Comprometido</span>
                <span><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1 align-[-1px]" style={{ background: "var(--green)" }} />Te queda</span>
              </div>
              <div className="space-y-3">
                {serie.map((s) => <BarraQuincena key={s.etiqueta} {...s} />)}
              </div>
              <div className="text-[11px] mt-3 pt-2" style={{ color: "var(--ink-soft)", borderTop: "1px solid var(--line)" }}>
                Las quincenas marcadas «estimado» son pronóstico: sueldo menos tus pagos fijos y tu ritmo de gasto. No cuentan ingresos extra.
              </div>
            </div>
          </>
        )}

        {/* Detalle de las quincenas que vienen */}
        {pronostico?.quincenas?.length > 0 && (
          <>
            <p className={titulo} style={tituloStyle}>Las que vienen</p>
            <div className="space-y-2">
              {pronostico.quincenas.map((f) => (
                <div key={f.inicio} className="rounded-xl px-3 py-3" style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{rango(f.inicio, f.fin)}</span>
                    <span className="num text-lg font-bold" style={{ color: f.teQuedaria < 0 ? "var(--red)" : "var(--green)" }}>
                      {money(Math.round(f.teQuedaria))}
                    </span>
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: "var(--ink-soft)" }}>
                    Sueldo <span className="num">{money(f.sueldo)}</span> · pagos fijos <span className="num">{money(Math.round(f.fijos))}</span> ·
                    gasto estimado <span className="num">{money(Math.round(f.variable))}</span>
                  </div>
                  {f.arrastre !== 0 && (
                    <div className="text-[11px] mt-1.5 pt-1.5 flex items-baseline justify-between gap-2" style={{ borderTop: "1px dashed var(--line)" }}>
                      <span style={{ color: "var(--ink-soft)" }}>
                        {f.arrastre > 0 ? "Con lo que traes de la anterior" : "Arrastrando el hueco de la anterior"}
                      </span>
                      <span className="num font-bold" style={{ color: f.acumulado < 0 ? "var(--red)" : "var(--green)" }}>
                        {money(Math.round(f.acumulado))}
                      </span>
                    </div>
                  )}
                </div>
              ))}
              {pronostico.quincenas.length > 1 && (
                <div className="rounded-xl px-3 py-3" style={{ background: pronostico.total < 0 ? "color-mix(in srgb, var(--red) 12%, var(--card))" : "color-mix(in srgb, var(--green) 12%, var(--card))", border: "1px solid var(--line)" }}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold" style={{ color: "var(--ink)" }}>Las {pronostico.quincenas.length} juntas</span>
                    <span className="num text-lg font-bold" style={{ color: pronostico.total < 0 ? "var(--red)" : "var(--green)" }}>
                      {money(Math.round(pronostico.total))}
                    </span>
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: "var(--ink-soft)" }}>
                    Lo que sobra de una quincena sigue ahí para la siguiente. Este es el número que importa si piensas por mes, no por quincena.
                  </div>
                </div>
              )}
              <div className="text-[11px]" style={{ color: "var(--ink-soft)" }}>
                El gasto estimado sale de tu ritmo de los últimos {pronostico.ventanaDias} días: <span className="num">{money(Math.round(pronostico.ritmoDiario))}</span> al día.
              </div>
            </div>
          </>
        )}

        {/* A donde se va el sueldo */}
        <p className={titulo} style={tituloStyle}>A dónde se va tu sueldo</p>
        <div className="sobre-card p-4">
          {comprometidoPct > 1.01 && (
            <div className="text-xs mb-3 rounded-xl px-3 py-2" style={{ background: "color-mix(in srgb, var(--red) 12%, var(--card))", color: "var(--ink)" }}>
              Entre lo que ya salió y lo que falta pagar, tienes comprometido el{" "}
              <b>{Math.round(comprometidoPct * 100)}%</b> de tu dinero. Por eso los porcentajes de abajo pasan de 100.
            </div>
          )}
          <Barra partes={q.partes} sueldo={q.disponible} alto={14} />
          <div className="mt-3 space-y-2">
            {q.partes.map((p) => (
              <div key={p.clave} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLOR[p.clave] }} />
                <span className="text-sm flex-1 min-w-0 truncate" style={{ color: "var(--ink)" }}>{p.etiqueta}</span>
                <span className="num text-sm font-semibold" style={{ color: "var(--ink)" }}>{money(Math.round(p.monto))}</span>
                <span className="num text-xs w-9 text-right" style={{ color: "var(--ink-soft)" }}>{pctTxt(p.pct)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Gasto del dia a dia por categoria */}
        {q.diarioPorCategoria.length > 0 && (
          <>
            <p className={titulo} style={tituloStyle}>Gastos del día a día</p>
            <div className="sobre-card p-4 space-y-2">
              {q.diarioPorCategoria.map((d) => (
                <div key={d.categoria} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: catColor[d.categoria] || "var(--ink-soft)" }} />
                  <span className="text-sm flex-1 min-w-0 truncate" style={{ color: "var(--ink)" }}>{catLabel[d.categoria] || d.categoria}</span>
                  <span className="num text-sm font-semibold" style={{ color: "var(--ink)" }}>{money(Math.round(d.monto))}</span>
                  <span className="num text-xs w-9 text-right" style={{ color: "var(--ink-soft)" }}>{pctTxt(q.disponible > 0 ? d.monto / q.disponible : 0)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {(q.aCredito > 0 || q.porPagar.aCredito > 0) && (
          <div className="text-xs rounded-xl px-3 py-2.5 mt-4" style={{ background: "color-mix(in srgb, var(--amber) 14%, var(--card))", color: "var(--ink)" }}>
            💳 {q.aCredito > 0 && <>Gastaste <span className="num font-bold">{money(Math.round(q.gastoTotal))}</span> en total, de los cuales <span className="num font-bold">{money(Math.round(q.aCredito))}</span> fueron a crédito. </>}
            {q.porPagar.aCredito > 0 && <>Faltan <span className="num font-bold">{money(Math.round(q.porPagar.aCredito))}</span> de pagos fijos que se cobran a la tarjeta. </>}
            Eso no baja este sueldo: sale cuando pagues la tarjeta.
          </div>
        )}

        {/* Al ritmo que vas: con cuanto cierras */}
        {proy.restantes > 0 && (
          <>
            <p className={titulo} style={tituloStyle}>Si sigues a este ritmo</p>
            <div className="sobre-card p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm" style={{ color: "var(--ink-soft)" }}>Cierras la quincena con</span>
                <span className="num text-2xl font-bold" style={{ color: proy.estimadoFinal < 0 ? "var(--red)" : "var(--green)" }}>
                  {money(Math.round(proy.estimadoFinal))}
                </span>
              </div>
              <div className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                Llevas <span className="num font-semibold">{money(Math.round(proy.ritmo))}</span> al día en {proy.transcurridos} {proy.transcurridos === 1 ? "día" : "días"};
                a ese paso te faltan <span className="num font-semibold">{money(Math.round(proy.porGastar))}</span> por gastar en los {proy.restantes} que quedan.
              </div>
              <div className="my-2.5" style={{ borderTop: "1px solid var(--line)" }} />
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold" style={{ color: "var(--ink)" }}>Puedes gastar al día</span>
                <span className="num text-lg font-bold" style={{ color: proy.limiteDiario < 0 ? "var(--red)" : "var(--ink)" }}>
                  {money(Math.round(proy.limiteDiario))}
                </span>
              </div>
              <div className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                {proy.limiteDiario < 0
                  ? "Ya no queda para repartir: lo comprometido rebasa tu dinero."
                  : proy.ritmo > proy.limiteDiario
                    ? `Vas gastando ${money(Math.round(proy.ritmo - proy.limiteDiario))} más al día de lo que te alcanza.`
                    : "Vas dentro de lo que te alcanza."}
              </div>
            </div>
          </>
        )}

        {/* Pagos fijos y tarjetas de la quincena */}
        <p className={titulo} style={tituloStyle}>Pagos de esta quincena</p>
        {q.compromisos.length === 0 && (
          <div className="text-sm rounded-xl px-3 py-3" style={{ background: "var(--card)", color: "var(--ink-soft)", border: "1px solid var(--line)" }}>
            No hay pagos fijos ni de tarjeta con fecha en esta quincena. Agrégalos en la pestaña Pagos.
          </div>
        )}
        <div className="space-y-2">
          {q.compromisos.map((c) => {
            const est = ESTADO[c.estado];
            return (
              <div key={`${c.tipo}-${c.id}-${c.fecha}`} className="rounded-xl px-3 py-2.5" style={{ background: "var(--card)", border: "1px solid var(--line)", opacity: c.estado === "pagado" ? 0.7 : 1 }}>
                <div className="flex items-center gap-2">
                  <span className="text-base shrink-0">{c.tipo === "tarjeta" ? "💳" : "🔔"}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate" style={{ color: "var(--ink)" }}>{c.nombre}</div>
                    <div className="text-[11px]" style={{ color: "var(--ink-soft)" }}>
                      {fmtDia(c.fecha)}
                      {c.aCredito ? " · se carga a tu tarjeta" : c.monto > 0 ? ` · ${pctTxt(c.pct)} de tu sueldo` : ""}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="num text-sm font-bold" style={{ color: "var(--ink)" }}>{money(Math.round(c.monto))}</div>
                    <div className="text-[10px] font-bold" style={{ color: est.color }}>{est.txt}</div>
                  </div>
                </div>
                {c.detalle && c.estado !== "pagado" && (c.detalle.msi > 0 || c.detalle.compras > 0) && (
                  <div className="text-[11px] mt-1 pl-7" style={{ color: "var(--ink-soft)" }}>
                    Estimado: meses sin intereses {money(Math.round(c.detalle.msi))} + compras del corte {money(Math.round(c.detalle.compras))}
                  </div>
                )}
                {c.tipo === "tarjeta" && c.estado !== "pagado" && c.monto === 0 && (
                  <div className="text-[11px] mt-1 pl-7" style={{ color: "var(--ink-soft)" }}>
                    Sin compras registradas para este corte.
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Dinero que entro aparte del sueldo */}
        <div className="flex items-baseline justify-between gap-2 mt-5 mb-2">
          <p className="text-xs font-bold" style={tituloStyle}>Entró aparte del sueldo</p>
          {onAddIngreso && !agregando && (
            <button onClick={() => setAgregando(true)} className="text-xs font-bold" style={{ color: "var(--green)" }}>+ Agregar</button>
          )}
        </div>
        {q.ingresos.length === 0 && !agregando && (
          <div className="text-sm rounded-xl px-3 py-3" style={{ background: "var(--card)", color: "var(--ink-soft)", border: "1px solid var(--line)" }}>
            Nada aparte del sueldo. Si te cayó un aguinaldo, te prestaron o te reembolsaron algo, agrégalo aquí para que el número de arriba sea real.
          </div>
        )}
        {q.ingresos.length > 0 && (
          <div className="sobre-card p-4 space-y-2.5">
            {q.ingresos.map((i) => (
              <div key={i.id} className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm truncate" style={{ color: "var(--ink)" }}>{i.concepto}</div>
                  <div className="text-[11px]" style={{ color: "var(--ink-soft)" }}>{fmtDia(i.fecha)} · {TIPO_INGRESO[i.tipo] || i.tipo}</div>
                </div>
                <div className="flex items-baseline gap-2 shrink-0">
                  <span className="num text-sm font-bold" style={{ color: "var(--green)" }}>+ {money(Math.round(i.monto))}</span>
                  {onDeleteIngreso && (
                    <button onClick={() => onDeleteIngreso(i.id)} aria-label={`Borrar ${i.concepto}`}
                      className="text-xs px-1" style={{ color: "var(--ink-soft)" }}>✕</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {agregando && onAddIngreso && (
          <IngresoForm onGuardar={onAddIngreso} onCerrar={() => setAgregando(false)} hoy={toStr(new Date())} />
        )}

        {/* Historial en numeros */}
        {historial.length > 1 && (
          <>
            <p className={titulo} style={tituloStyle}>Quincenas anteriores</p>
            <div className="sobre-card p-4 space-y-2">
              {historial.map((h) => (
                <div key={h.inicio} className="flex items-baseline justify-between gap-2">
                  <span className="text-sm min-w-0 truncate" style={{ color: "var(--ink)", fontWeight: h.actual ? 700 : 400 }}>
                    {rango(h.inicio, h.fin)}{h.actual ? " · en curso" : ""}
                  </span>
                  <span className="text-[11px] shrink-0" style={{ color: "var(--ink-soft)" }}>
                    gastó <span className="num">{money(Math.round(h.gastado))}</span>
                  </span>
                  <span className="num text-sm font-bold shrink-0 w-20 text-right" style={{ color: h.teQueda < 0 ? "var(--red)" : "var(--green)" }}>
                    {money(Math.round(h.teQueda))}
                  </span>
                </div>
              ))}
              <div className="text-[11px] pt-1" style={{ color: "var(--ink-soft)" }}>
                El monto de la derecha es lo que te quedó: sueldo más lo que entró, menos lo que salió del banco.
                "Gastó" incluye lo de crédito, que sale después.
              </div>
            </div>
          </>
        )}

        <p className="text-[11px] mt-4 leading-relaxed" style={{ color: "var(--ink-soft)" }}>
          Cómo se calcula: «Ya salió» suma lo que pagaste en efectivo, débito o transferencia desde el día de cobro.
          «Por pagar» son tus pagos fijos y tarjetas con fecha en esta quincena que aún no registras.
          «Reservado para tus sobres» es lo que te falta gastar de tu plan semanal de aquí al siguiente cobro.
        </p>

        <button onClick={onConfigurar} className="w-full py-3 font-bold text-sm mt-5 md3-btn-tonal">
          Cambiar sueldo o días de cobro
        </button>
      </div>
    </div>
  );
}

/* ---------- Formulario: sueldo y dias de cobro ---------- */
export function QuincenaConfig({ cfg, onSave, onClose }) {
  const [sueldo, setSueldo] = useState(cfg?.sueldo ? String(cfg.sueldo) : "");
  const diasIni = cfg ? [cfg.dia1, cfg.dia2] : [15, 30];
  const esPreset = PRESETS_COBRO.some((p) => p.dias[0] === diasIni[0] && p.dias[1] === diasIni[1]);
  const [otros, setOtros] = useState(!esPreset);
  const [dia1, setDia1] = useState(String(diasIni[0]));
  const [dia2, setDia2] = useState(String(diasIni[1]));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const guardar = async (valor) => {
    setGuardando(true); setError("");
    try { await onSave(valor); onClose(); }
    catch (err) { setError(err.message || "Error al guardar."); setGuardando(false); }
  };

  const submit = () => {
    const s = parseFloat(sueldo);
    if (!s || s <= 0) return setError("Pon cuánto recibes cada quincena.");
    const d1 = parseInt(dia1, 10);
    const d2 = parseInt(dia2, 10);
    if (![d1, d2].every((d) => d >= 1 && d <= 31)) return setError("Los días de cobro van del 1 al 31.");
    guardar({ sueldo: s, dia1: Math.min(d1, d2), dia2: Math.max(d1, d2) });
  };

  const chipOn = { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" };
  const inputStyle = { border: "1px solid var(--line)", color: "var(--ink)", background: "var(--paper)" };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md3-sheet-backdrop" onClick={onClose}>
      <div className="w-full max-w-md p-4 pb-6 overflow-y-auto md3-sheet" style={{ background: "var(--card)", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="md3-drag-handle" />
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold" style={{ color: "var(--ink)" }}>Tu sueldo</h2>
          <button className="text-sm px-2 py-1" style={{ color: "var(--ink-soft)" }} onClick={onClose}>Cerrar</button>
        </div>

        <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-soft)" }}>¿Cuánto recibes cada quincena?</label>
        <input type="number" inputMode="decimal" placeholder="0" value={sueldo} onChange={(e) => setSueldo(e.target.value)}
          className="w-full num text-2xl font-semibold rounded-xl px-3 py-2 mb-1 outline-none" style={inputStyle} />
        <p className="text-[11px] mb-3" style={{ color: "var(--ink-soft)" }}>Lo que te llega ya libre, después de impuestos.</p>

        <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-soft)" }}>¿Qué días cobras?</label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {PRESETS_COBRO.map((p) => (
            <button key={p.label} className="chip" onClick={() => { setOtros(false); setDia1(String(p.dias[0])); setDia2(String(p.dias[1])); }}
              style={!otros && Number(dia1) === p.dias[0] && Number(dia2) === p.dias[1] ? chipOn : {}}>
              {p.label}
            </button>
          ))}
          <button className="chip" onClick={() => setOtros(true)} style={otros ? chipOn : {}}>Otros días</button>
        </div>
        {otros && (
          <div className="flex items-center gap-2 mb-2">
            <input type="number" inputMode="numeric" min="1" max="31" value={dia1} onChange={(e) => setDia1(e.target.value)}
              className="w-20 num text-sm font-semibold rounded-xl px-3 py-2 text-center outline-none" style={inputStyle} />
            <span className="text-sm" style={{ color: "var(--ink-soft)" }}>y</span>
            <input type="number" inputMode="numeric" min="1" max="31" value={dia2} onChange={(e) => setDia2(e.target.value)}
              className="w-20 num text-sm font-semibold rounded-xl px-3 py-2 text-center outline-none" style={inputStyle} />
          </div>
        )}
        <p className="text-[11px] mb-4" style={{ color: "var(--ink-soft)" }}>Si el mes no tiene ese día, se toma el último del mes.</p>

        {error && <div className="text-xs mb-2" style={{ color: "var(--red)" }}>{error}</div>}
        <button onClick={submit} disabled={guardando} className="w-full py-3 font-bold text-sm md3-btn-filled"
          style={{ background: "var(--green)", color: "#fff", opacity: guardando ? 0.6 : 1 }}>
          {guardando ? "Guardando..." : "Guardar"}
        </button>
        {cfg?.sueldo > 0 && (
          <button onClick={() => guardar(null)} disabled={guardando} className="w-full py-2.5 text-xs font-semibold mt-1" style={{ color: "var(--ink-soft)" }}>
            Dejar de usar la quincena
          </button>
        )}
      </div>
    </div>
  );
}
