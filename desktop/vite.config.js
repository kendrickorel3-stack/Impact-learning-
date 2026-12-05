import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Windows app loads dist/ from disk, so assets use relative paths ('./').
// BASE_PATH still lets CI build the web preview for a sub-path host (GitHub Pages: /Impact-learning-/).
export default defineConfig({ base: process.env.BASE_PATH || './', plugins: [react()], server: { port: 5173 }, build: { target: 'chrome130' } });
