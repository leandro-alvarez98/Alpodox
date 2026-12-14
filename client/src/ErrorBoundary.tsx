import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Error en la interfaz:", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <section>
          <h1>Algo falló al mostrar esta página</h1>
          <p className="error">{this.state.error.message}</p>
          <p>
            <a href="/productos">Volver a Productos</a>
          </p>
        </section>
      );
    }
    return this.props.children;
  }
}