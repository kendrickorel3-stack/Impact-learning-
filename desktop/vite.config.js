import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE_PATH lets CI build for a sub-path host (e.g. GitHub Pages: /Impact-learning-/).
export default defineConfig({ base: process.env.BASE_PATH || '/', plugins: [react()], server: { port: 5173 } });
