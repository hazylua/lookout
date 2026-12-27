import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");

await Promise.allSettled([...document.fonts].map((face) => face.load()));

createRoot(root).render(
  <StrictMode>
    <App path={location.pathname} />
  </StrictMode>,
);
