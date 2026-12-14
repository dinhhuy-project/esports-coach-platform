import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  // Tool-generated, Git-ignored runtime cache is not application source.
  globalIgnores([".github/modernize/.runtime/**", ".next/**", "next-env.d.ts", "src/generated/**", "test-results/**", "playwright-report/**"]),
]);
