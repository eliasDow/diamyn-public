import "./styles/global.css";

if (import.meta.env.DEV && import.meta.env.VITE_DEMO_REVIEW) {
  import("./preview.js").then(({ preview }) => {
    preview();
  });
} else {
  import("./components/DiamynApp.js").then(() => {
    document.body.appendChild(document.createElement("diamyn-app"));
  });
}
