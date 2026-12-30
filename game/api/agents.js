// Función de Vercel. El servicio está en server/ y `pnpm build` lo junta en un solo archivo: el compilador de funciones de
// Vercel no trabaja con TypeScript 7.
export { default } from '../dist-server/main.js';
