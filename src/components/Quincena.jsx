import { useState } from "react";
import { useCuenta } from "../contexts/CuentaContext";
import { fromStr, toStr, MESES } from "../lib/config";

/* ============================================================
   Quincena, sueldo por sueldo: cuanto se puede gastar al dia una vez
   apartados los pagos que le tocan a cada sueldo.
   Los numeros vienen de sueldosQuincena (lib/quincena.js);
   aqui solo se pintan.
   ============================================================ */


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

/* Borrar pide un segundo toque */
function BorrarDosToques({ etiqueta, onBorrar }) {
  const [seguro, setSeguro] = useState(false);
  return seguro
    ? <button onClick={onBorrar} onBlur={() => setSeguro(false)} className="text-xs font-bold px-2 py-1 rounded-lg" style={{ background: "var(--red)", color: "#fff" }}>¿Borrar?</button>
    : <button onClick={() => setSeguro(true)} aria-label={`Borrar ${etiqueta}`} className="text-sm px-2 py-1" style={{ color: "var(--ink-soft)" }}>✕</button>;
}

/* ---------- Piezas compartidas por la tarjeta y el detalle ---------- */
const corto = (s) => { const d = fromStr(s); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
const suave = { color: "var(--ink-soft)" };
const colorLibre = (libre) => (libre < 0 ? "var(--red)" : "var(--green)");

/* Apartado contra libre. Si no alcanza, toda la barra es apartado. */
function BarraSueldo({ s, alto = 14 }) {
  const { money } = useCuenta();
  const total = s.apartado + Math.max(0, s.libre) || 1;
  return (
    <div role="img" aria-label={`Apartado ${money(Math.round(s.apartado))}, ${s.libre < 0 ? "falta" : "libre"} ${money(Math.round(Math.abs(s.libre)))}`}
      className="flex rounded-full overflow-hidden" style={{ height: alto, gap: 2, background: "var(--line)" }}>
      {s.apartado > 0 && <div style={{ width: `${(s.apartado / total) * 100}%`, background: s.libre < 0 ? "var(--red)" : "var(--ink-soft)" }} />}
      {s.libre > 0 && <div style={{ flex: 1, background: "var(--green)" }} />}
    </div>
  );
}

function ApartadoLibre({ s }) {
  const { money } = useCuenta();
  return (
    <div className="flex justify-between text-sm mt-2" style={suave}>
      <span>Apartado <b className="num" style={{ color: "var(--ink)" }}>{money(Math.round(s.apartado))}</b></span>
      <span>{s.libre < 0 ? "Falta" : "Libre"} <b className="num" style={{ color: colorLibre(s.libre) }}>{money(Math.round(Math.abs(s.libre)))}</b></span>
    </div>
  );
}

/* ---------- Tarjeta compacta (va en la pestaña Semana) ---------- */
export function QuincenaCard({ sueldo: s, onAbrir }) {
  const { money } = useCuenta();
  const falta = s.libre < 0;
  return (
    <button onClick={onAbrir} className="sobre-card w-full text-left p-4 mb-3 block">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs font-bold" style={{ color: "var(--ink)" }}>💵 Quincena</span>
        <span className="text-[11px] font-semibold shrink-0" style={suave}>{cobroTxt(s.dias)}</span>
      </div>
      <div className="text-xs" style={suave}>{falta ? "Te faltan" : "Puedes gastar"}</div>
      <div className="flex items-baseline gap-1.5 mb-2">
        <span className="num text-2xl font-bold" style={{ color: colorLibre(s.libre) }}>{money(Math.round(falta ? -s.libre : s.alDia))}</span>
        <span className="text-xs" style={suave}>{falta ? "para tus pagos" : "al día"}</span>
      </div>
      <BarraSueldo s={s} alto={8} />
      <ApartadoLibre s={s} />
    </button>
  );
}

const FRECUENCIA = { semanal: "Cada semana", quincenal: "Cada quincena", mensual: "Cada mes" };

function notaPago(c, s, money) {
  if (c.conSiguiente && c.fecha < s.inicio) return { txt: "Vence antes de cobrar", ojo: true };
  if (c.estado === "vencido") return { txt: "Sin registrar. ¿Ya lo pagaste?", ojo: true };
  if (c.tipo !== "tarjeta") return { txt: FRECUENCIA[c.frecuencia] || "Pago fijo" };
  if (c.detalle?.abonado > 0) return { txt: `Ya abonaste ${money(c.detalle.abonado)}; esto es lo que falta` };
  if (c.detalle?.estadoDeCuenta) return { txt: "Según tu estado de cuenta" };
  return { txt: c.monto > 0 ? "Estimado con lo que llevas registrado" : "Sin compras registradas para este corte" };
}

/* Un pago fijo se toca para cambiar de que sueldo sale */
function PagoRenglon({ c, s, onCambiarSueldo }) {
  const { money } = useCuenta();
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const nota = notaPago(c, s, money);
  const editable = c.tipo === "fijo" && !!onCambiarSueldo;

  const cambiar = async () => {
    setGuardando(true); setError("");
    try { await onCambiarSueldo(c.id, !c.conSiguiente); }
    catch (err) { setError(err.message || "No se pudo guardar."); setGuardando(false); }
  };

  const contenido = (
    <>
      <span className="text-xs w-12 shrink-0" style={suave}>{corto(c.fecha)}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold truncate" style={{ color: "var(--ink)" }}>{c.nombre}{editable ? " ›" : ""}</span>
        <span className="block text-xs" style={{ color: nota.ojo ? "var(--amber)" : "var(--ink-soft)" }}>{nota.txt}</span>
      </span>
      <span className="num text-sm font-bold shrink-0" style={{ color: "var(--ink)" }}>{money(Math.round(c.monto))}</span>
    </>
  );
  return (
    <div style={{ borderTop: "1px solid var(--line)" }}>
      {editable
        ? <button onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} className="w-full flex items-center gap-3 py-2.5 text-left">{contenido}</button>
        : <div className="flex items-center gap-3 py-2.5">{contenido}</div>}
      {abierto && (
        <button onClick={cambiar} disabled={guardando} className="w-full text-xs font-bold py-2.5 mb-2.5 md3-btn-tonal" style={{ opacity: guardando ? 0.6 : 1 }}>
          {c.conSiguiente ? "Pagarlo en su fecha, con el sueldo anterior" : "Pagarlo con el siguiente sueldo"}
        </button>
      )}
      {error && <div className="text-xs mb-2" style={{ color: "var(--red)" }}>{error}</div>}
    </div>
  );
}

