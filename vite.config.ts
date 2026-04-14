import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.AIAGENT2_API_BASE || 'https://aiagent2.net';

  return {
    plugins: [react()],
    server: {
      port: 5174,
      proxy: {
        '/api-aiagent2': {
          target,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api-aiagent2/, '')
        }
      }
    }
  };
});
