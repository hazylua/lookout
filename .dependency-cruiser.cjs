const DOMAIN_FILES = "^src/[^/]+/(types|rules)(\\.ts$|/)";
const SERVER_ONLY = "^src/[^/]+/(store|flows|detect)(\\.ts$|/)|^src/shared/database\\.ts$";
const CLIENT_CODE = "\\.tsx$|^src/[^/]+/ui\\.ts$|^src/app/client/";
const FRAMEWORK_PACKAGES = "node_modules/(react|react-dom)/|^bun(:|$)";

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
        "Buckets import each other only through index.ts, or ui.ts from browser code. shared/ is a set of standalone modules, imported directly.",
      from: { path: "^src/([^/]+)/" },
      to: {
        path: "^src/[^/]+/",
        pathNot: ["^src/$1/", "^src/[^/]+/(index|ui)\\.ts$", "^src/app/", "^src/shared/"],
      },
    },
    {
      name: "only-app-imports-app",
      severity: "error",
      comment: "app/ knows every bucket, so no bucket may import it.",
      from: { path: "^src/", pathNot: "^src/app/" },
      to: { path: "^src/app/" },
    },
    {
      name: "shared-has-no-domain-knowledge",
      severity: "error",
      comment: "shared/ never imports a domain bucket.",
      from: { path: "^src/shared/" },
      to: { path: "^src/", pathNot: "^src/shared/" },
    },
    {
      name: "domain-is-pure",
      severity: "error",
      comment: "types and rules never import a framework, the database or server-only code.",
      from: { path: DOMAIN_FILES, pathNot: "\\.test\\.ts$" },
      to: { path: [FRAMEWORK_PACKAGES, SERVER_ONLY] },
    },
    {
      name: "browser-code-never-reaches-server-code",
      severity: "error",
      comment:
        "Nothing a component imports, directly or through other modules, may be server code. Import other buckets through ui.ts, never index.ts.",
      from: { path: CLIENT_CODE, pathNot: "\\.test\\.tsx?$" },
      to: { path: [SERVER_ONLY, "^bun(:|$)"], reachable: true },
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
      from: { path: "^src/", pathNot: "\\.test\\.tsx?$" },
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
