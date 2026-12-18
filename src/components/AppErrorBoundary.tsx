import React from "react";
import { AlertTriangle, Clock, Home, RefreshCw, Sparkles, WifiOff } from "lucide-react";

interface State {
  hasError: boolean;
  errorMessage: string;
  title: string;
  description: string;
  kind: "chunk" | "network" | "timeout" | "generic";
}

function classifyError(error: Error): Omit<State, "hasError"> {
  const msg = error?.message || "An unexpected error occurred.";

  if (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("Loading chunk")
  ) {
    return {
      kind: "chunk",
      title: "New Update Available",
      description: "A newer version was just deployed. Reload once to pick up the latest changes.",
      errorMessage: msg,
    };
  }

  if (msg.includes("Failed to fetch") || msg.includes("NetworkError") || msg.includes("offline")) {
    return {
      kind: "network",
      title: "Connection Issue",
      description: "Unable to reach the server. Please check your internet connection and try again.",
      errorMessage: msg,
    };
  }

  if (msg.includes("timed out") || msg.includes("408")) {
    return {
      kind: "timeout",
      title: "Request Timed Out",
      description: "The server took too long to respond. Please reload and try again.",
      errorMessage: msg,
    };
  }

  return {
    kind: "generic",
    title: "Something went wrong",
    description: "An unexpected error occurred while rendering this page.",
    errorMessage: msg,
  };
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = {
    hasError: false,
    errorMessage: "",
    title: "",
    description: "",
    kind: "generic",
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      ...classifyError(error),
    };
  }

  render() {
    let viewState = this.state;

    if (import.meta.env.DEV && typeof window !== "undefined") {
      const testError = new URLSearchParams(window.location.search).get("testError");
      if (testError) {
        const samples: Record<string, Error> = {
          chunk: new Error("Failed to fetch dynamically imported module: /assets/EmployeesPage.js"),
          network: new Error("Failed to fetch: NetworkError when attempting to fetch resource."),
          timeout: new Error("Request timed out. Please try again. (408)"),
          generic: new Error("Cannot read properties of undefined (reading 'map')"),
        };
        viewState = {
          hasError: true,
          ...classifyError(samples[testError] ?? samples.generic),
        };
      }
    }

    if (!viewState.hasError) {
      return this.props.children;
    }

    const Icon =
      viewState.kind === "chunk"
        ? Sparkles
        : viewState.kind === "network"
        ? WifiOff
        : viewState.kind === "timeout"
        ? Clock
        : AlertTriangle;

    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-bg p-6 relative overflow-hidden">
        {/* Subtle ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[220px] rounded-full bg-[#A3E635]/15 blur-3xl"
        />

        <div className="relative max-w-md w-full bg-surface-card border border-surface-border rounded-2xl shadow-xl p-7 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#111312] text-[#A3E635] flex items-center justify-center shadow-md ring-4 ring-[#A3E635]/20">
            <Icon className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-text-primary">
              {viewState.title}
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              {viewState.description}
            </p>
          </div>

          {viewState.errorMessage && (
            <details className="text-left group">
              <summary className="cursor-pointer text-xs font-medium text-text-muted hover:text-text-primary transition-colors select-none">
                Technical details
              </summary>
              <div className="mt-2 text-[11px] font-mono text-text-muted bg-surface-subtle border border-surface-border rounded-lg px-3 py-2 break-words">
                {viewState.errorMessage}
              </div>
            </details>
          )}

          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#A3E635] hover:bg-[#B4F054] text-[#111312] text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-surface-border bg-surface-card text-text-primary text-sm font-semibold hover:bg-surface-subtle transition-all active:scale-[0.98]"
            >
              <Home className="w-4 h-4" />
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
