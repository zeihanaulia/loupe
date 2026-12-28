import { createRoot } from "react-dom/client";
import App from "./App";
import { registerE2EHooks } from "./lib/e2e";
import "./styles/tokens.css";
import "./styles/app.css";
import "@excalidraw/excalidraw/index.css";

registerE2EHooks();

createRoot(document.getElementById("root")!).render(<App />);
