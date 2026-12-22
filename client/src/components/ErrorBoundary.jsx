import { Component } from "react";

// Si una pantalla falla al dibujarse, se muestra este aviso en lugar de una página en blanco.
export default class ErrorBoundary extends Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(error) { console.error("Error de pantalla:", error); }
  componentDidUpdate(prev) { if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: false }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>Algo salió mal en esta pantalla</h1>
        <p>No se perdió nada de lo que ya estaba guardado. Puede volver a intentarlo o ir al inicio.</p>
        <div className="crash__acts">
          <button type="button" className="btn" onClick={() => this.setState({ error: false })}>Reintentar</button>
          <a className="btn btn--ghost" href={this.props.home ?? "/"}>Ir al inicio</a>
        </div>
      </div>
    );
  }
}
