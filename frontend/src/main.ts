import "./components/DiamynApp.js";
import "./components/ui/Toast.js";
import { getPresentationContext } from "./services/presentation-context.js";
import "./styles/design-system.css";
import "./styles/global.css";

getPresentationContext();

document.body.appendChild(document.createElement("diamyn-app"));
