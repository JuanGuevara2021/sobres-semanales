import { toStr } from "./config";

/* Exportar gastos a CSV (abre en Excel). En la app nativa usa compartir;
   en el navegador descarga el archivo. */
const IS_NATIVE = typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.();

/* Logica pura, separada de la descarga para poder probarla. */
export function construirCSV(gastos, sobres, tarjetas = []) {
  const sobreMap = {};
  (sobres || []).forEach((s) => { sobreMap[s.id] = s.nombre; });
  /* Sin la columna de tarjeta, todos los gastos a credito dicen solo "credito" y es
     imposible cruzarlos contra el estado de cuenta de cada tarjeta. */
  const tarjetaMap = {};
  (tarjetas || []).forEach((t) => { tarjetaMap[t.id] = t.nombre; });

  const header = "Fecha,Monto,Sobre,Categoria,Medio de pago,Tarjeta,Nota";
  const rows = (gastos || []).map((g) => {
    const sobre = g.sobre_id ? (sobreMap[g.sobre_id] || "") : "Fuera de sobres";
    const tarjeta = g.tarjeta_id ? (tarjetaMap[g.tarjeta_id] || "") : "";
    const nota = (g.nota || "").replace(/"/g, '""');
    return `${g.fecha},${g.monto},"${sobre}","${g.categoria || ""}","${g.medio_pago || ""}","${tarjeta}","${nota}"`;
  });
  return [header, ...rows].join("\n");
}

export async function exportGastosCSV(gastos, sobres, tarjetas = []) {
  const csv = construirCSV(gastos, sobres, tarjetas);
  const filename = `sobres-semanales-gastos-${toStr(new Date())}.csv`;

  if (IS_NATIVE) {
    try {
      const { Filesystem, Directory } = await import("@capacitor/filesystem");
      const { Share } = await import("@capacitor/share");
      const result = await Filesystem.writeFile({ path: filename, data: btoa("﻿" + csv), directory: Directory.Cache });
      await Share.share({ title: filename, url: result.uri });
    } catch {
      descargar(csv, filename);
    }
  } else {
    descargar(csv, filename);
  }
}

function descargar(csv, filename) {
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
