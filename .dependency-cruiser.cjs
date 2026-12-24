const SERVER = "^server/";
const WEB = "^web/";
const DOMAIN_FILES = "^(server|web)/[^/]+/rules(\\.ts$|/)|^shared/";
const EFFECTS =
  "node_modules/(react|react-dom)/|^bun(:|$)|^server/[^/]+/(store|flows|detect)(\\.ts$|/)";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "No cycles between modules. If two buckets need each other, the shared part is its own bucket.",
      from: {},
      to: { circular: true },
    },
    {
      name: "import-buckets-through-index",
      severity: "error",
      comment:
        "Buckets import each other only through their index. server/shared/ is a set of standalone modules, imported directly.",
      from: { path: "^(server|web)/([^/]+)/" },
      to: {
        path: "^$1/[^/]+/",
        pathNot: ["^$1/$2/", "^$1/[^/]+/index\\.tsx?$", "^$1/app/", "^server/shared/"],
      },
    },
    {
      name: "only-app-imports-app",
      severity: "error",
      comment: "app/ knows every bucket, so no bucket may import it.",
      from: { path: "^(server|web|shared)/", pathNot: "^(server|web)/app/" },
      to: { path: "^(server|web)/app/" },
    },
    {
      name: "server-shared-has-no-domain-knowledge",
      severity: "error",
      comment: "server/shared/ never imports a bucket.",
      from: { path: "^server/shared/" },
      to: { path: SERVER, pathNot: "^server/shared/" },
    },
    {
      name: "shared-stands-alone",
      severity: "error",
      comment: "Both sides load shared/, so it imports neither.",
      from: { path: "^shared/", pathNot: "\\.test\\.ts$" },
      to: { path: [SERVER, WEB] },
    },
    {
      name: "web-never-reaches-the-server",
      severity: "error",
      comment: "The browser gets data over HTTP and WebSocket, and types from shared/.",
      from: { path: WEB, pathNot: "\\.test\\.tsx?$" },
      to: { path: [SERVER, "^bun(:|$)"] },
    },
    {
      name: "server-only-serves-the-page",
      severity: "error",
      comment: "The server's one link to the web app is the page it bundles.",
      from: { path: SERVER },
      to: { path: WEB, pathNot: "^web/app/index\\.html$" },
    },
    {
      name: "domain-is-pure",
      severity: "error",
      comment: "rules and shared/ never import a framework, the database or code with effects.",
      from: { path: DOMAIN_FILES, pathNot: "\\.test\\.ts$" },
      to: { path: EFFECTS },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment: "Every import must resolve. Bun provides bun:*.",
      from: {},
      to: { couldNotResolve: true, pathNot: "^bun(:|$)" },
    },
    {
      name: "not-to-dev-dep",
      severity: "error",
      comment: "Runtime code must not depend on devDependencies.",
      from: { path: "^(server|web|shared)/", pathNot: "\\.test\\.tsx?$" },
      to: { dependencyTypes: ["npm-dev"], dependencyTypesNot: ["type-only"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};
