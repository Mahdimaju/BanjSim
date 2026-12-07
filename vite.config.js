import { defineConfig } from 'vite';

const BANJSIM_BANNER = '/*! BanjSim 1.0 | Banjarmasin 3D Diorama | Based on JakSim by 0xNihilist (MIT License) */\n';

const banjsimBannerPlugin = {
  name: 'banjsim-banner',
  apply: 'build',
  generateBundle(_, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type === 'chunk' && chunk.fileName.endsWith('.js')) {
        chunk.code = BANJSIM_BANNER + chunk.code;
      }
    }
  },
};

export default defineConfig({
  base: '/',
  publicDir: 'public',
  plugins: [banjsimBannerPlugin],
  server: {
    host: '127.0.0.1',
    port: 8098,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 8098,
    strictPort: true,
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('node_modules/motion')) return 'vendor-motion';
          if (id.includes('/src/world/arch/')) return 'arch-kernel';
          if (id.includes('/src/world/landmarks/')) return 'city-landmarks';
          if (id.includes('/src/world/')) return 'city-world';
          if (id.includes('/src/sim/')) return 'city-sim';
          if (id.includes('/src/post/') || id.includes('/src/atmosphere/')) return 'city-atmosphere';
          return undefined;
        },
      },
    },
  },
});
