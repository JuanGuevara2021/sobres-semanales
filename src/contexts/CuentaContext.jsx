import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "../lib/supabase";
import { createMoneyFormatter, createWeekHelpers, CATEGORIAS_DEFAULT } from "../lib/config";

export const CuentaContext = createContext(null);

export function CuentaProvider({ cuentaId, children }) {
  const [moneda, setMoneda] = useState("MXN");
  const [diaInicio, setDiaInicio] = useState(6);
  const [categoriasTodas, setCategorias] = useState([]);
  // las quitadas se conservan para poder nombrar y sumar los gastos viejos
  const categorias = useMemo(() => categoriasTodas.filter((c) => c.activo !== false), [categoriasTodas]);
  const [loaded, setLoaded] = useState(false);

  const cargarConfig = useCallback(async () => {
    if (!cuentaId) return;
    const [cuentaRes, catsRes] = await Promise.all([
      supabase.from("cuentas").select("moneda, dia_inicio_semana").eq("id", cuentaId).single(),
      supabase.from("categorias").select("*").eq("cuenta_id", cuentaId).order("orden"),
    ]);
    if (cuentaRes.data) {
      setMoneda(cuentaRes.data.moneda || "MXN");
      setDiaInicio(cuentaRes.data.dia_inicio_semana ?? 6);
    }
    if (catsRes.data && catsRes.data.length > 0) {
      setCategorias(catsRes.data);
    } else {
      setCategorias(CATEGORIAS_DEFAULT.map((c, i) => ({ ...c, orden: i + 1 })));
    }
    setLoaded(true);
  }, [cuentaId]);

  useEffect(() => { cargarConfig(); }, [cargarConfig]);

  const money = useMemo(() => createMoneyFormatter(moneda), [moneda]);
  const week = useMemo(() => createWeekHelpers(diaInicio), [diaInicio]);

  const catLabel = useMemo(() => {
    const m = {};
    categoriasTodas.forEach((c) => { m[c.nombre] = c.label; });
    return m;
  }, [categoriasTodas]);

  const catColor = useMemo(() => {
    const m = {};
    categoriasTodas.forEach((c) => { m[c.nombre] = c.color; });
    return m;
  }, [categoriasTodas]);

  const updateMoneda = useCallback(async (val) => {
    setMoneda(val);
    await supabase.from("cuentas").update({ moneda: val }).eq("id", cuentaId);
  }, [cuentaId]);

  const updateDiaInicio = useCallback(async (val) => {
    setDiaInicio(val);
    await supabase.from("cuentas").update({ dia_inicio_semana: val }).eq("id", cuentaId);
  }, [cuentaId]);

  const addCategoria = useCallback(async (cat) => {
    const { data, error } = await supabase
      .from("categorias")
      .upsert({ cuenta_id: cuentaId, ...cat, activo: true }, { onConflict: "cuenta_id,nombre" }) // reactiva una quitada
      .select()
      .single();
    if (!error && data) setCategorias((prev) => [...prev.filter((c) => c.nombre !== data.nombre), data]);
    return { data, error };
  }, [cuentaId]);

  const removeCategoria = useCallback(async (nombre) => {
    const { error } = await supabase
      .from("categorias")
      .update({ activo: false })
      .eq("cuenta_id", cuentaId)
      .eq("nombre", nombre);
    if (!error) setCategorias((prev) => prev.map((c) => (c.nombre === nombre ? { ...c, activo: false } : c)));
    return { error };
  }, [cuentaId]);

  const reloadCategorias = useCallback(async () => {
    const { data } = await supabase.from("categorias").select("*").eq("cuenta_id", cuentaId).order("orden");
    if (data) setCategorias(data);
  }, [cuentaId]);

  const value = useMemo(() => ({
    moneda, diaInicio, categorias, categoriasTodas, catLabel, catColor, loaded,
    money, ...week,
    updateMoneda, updateDiaInicio,
    addCategoria, removeCategoria, reloadCategorias,
  }), [moneda, diaInicio, categorias, categoriasTodas, catLabel, catColor, loaded, money, week, updateMoneda, updateDiaInicio, addCategoria, removeCategoria, reloadCategorias]);

  return <CuentaContext.Provider value={value}>{children}</CuentaContext.Provider>;
}

export function useCuenta() {
  const ctx = useContext(CuentaContext);
  if (!ctx) throw new Error("useCuenta debe usarse dentro de CuentaProvider");
  return ctx;
}
