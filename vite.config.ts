import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Serves the Vercel functions in api/ during `npm run dev`, so live search works
 * locally. Each file exports GET/POST handlers taking a Request and returning a Response.
 */
function apiRoutes(): Plugin {
  return {
    name: 'investoraa-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const path = req.url.split('?')[0].replace(/\/+$/, '')
        if (!/^\/api\/[a-z0-9/-]+$/i.test(path)) return next()
        let mod: Record<string, unknown>
        try { mod = await server.ssrLoadModule(`${path}.ts`) } catch { res.statusCode = 404; res.end('Not found'); return }
        const handler = mod[req.method ?? 'GET']
        if (typeof handler !== 'function') { res.statusCode = 405; res.end('Method not allowed'); return }
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
        try {
          const r = (await handler(new Request(`http://localhost${req.url}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }))) as Response
          res.statusCode = r.status
          r.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await r.arrayBuffer()))
        } catch (e) {
          server.config.logger.error(String(e))
          res.statusCode = 500; res.end('Server error')
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Server-only keys (EXA_API_KEY) from .env.local, for the api/ routes in dev.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return { plugins: [react(), apiRoutes()], server: { port: 5180 } }
})
