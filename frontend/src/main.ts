import "./components/DiamynApp.js";
import "./components/ui/Toast.js";
import { getPresentationContext } from "./services/presentation-context.js";
import "./styles/design-system.css";
import "./styles/global.css";

// Initialize presentation context IMMEDIATELY (before DOM ready)
// This ensures it's available when services are instantiated
getPresentationContext();

document.addEventListener("DOMContentLoaded", () => {
  document.body.appendChild(document.createElement("diamyn-app"));
});
