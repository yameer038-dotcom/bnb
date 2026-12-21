// Shared by the FE4 repro scripts: bundles a source file of frontend/src with esbuild (already in frontend/node_modules)
// so that Node can run it, with the Vite variables filled in. Nothing is written inside the project.
//   load('api.js')                                   -> the module
//   load('saved.js', { stub: { './api.js': code } })  -> a module whose import of ./api.js is replaced by `code`
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const frontend = path.resolve(here, '..', '..', '..', 'frontend')
const esbuild = createRequire(path.join(frontend, 'package.json'))('esbuild')

export async function load(entry, { alias = {}, define = {}, stub = {} } = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'fe4-'))
  const file = path.join(out, `${path.basename(entry)}.${process.pid}.mjs`)
  const stubs = {
    name: 'stubs',
    setup(build) {
      for (const [request, code] of Object.entries(stub)) {
        const escaped = request.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
        build.onResolve({ filter: new RegExp(`^${escaped}$`) }, () => ({ path: request, namespace: 'stub' }))
      }
      build.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: stub[args.path], loader: 'js' }))
    },
  }
  await esbuild.build({
    entryPoints: [path.join(frontend, 'src', entry)],
    bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'silent', jsx: 'automatic',
    nodePaths: [path.join(frontend, 'node_modules')],
    loader: { '.json': 'json' },
    alias, plugins: [stubs],
    define: { 'import.meta.env.VITE_DEMO': '"0"', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.PROD': 'false', ...define },
  })
  return import(pathToFileURL(file).href)
}
