import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const distDirectory = resolve(fileURLToPath(new URL('../dist/', import.meta.url)))
const workerPath = join(distDirectory, 'sw.js')

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const groups = await Promise.all(entries.map((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  }))
  return groups.flat()
}

const files = (await listFiles(distDirectory)).filter((path) => basename(path) !== 'sw.js').sort()
const workerTemplate = await readFile(workerPath, 'utf8')
if (!workerTemplate.includes('__BUILD_VERSION__')) {
  throw new Error('Service worker cache version placeholder is missing')
}

const hash = createHash('sha256')
hash.update('sw.js\0').update(workerTemplate)
for (const path of files) {
  hash.update(relative(distDirectory, path).split(sep).join('/')).update('\0')
  hash.update(await readFile(path)).update('\0')
}

const buildVersion = hash.digest('hex').slice(0, 16)
await writeFile(workerPath, workerTemplate.replace('__BUILD_VERSION__', buildVersion))
console.log(`PWA cache version: ${buildVersion}`)
