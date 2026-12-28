import { Component, type ErrorInfo, type ReactNode } from "react";
import { t } from "../lib/i18n";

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
    return { hasError: true, message: error instanceof Error ? error.message : t("Lỗi không xác định", "Unknown error") };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("UI error boundary:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page" role="alert">
          <div className="card state-card">
            <h1 className="page-title">{t("Có lỗi hiển thị màn này", "This screen failed to render")}</h1>
            <p className="page-subtitle">{this.state.message}</p>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => this.setState({ hasError: false, message: "" })}
              >
                {t("Thử lại", "Retry")}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => window.location.reload()}>
                {t("Tải lại trang", "Reload page")}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
