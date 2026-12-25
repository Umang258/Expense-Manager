// Checks that the site, the server and the database answer, and how fast.
//   node scripts/monitor.js <address> [slowest acceptable p95 in ms]
const [address, limit = 1500] = process.argv.slice(2)
const SAMPLES = 20

async function timed(path) {
  const start = performance.now()
  const res = await fetch(address + path, { signal: AbortSignal.timeout(20000) })
  const text = await res.text()
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${text.slice(0, 200)}`)
  return { ms: Math.round(performance.now() - start), text }
}

try {
  if (!(await timed('/')).text.includes('id="root"')) throw new Error('The page is not the app')
  // The first request may have to start the server, so it isn't counted
  const first = await timed('/api/health')
  const answers = []
  for (let i = 0; i < SAMPLES; i++) answers.push(await timed('/api/health'))
  const sorted = (list) => list.sort((a, b) => a - b)
  const total = sorted(answers.map((a) => a.ms))
  const database = sorted(answers.map((a) => JSON.parse(a.text).databaseMs))
  const at = (list, part) => list[Math.ceil(list.length * part) - 1]
  console.log(`First ${first.ms} ms. Then median ${at(total, 0.5)} ms, p95 ${at(total, 0.95)} ms. Database: median ${at(database, 0.5)} ms, p95 ${at(database, 0.95)} ms.`)
  if (at(total, 0.95) > Number(limit)) throw new Error(`p95 is over ${limit} ms`)
} catch (err) {
  console.error('Problem:', err.message)
  process.exitCode = 1
}
