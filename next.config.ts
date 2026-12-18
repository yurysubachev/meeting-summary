import type { NextConfig } from "next";

/**
 * output: "standalone" нужен только для Docker-образа (меньше размер картинки).
 * Включается переменной сборки BUILD_STANDALONE=1 (см. Dockerfile), чтобы
 * локальные `npm run build` + `npm start` и e2e-тесты работали без предупреждений.
 */
const standalone = process.env.BUILD_STANDALONE === "1";

const nextConfig: NextConfig = {
  ...(standalone ? { output: "standalone" as const } : {}),
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
