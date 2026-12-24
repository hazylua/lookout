import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { followLinksInPlace } from "../navigation";
import { App } from "./App";

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");

await Promise.allSettled([...document.fonts].map((face) => face.load()));

followLinksInPlace();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
