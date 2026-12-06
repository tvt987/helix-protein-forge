import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 700,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes('ProjectDocsDrawer') &&
            !dep.includes('workbench-deep') &&
            !dep.includes('postprocessing') &&
            !dep.includes('helix-wave13-tools'),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Rule 5: Normalize Windows backslashes so vendor & graphics chunks never collapse into index.js
          const n = id.split('\\').join('/');
          if (
            n.includes('node_modules/three/examples/jsm/postprocessing') ||
            n.includes('node_modules/three/examples/jsm/shaders')
          ) {
            return 'postprocessing';
          }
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
          if (n.includes('/src/components/ProjectDocsDrawer') || n.includes('/docs/')) {
            return 'ProjectDocsDrawer';
          }
          if (
            n.includes('/src/components/DeepBiophysicsWorkbench') ||
            n.includes('/src/components/RamachandranPlot') ||
            n.includes('/src/components/MutationLab') ||
            n.includes('/src/components/AdmetGauge') ||
            n.includes('/src/components/MdPkpdLab') ||
            n.includes('/src/components/InverseFoldLab')
          ) {
            return 'workbench-deep';
          }
          if (n.includes('/src/engines/')) {
            return 'biophysics-core';
          }
          return undefined;
        },
      },
    },
  },
});
