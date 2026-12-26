import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/** Bắt lỗi render của màn con, thay vì để cả app trắng trang. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : "Lỗi không xác định" };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("UI error boundary:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page" role="alert">
          <div className="card state-card">
            <h1 className="page-title">Có lỗi hiển thị màn này</h1>
            <p className="page-subtitle">{this.state.message}</p>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => this.setState({ hasError: false, message: "" })}
              >
                Thử lại
              </button>
              <button type="button" className="btn btn-outline" onClick={() => window.location.reload()}>
                Tải lại trang
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
