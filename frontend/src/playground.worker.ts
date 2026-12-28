// Run Python off the UI thread. Only the sample deck is mounted in the worker.
declare const importScripts: (url: string) => void;
declare const loadPyodide: typeof import("pyodide").loadPyodide;

async function start() {
  const site = new URL("../", self.location.href);
  const indexURL = new URL("python/", site).href;
  importScripts(indexURL + "pyodide.js");
  const [python, archive] = await Promise.all([
    loadPyodide({ indexURL, packages: ["pydantic", "sqlite3"] }),
    fetch(new URL("demo.zip", site)).then((response) => response.arrayBuffer()),
  ]);
  python.unpackArchive(archive, "zip");
  python.runPython(
    "import sys\nsys.path.insert(0, 'tools')\nfrom playground import propose, export",
  );
  const propose = python.globals.get("propose");
  const writeDeck = python.globals.get("export");
  let pending: string | undefined;

  self.onmessage = ({ data }) => {
    try {
      if (data.action === "apply" && pending) {
        const bytes = Uint8Array.from(atob(writeDeck(pending)), (s) =>
          s.charCodeAt(0),
        );
        self.postMessage({ type: "applied", bytes });
      } else if (data.action === "review") {
        pending = undefined;
        const { edits, proposal, searches } = JSON.parse(
          propose(JSON.stringify(data.inputs)),
        );
        if (edits.length) pending = JSON.stringify(edits);
        self.postMessage({ type: "review", proposal, searches });
      }
    } catch {
      self.postMessage({ type: "error" });
    }
  };
  self.postMessage({ type: "ready" });
}

start().catch(() => self.postMessage({ type: "unavailable" }));
