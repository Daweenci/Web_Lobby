import path from "path"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Client und API teilen sich auch in der Entwicklung eine Adresse, sonst gehen
  // die SameSite=Strict-Cookies nicht mit. changeOrigin muss aus bleiben, weil der
  // Server den Origin-Header mit dem Host vergleicht.
  server: {
    proxy: Object.fromEntries(
      ['/login', '/register', '/auth', '/pictures', '/ws'].map((path) => [
        path,
        { target: 'http://localhost:4000', changeOrigin: false, ws: path === '/ws' },
      ]),
    ),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
