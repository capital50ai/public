import path from "node:path";
import { defineConfig } from "vitest/config";

// Same "@/..." imports as the app (tsconfig paths).
export default defineConfig({ resolve: { alias: { "@": path.resolve(__dirname) } } });
