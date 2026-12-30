import { defineConfig } from 'vite';

// Listen on all interfaces (0.0.0.0) so the app is reachable not only from
// localhost but also from the local network (e.g. http://192.168.0.110:5173).
export default defineConfig({
  // Relative base: the built app works at the domain root as well as on a
  // project page like https://<user>.github.io/<repo>/
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
