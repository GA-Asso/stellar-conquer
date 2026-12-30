import { defineConfig, type Plugin } from 'vite';

/** en local, `pnpm dev` atiende también el servicio para agentes, que en la web corre como función de Vercel */
const agents: Plugin = {
  name: 'agents',
  configureServer(server) {
    server.middlewares.use('/api/agents', async (req, res) => {
      const { default: api } = (await server.ssrLoadModule('/server/main.ts')) as {
          default: { fetch(r: Request): Promise<Response> };
        },
        body: Uint8Array<ArrayBuffer>[] = [];
      for await (const part of req) body.push(new Uint8Array(part));
      const out = await api.fetch(
        new Request(new URL(req.originalUrl ?? '/', 'http://localhost'), {
          method: req.method,
          headers: Object.entries(req.headers).map(([k, v]): [string, string] => [k, String(v)]),
          body: req.method === 'POST' ? new Blob(body) : undefined,
        }),
      );
      res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
    });
  },
};

export default defineConfig(({ isSsrBuild }) => ({
  server: { port: 5174 },
  plugins: [agents],
  // el servicio sale con todo dentro: no depende de qué paquetes copie Vercel junto a la función
  ...(isSsrBuild && { ssr: { noExternal: true }, build: { copyPublicDir: false } }),
}));
