import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "pageturn-reader/style.css";
import { App } from "./App.tsx";
import "./page.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
