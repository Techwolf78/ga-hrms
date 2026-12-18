import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import App from "./App";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import "./index.css";
import { initializeHrmsStorage } from "./lib/storageInit";

// Auto-reload once if a new Vercel deploy invalidated an old lazy-loaded chunk
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    const key = "ga_hrms_chunk_reload";
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      window.location.reload();
    }
  });
}

// Apply persisted theme before initial render across all routes
if (typeof window !== "undefined" && localStorage.getItem("ga_hrms_theme") === "dark") {
  document.documentElement.classList.add("dark");
}

// Seed enterprise LocalStorage database on first boot
initializeHrmsStorage();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </QueryClientProvider>

  </React.StrictMode>
);
