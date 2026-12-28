import "./styles/global.css";

if (import.meta.env.DEV && import.meta.env.VITE_DEMO_REVIEW) {
  import("./preview.js").then(({ preview }) => {
    preview(JSON.parse(import.meta.env.VITE_DEMO_REVIEW));
  });
} else {
  import("./components/DiamynApp.js").then(() => {
    document.body.appendChild(document.createElement("diamyn-app"));
  });
}
