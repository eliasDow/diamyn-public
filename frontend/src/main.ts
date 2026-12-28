import "./styles/global.css";

if (import.meta.env.MODE === "demo") {
  import("./preview.js");
} else {
  import("./components/DiamynApp.js").then(() => {
    document.body.appendChild(document.createElement("diamyn-app"));
  });
}
