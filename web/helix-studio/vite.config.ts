import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Rule 5: Normalize Windows backslashes so vendor & graphics chunks never collapse into index.js
          const n = id.split('\\').join('/');
          if (n.includes('node_modules/three')) return 'three';
          if (n.includes('node_modules/react') || n.includes('node_modules/scheduler')) {
            return 'react';
          }
          if (
            n.includes('/src/graphics/') ||
            n.includes('/src/scene/') ||
            n.includes('/src/components/ProteinViewport3D')
          ) {
            return 'graphics-aaa';
          }
          if (n.includes('/src/tools/')) {
            return 'helix-wave13-tools';
          }
          if (
            n.includes('/src/engines/') ||
            n.includes('/src/components/DeepBiophysicsWorkbench') ||
            n.includes('/src/components/RamachandranPlot') ||
            n.includes('/src/components/MutationLab') ||
            n.includes('/src/components/AdmetGauge') ||
            n.includes('/src/components/MdPkpdLab') ||
            n.includes('/src/components/InverseFoldLab')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
});
