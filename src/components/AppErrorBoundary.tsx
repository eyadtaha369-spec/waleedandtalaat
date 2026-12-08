import { Component, type ErrorInfo, type ReactNode } from "react";
import { useEffect } from "react";
import {
  autoReloadOncePerMinute,
  clearAppCachesAndReload,
  describeError,
  isChunkLoadError,
} from "@/lib/recovery";
import { reportLovableError } from "@/lib/lovable-error-reporting";

// Inline styles on purpose: this screen has to render even when the CSS
// bundle itself is what failed to load.
export function RecoveryScreen({ onRetry, error }: { onRetry?: () => void; error?: unknown }) {
  const chunkError = error !== undefined && isChunkLoadError(error);
  // Stale tab after a deploy: reload by itself (once a minute at most).
  useEffect(() => {
    if (chunkError) autoReloadOncePerMinute();
  }, [chunkError]);
  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        textAlign: "center",
        background: "#101c3a",
        color: "#fff",
        fontFamily: "Tahoma, Arial, sans-serif",
      }}
    >
      <div style={{ maxWidth: 340 }}>
        <div style={{ fontSize: 40, marginBottom: 8 }}>🚌</div>
        <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>حصلت مشكلة أثناء تحميل الصفحة</h1>
        <p style={{ fontSize: 14, opacity: 0.85, margin: "0 0 18px", lineHeight: 1.7 }}>
          جرّب إعادة التحميل. هنمسح الكاش القديم تلقائيًا وبياناتك ومحاولات الدخول محفوظة.
        </p>
        <button
          onClick={() => void clearAppCachesAndReload()}
          style={{
            background: "#d4a62a",
            color: "#101c3a",
            border: 0,
            borderRadius: 10,
            padding: "12px 22px",
            fontSize: 16,
            fontWeight: 700,
          }}
        >
          إعادة تحميل الصفحة (Reload)
        </button>
        {error !== undefined && (
          <p
            dir="ltr"
            style={{
              marginTop: 16,
              font: "11px/1.5 monospace",
              opacity: 0.55,
              wordBreak: "break-all",
              userSelect: "text",
            }}
          >
            {describeError(error)}
          </p>
        )}
        {onRetry && (
          <div style={{ marginTop: 12 }}>
            <button
              onClick={onRetry}
              style={{
                background: "transparent",
                color: "#fff",
                border: "1px solid rgba(255,255,255,.4)",
                borderRadius: 10,
                padding: "8px 16px",
                fontSize: 14,
              }}
            >
              حاول مرة تانية
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type State = { failed: boolean; error?: unknown };

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
    reportLovableError(error, { boundary: "app_error_boundary" });
  }

  override render() {
    if (this.state.failed) {
      return (
        <RecoveryScreen error={this.state.error} onRetry={() => this.setState({ failed: false })} />
      );
    }
    return this.props.children;
  }
}
