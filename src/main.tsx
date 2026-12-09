import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { initializeHrmsStorage } from "./lib/storageInit";

// Apply persisted theme before initial render across all routes
if (typeof window !== "undefined" && localStorage.getItem("ga_hrms_theme") === "dark") {
  document.documentElement.classList.add("dark");
}

// Seed enterprise LocalStorage database on first boot
initializeHrmsStorage();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
