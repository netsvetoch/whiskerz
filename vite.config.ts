import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "")

  const apiUrl = env.API_URL || "http://localhost:9000"
  const username = env.API_USERNAME
  const password = env.API_PASSWORD

  const headers: Record<string, string> = {}
  if (username && password) {
    headers["Authorization"] =
      "Basic " + Buffer.from(`${username}:${password}`).toString("base64")
  }

  const proxyConfig = {
    target: apiUrl,
    changeOrigin: true,
    headers,
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      proxy: {
        "/asr": proxyConfig,
        "/detect-language": proxyConfig,
      },
    },
  }
})
