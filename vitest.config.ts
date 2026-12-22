import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // src/lib/env.ts throws on import when these are missing. Dummy values keep tests self-contained.
    env: {
      VITE_AWS_REGION: "eu-west-1",
      VITE_COGNITO_AUTHORITY: "https://cognito.test/pool",
      VITE_COGNITO_USER_POOL_CLIENT_ID: "test-client",
      VITE_COGNITO_DOMAIN: "auth.test",
      VITE_COGNITO_REDIRECT_SIGN_IN: "http://localhost:5173/",
      VITE_COGNITO_REDIRECT_SIGN_OUT: "http://localhost:5173/",
      VITE_API_BASE_URL: "https://api.test",
    },
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