/* ---------- Detalle a pantalla completa, sueldo por sueldo ---------- */
export function QuincenaDetalle({ sueldos, consumo, deuda = 0, ingresos = [], historial = [], onClose, onConfigurar, onAddIngreso, onDeleteIngreso, onCambiarSueldo }) {
  const { money, catLabel } = useCuenta();
  const [elegido, setElegido] = useState(0);
  const [agregando, setAgregando] = useState(false);
  const s = sueldos[elegido] || sueldos[0];
  const falta = s.libre < 0;
  const plazo = s.esActual
    ? `hasta que cobres el ${corto(s.siguienteCobro)}`
    : `del ${corto(s.inicio)} al ${corto(s.fin)}${elegido > 1 ? " (estimado)" : ""}`;
  const h2 = "text-base font-extrabold";
  const tinta = { color: "var(--ink)" };
  const resumen = "text-sm font-bold py-3 cursor-pointer";

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto" style={{ background: "var(--paper)" }}>
      <div className="max-w-md mx-auto px-4 pt-5 pb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-extrabold" style={tinta}>Tu quincena</h2>
          <button className="text-sm px-2 py-1 font-semibold" style={suave} onClick={onClose}>Cerrar</button>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-6">
          {sueldos.map((x, i) => (
            <button key={x.inicio} onClick={() => setElegido(i)} aria-pressed={i === elegido}
              className="text-left rounded-2xl px-3 py-2.5 min-w-0"
              style={{ background: "var(--card)", border: `2px solid ${i === elegido ? "var(--green)" : "var(--line)"}` }}>
              <span className="block text-xs truncate" style={suave}>{x.esActual ? "Ahorita" : `Del ${corto(x.inicio)}`}</span>
              <span className="num block text-base font-extrabold truncate" style={{ color: x.libre < 0 ? "var(--red)" : "var(--ink)" }}>{money(Math.round(x.libre))}</span>
            </button>
          ))}
        </div>

        <div className="text-sm" style={suave}>{falta ? "Te faltan" : "Puedes gastar"}</div>
        <div className="num font-extrabold" style={{ fontSize: 56, lineHeight: 1.1, letterSpacing: "-0.02em", color: colorLibre(s.libre) }}>
          {money(Math.round(falta ? -s.libre : s.alDia))}
        </div>
        <div className="text-sm mb-4" style={suave}>{falta ? `para cubrir tus pagos, ${plazo}` : `al día, ${plazo}`}</div>
        <BarraSueldo s={s} />
        <ApartadoLibre s={s} />
        {s.porEntrar.length > 0 && (
          <p className="text-xs mt-3" style={{ color: "var(--amber)" }}>
            Cuenta con dinero que aún no llega: {s.porEntrar.map((i) => `${money(Math.round(i.monto))} el ${corto(i.fecha)} (${i.concepto})`).join(", ")}.
          </p>
        )}

        <section className="sobre-card px-4 pt-4 pb-1 mt-6">
          <h3 className={`${h2} mb-2`} style={tinta}>{s.esActual ? "Antes de cobrar" : "Sale de este sueldo"}</h3>
          {s.pagos.length === 0 && <p className="text-sm pb-3" style={suave}>No te falta ningún pago.</p>}
          {s.pagos.map((c) => <PagoRenglon key={`${c.tipo}-${c.id}-${c.fecha}`} c={c} s={s} onCambiarSueldo={onCambiarSueldo} />)}
        </section>

        {s.esActual && consumo.total > 0 && (
          <section className="mt-6">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className={h2} style={tinta}>En qué has gastado</h3>
              <span className={`num ${h2}`} style={tinta}>{money(Math.round(consumo.total))}</span>
            </div>
            <div className="space-y-3">
              {consumo.categorias.map((c) => (
                <div key={c.categoria}>
                  <div className="flex text-sm mb-1" style={tinta}>
                    <span className="flex-1 min-w-0 truncate">{catLabel[c.categoria] || c.categoria}</span>
                    <b className="num">{money(Math.round(c.monto))}</b>
                    <span className="num w-11 text-right" style={suave}>{pctTxt(c.pct)}</span>
                  </div>
                  <div className="rounded-full overflow-hidden" style={{ height: 6, background: "var(--line)" }}>
                    <div style={{ width: `${c.pct * 100}%`, height: "100%", background: "var(--ink-soft)" }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs mt-3 leading-relaxed" style={suave}>
              {money(Math.round(consumo.inmediato))} salieron de este sueldo y {money(Math.round(consumo.credito))} fueron con tarjeta, que pagarás con otro. No incluye los pagos de deudas.
            </p>
          </section>
        )}

        {deuda > 0 && (
          <section className="flex items-center justify-between gap-4 mt-6 pt-4" style={{ borderTop: "1px solid var(--line)" }}>
            <div>
              <h3 className="text-sm font-extrabold" style={tinta}>Préstamos por devolver</h3>
              <p className="text-xs" style={suave}>No está apartado de ningún sueldo.</p>
            </div>
            <span className="num text-lg font-extrabold" style={{ color: "var(--amber)" }}>{money(Math.round(deuda))}</span>
          </section>
        )}

        <details className="mt-6" style={{ borderTop: "1px solid var(--line)" }}>
          <summary className={resumen} style={tinta}>Entró aparte del sueldo</summary>
          {ingresos.length === 0 && !agregando && <p className="text-sm mb-2" style={suave}>Nada en esta quincena.</p>}
          {ingresos.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-2 py-1.5">
              <div className="min-w-0">
                <div className="text-sm truncate" style={tinta}>{i.concepto}</div>
                <div className="text-xs" style={suave}>{corto(i.fecha)} · {TIPO_INGRESO[i.tipo] || i.tipo}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="num text-sm font-bold" style={{ color: "var(--green)" }}>+ {money(Math.round(i.monto))}</span>
                {onDeleteIngreso && <BorrarDosToques etiqueta={i.concepto} onBorrar={() => onDeleteIngreso(i.id)} />}
              </div>
            </div>
          ))}
          {onAddIngreso && !agregando && <button onClick={() => setAgregando(true)} className="text-sm font-bold py-2" style={{ color: "var(--green)" }}>+ Agregar</button>}
          {agregando && <IngresoForm onGuardar={onAddIngreso} onCerrar={() => setAgregando(false)} hoy={toStr(new Date())} />}
        </details>

        {historial.some((x) => !x.actual) && (
          <details style={{ borderTop: "1px solid var(--line)" }}>
            <summary className={resumen} style={tinta}>Quincenas anteriores</summary>
            {historial.filter((x) => !x.actual).map((x) => (
              <div key={x.inicio} className="flex items-baseline justify-between gap-2 py-1.5">
                <span className="text-sm" style={tinta}>{rango(x.inicio, x.fin)}</span>
                <span className="text-xs" style={suave}>gastaste <span className="num">{money(Math.round(x.gastado))}</span></span>
                <span className="num text-sm font-bold w-20 text-right" style={{ color: colorLibre(x.teQueda) }}>{money(Math.round(x.teQueda))}</span>
              </div>
            ))}
            <p className="text-xs pt-1 pb-3" style={suave}>A la derecha, lo que te quedó. Lo gastado incluye tarjeta.</p>
          </details>
        )}

        <button onClick={onConfigurar} className="w-full py-3 font-bold text-sm mt-4 md3-btn-tonal">Cambiar sueldo o días de cobro</button>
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
