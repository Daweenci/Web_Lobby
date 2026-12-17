import fs from 'fs';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Baut nur das Spiel gegen Bots in die Playtest-exe (cmd/rushhome/dist)
const outDir = path.resolve(__dirname, '../cmd/rushhome/dist');

// Die Seite heißt in der exe index.html, aus public kommen nur die Bilder
const soloPage: Plugin = {
  name: 'solo-page',
  closeBundle() {
    fs.renameSync(path.join(outDir, 'solo.html'), path.join(outDir, 'index.html'));
    fs.cpSync(path.resolve(__dirname, 'public/avatars'), path.join(outDir, 'avatars'), { recursive: true });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), soloPage],
  publicDir: false,
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: { input: path.resolve(__dirname, 'solo.html') },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
