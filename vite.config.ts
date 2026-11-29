import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {BUSINESS_INFO, getPublicContactEmail} from './src/config/businessInfo';

function finalizeStaticDistPackage(): Plugin {
  return {
    name: 'finalize-static-dist-package',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const aistudioAssetsDir = path.join(distDir, 'assets', 'aistudio');
      if (fs.existsSync(aistudioAssetsDir)) {
        fs.rmSync(aistudioAssetsDir, {recursive: true, force: true});
      }

      const activeEmail = getPublicContactEmail();
      const contactLine = activeEmail
        ? `- **Direct Business Email:** ${activeEmail}`
        : `- **Direct Business Email:** ${BUSINESS_INFO.contactEmailPlaceholderLabel}`;

      for (const file of ['llms.txt', 'llms-full.txt']) {
        const targetPath = path.join(distDir, file);
        if (fs.existsSync(targetPath)) {
          const content = fs.readFileSync(targetPath, 'utf8');
          if (content.includes('{{CONTACT_EMAIL_LINE}}')) {
            fs.writeFileSync(
              targetPath,
              content.replace(/\{\{CONTACT_EMAIL_LINE\}\}/g, contactLine),
              'utf8'
            );
          }
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), finalizeStaticDistPackage()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'esnext',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
                return 'vendor-react';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              if (id.includes('motion')) {
                return 'vendor-motion';
              }
              if (id.includes('firebase')) {
                return 'vendor-firebase';
              }
              if (id.includes('recharts')) {
                return 'vendor-charts';
              }
              if (id.includes('dodopayments') || id.includes('tone')) {
                return 'vendor-audio-payments';
              }
              return 'vendor-modules';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
