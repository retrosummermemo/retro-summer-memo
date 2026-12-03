/**
 * Vite plugin: `import js from 'virtual:mcp-widget/<name>'` bundles src/mcp/widgets/<name>.ts
 * (and what it imports, like the MCP Apps SDK) into one minified script, as a string. The MCP
 * serves it inside the widget's HTML, so chat clients render it without loading anything else.
 * Used by the MCP build and by the tests, so neither needs a separate build step.
 */
import { resolve } from 'node:path'
import { build, type Plugin } from 'vite'

const PREFIX = 'virtual:mcp-widget/'
const RESOLVED = '\0' + PREFIX

export function mcpWidgets(root = process.cwd()): Plugin {
  const cache = new Map<string, string>()
  return {
    name: 'mcp-widgets',
    resolveId(id) {
      return id.startsWith(PREFIX) ? RESOLVED + id.slice(PREFIX.length) : undefined
    },
    async load(id) {
      if (!id.startsWith(RESOLVED)) return undefined
      const name = id.slice(RESOLVED.length)
      if (!/^[a-z-]+$/.test(name)) throw new Error(`Bad widget name: ${name}`)
      const entry = resolve(root, 'src/mcp/widgets', `${name}.ts`)
      this.addWatchFile(entry)
      let code = cache.get(name)
      if (!code) {
        const output = await build({
          configFile: false,
          root,
          logLevel: 'warn',
          build: {
            write: false,
            minify: true,
            target: 'es2020',
            lib: { entry, formats: ['iife'], name: 'MemoWidget', fileName: () => `${name}.js` },
            rolldownOptions: { output: { codeSplitting: false } },
          },
        })
        const results = Array.isArray(output) ? output : [output]
        const chunk = results.flatMap((result) => ('output' in result ? result.output : [])).find((item) => item.type === 'chunk')
        if (!chunk || chunk.type !== 'chunk') throw new Error(`Widget ${name} produced no script`)
        code = chunk.code
        cache.set(name, code)
      }
      return `export default ${JSON.stringify(code)}`
    },
  }
}
