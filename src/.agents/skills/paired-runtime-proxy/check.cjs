const { createHash } = require('node:crypto')
const { copyFileSync, mkdtempSync, readFileSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const { lookupPairedRuntimeRoute } = require('../../../main/network/websocket-proxy-route.ts')
const {
  setDefaultProxySessionResolver
} = require('../../../main/network/electron-default-proxy-session.ts')
const {
  setNetworkProxySettingsSource
} = require('../../../main/browser/network/execution-routes/browser-network-proxy-settings-source.ts')

const jar = resolve(process.env.TLA2TOOLS || 'tla2tools.jar')
const digest = '936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88'
if (createHash('sha256').update(readFileSync(jar)).digest('hex') !== digest) {
  throw new Error('Expected the TLA+ 1.7.4 release jar')
}

const urls = {
  app: 'http://user:pw@127.0.0.1:7890/',
  secure: 'https://proxy.example:8443/',
  env: 'http://env.example:3128/',
  system: 'http://os.example:8080/'
}
const settings = {
  none: '',
  app: urls.app,
  secure: urls.secure,
  unsupported: 'socks5://localhost:1080'
}
const hosts = ['10.23.45.67', '192.168.1.42', '100.64.1.2', '[fd00::42]', 'remote.example']
const choices = [false, true]

function inputs() {
  const domain = {
    host: hosts,
    scheme: ['ws', 'wss'],
    port: [6768, 6769],
    app: Object.keys(settings),
    bypass: ['none', 'match', 'otherPort'],
    env: choices,
    noProxy: choices,
    pac: choices
  }
  return Object.entries(domain).reduce(
    (rows, [key, values]) =>
      rows.flatMap((row) => values.map((value) => ({ ...row, [key]: value }))),
    [{}]
  )
}

function required(c) {
  if (c.app !== 'none') {
    if (c.bypass === 'match') {
      return 'direct'
    }
    return c.app === 'unsupported' ? 'reject' : c.app
  }
  if (c.noProxy) {
    return 'direct'
  }
  return c.env ? 'env' : c.pac ? 'system' : 'direct'
}

let current
const session = { resolveProxy: async () => (current.pac ? 'PROXY os.example:8080' : 'DIRECT') }
setDefaultProxySessionResolver(() => session)
setNetworkProxySettingsSource(() => current.config)
for (const key of Object.keys(process.env)) {
  if (/^(http|https|all|no)_proxy$/i.test(key)) {
    delete process.env[key]
  }
}

async function sample(c) {
  const rulePort = c.bypass === 'match' ? c.port : c.port + 1
  current = {
    pac: c.pac,
    config: {
      httpProxyUrl: settings[c.app],
      httpProxyBypassRules: c.bypass === 'none' ? '' : `${c.host}:${rulePort}`
    }
  }
  process.env.HTTP_PROXY = process.env.HTTPS_PROXY = c.env ? urls.env : ''
  process.env.NO_PROXY = c.noProxy ? c.host : ''
  const target = new URL(`${c.scheme}://${c.host}:${c.port}`)
  const want = required(c)
  let route
  try {
    route = await lookupPairedRuntimeRoute(target)
  } catch (error) {
    if (error.message !== 'Paired runtime connections require an HTTP or HTTPS proxy') {
      throw error
    }
    return [want, 'reject', false]
  }
  if (!route) {
    return [want, 'direct', false]
  }
  const label = Object.keys(urls).find((key) => urls[key] === route.proxy.href)
  if (typeof route.directFallback !== 'boolean') {
    throw new Error('Missing fallback policy')
  }
  return [want, label || 'unknown', route.directFallback]
}

async function main() {
  const pairs = new Map()
  let count = 0
  for (const c of inputs()) {
    const first = await sample(c)
    const next = { ...c, app: c.app === 'none' ? 'app' : 'none', bypass: 'none', pac: !c.pac }
    const second = await sample(next)
    const row = (r) => `<<"${r[0]}","${r[1]}",${r[2] ? 'TRUE' : 'FALSE'}>>`
    const key = `<<${row(first)},${row(second)}>>`
    if (!pairs.has(key)) {
      pairs.set(key, { first: c, second: next })
    }
    count++
  }
  if (count !== 1920) {
    throw new Error('Incomplete input domain')
  }
  const dir = mkdtempSync(join(tmpdir(), 'paired-proxy-'))
  for (const name of ['PairedProxy.tla', 'PairedProxy.cfg']) {
    copyFileSync(join(__dirname, name), join(dir, name))
  }
  writeFileSync(
    join(dir, 'Observations.tla'),
    [
      '---- MODULE Observations ----',
      'ObservedPairs == {',
      [...pairs.keys()].join(',\n'),
      '}',
      '====',
      ''
    ].join('\n')
  )
  writeFileSync(join(dir, 'examples.json'), JSON.stringify(Object.fromEntries(pairs), null, 2))
  console.log(count, 'pairs,', count * 2, 'resolver calls,', pairs.size, 'distinct pairs')
  console.log('Model and witnesses in', dir)
  const result = spawnSync(
    process.env.JAVA || 'java',
    ['-XX:+UseParallelGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', 'PairedProxy'],
    { cwd: dir, stdio: 'inherit' }
  )
  if (result.error) {
    throw result.error
  }
  process.exitCode = result.status ?? 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
