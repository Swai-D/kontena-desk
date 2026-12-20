import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "src/generated/**", "public/**", "next-env.d.ts"]),
  {
    rules: {
      // The template's CSS styles plain <img> logos; next/image adds nothing for local SVGs.
      "@next/next/no-img-element": "off",
      // The template stylesheets are static files served from /public on purpose.
      "@next/next/no-css-tags": "off",
    },
  },
]);
