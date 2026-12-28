import { Component } from "react";
import { logError } from "../lib/crashlytics";

/* Si algo truena al pintar, mostrar una salida en vez de la pantalla en blanco */
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error(error); logError("render", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: "#F6F4ED", color: "#22324A" }}>
        <div className="text-base font-bold">Algo falló en esta pantalla</div>
        <div className="text-sm">Tus datos están guardados.</div>
        <div className="text-xs" style={{ color: "#5A6B85" }}>{String(this.state.error?.message || "")}</div>
        <button onClick={() => window.location.reload()} className="text-sm font-bold px-4 py-2 rounded-xl" style={{ background: "#0B7A4B", color: "#fff" }}>Volver a abrir</button>
      </div>
    );
  }
}
