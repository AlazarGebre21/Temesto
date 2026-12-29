import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { applyAppearancePreferences, loadLocalPreferences } from "./lib/preferences";
import "./index.css";

// Apply saved theme / palette / font immediately before first paint
applyAppearancePreferences(loadLocalPreferences());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
