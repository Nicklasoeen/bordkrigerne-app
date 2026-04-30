import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import BeerpongLeague from "./App.jsx";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BeerpongLeague />
  </StrictMode>
);
