import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [tailwindcss(), react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'esnext',
      sourcemap: false,
      chunkSizeWarningLimit: 2500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              const normalizedId = id.replace(/\\/g, '/');
              if (/\/node_modules\/lucide-react\//.test(normalizedId)) return 'vendor-lucide';
              if (/\/node_modules\/(recharts|recharts-scale|d3-[^/]+|victory-vendor)\//.test(normalizedId)) return 'vendor-charts';
              if (/\/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(normalizedId)) return 'vendor-motion';
              if (/\/node_modules\/(react|react-dom|scheduler)\//.test(normalizedId)) return 'vendor-react';
              return 'vendor-core';
            }
            if (id.includes('src/version.ts')) return 'app-version';
            if (id.includes('src/components/SchematicTopologyView')) return 'view-schematic';
            if (id.includes('src/components/CiscoTerminalModal') || id.includes('src/components/MikroTikTerminalModal')) return 'modal-terminals';
            if (id.includes('src/components/AddDeviceModal') || id.includes('src/components/EditDeviceModal') || id.includes('src/components/PortInspectorModal')) return 'modal-device-mgmt';
            if (id.includes('src/components/TopologyDiscoveryModal') || id.includes('src/components/CaptureConfigModal')) return 'modal-discovery';
          },
        },
      },
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
