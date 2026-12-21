// API tests against a production build (`pnpm build` first) on a temporary SQLite database.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'

const require = createRequire(import.meta.url)
const START_TIMEOUT_MS = 60_000
const ADMIN = { username: 'tester', password: 'Tester-Pass-123' }
const DEVICE_KEY = 'test0000000000000000000000000000'

let server
let dataDir
let base
let cookie = ''
let token = ''

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

async function request(method, url, { body, auth } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (cookie) headers.Cookie = cookie
  if (auth) headers.Authorization = `Bearer ${auth}`
  const response = await fetch(`${base}${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  })
  const text = await response.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: response.status, json, headers: response.headers }
}

function report(metadata, auth = token) {
  return request('POST', '/api/activity', {
    auth,
    body: {
      generatedHashKey: DEVICE_KEY,
      device: 'TEST-PC',
      device_type: 'desktop',
      push_mode: 'realtime',
      process_name: 'Code.exe',
      process_title: 'api.test.mjs',
      metadata,
    },
  })
}

async function publicStatus() {
  const { status, json } = await request('GET', '/api/activity?public=1')
  assert.equal(status, 200)
  const item = json.data.activeStatuses.find((entry) => entry.processName === 'Code.exe')
  assert.ok(item, 'reported activity is in the public feed')
  return item
}

before(async () => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'waken-api-test-'))
  const env = {
    ...process.env,
    DATABASE_URL: `file:${path.join(dataDir, 'test.db').replaceAll('\\', '/')}`,
    JWT_SECRET: 'api-test-secret-0123456789abcdef0123456789',
    NODE_ENV: 'production',
  }
  const init = spawnSync(process.execPath, ['scripts/init-db.mjs'], { env, encoding: 'utf8' })
  assert.equal(init.status, 0, `init-db failed:\n${init.stdout}\n${init.stderr}`)

  const port = await freePort()
  base = `http://127.0.0.1:${port}`
  server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-p', String(port)], {
    env,
    stdio: 'ignore',
  })
  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('server did not start')
})

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once('exit', resolve))
    server.kill()
    await exited
  }
  // Windows releases the SQLite file shortly after the process exits.
  if (dataDir) rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

describe('setup and sessions', () => {
  test('creates the first admin once', async () => {
    const created = await request('POST', '/api/admin/setup/admin', {
      body: {
        ...ADMIN,
        userName: 'Tester',
        userBio: 'api test',
        avatarUrl: 'https://example.com/avatar.png',
      },
    })
    assert.equal(created.status, 201)
    assert.equal(created.json.success, true)

    const again = await request('POST', '/api/admin/setup/admin', {
      body: { ...ADMIN, userName: 'Other', userBio: 'x', avatarUrl: 'https://example.com/a.png' },
    })
    assert.notEqual(again.status, 200)
  })

  test('rejects a wrong password', async () => {
    const response = await request('POST', '/api/auth/login', {
      body: { username: ADMIN.username, password: 'wrong-password' },
    })
    assert.equal(response.status, 401)
  })

  test('logs in and reads the session', async () => {
    const response = await request('POST', '/api/auth/login', { body: ADMIN })
    assert.equal(response.status, 200)
    cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')
    assert.match(cookie, /session=/)

    const session = await request('GET', '/api/auth/session')
    assert.equal(session.status, 200)
    assert.equal(session.json.user.username, ADMIN.username)
  })

  test('creates an API token', async () => {
    const response = await request('POST', '/api/admin/tokens', {
      body: { name: 'api-test', bypassSecondaryReview: true },
    })
    assert.equal(response.status, 201)
    token = response.json.data.token
    assert.match(token, /^[0-9a-f]{64}$/)
  })
})

describe('activity reports', () => {
  test('rejects reports without a valid token', async () => {
    assert.equal((await report({}, '')).status, 401)
    assert.equal((await report({}, 'not-a-token')).status, 401)
  })

  test('rejects metadata over the key limit', async () => {
    const metadata = Object.fromEntries(Array.from({ length: 51 }, (_, index) => [`key${index}`, index]))
    assert.equal((await report(metadata)).status, 400)
  })

  test('accepts a report and keeps every metadata key', async () => {
    const response = await report({
      media: { title: 'Song', singer: 'Artist' },
      aiAgent: { character: 'gpt', mood: 'working', todayTokens: 1200, todayTurns: 3, sanitized: true },
      weather: 'sunny',
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.success, true)
    assert.equal(response.json.data.metadata.weather, 'sunny')
  })

  test('shows only public metadata to visitors', async () => {
    const item = await publicStatus()
    assert.equal(item.generatedHashKey, undefined)
    assert.equal(item.metadata.media.title, 'Song')
    assert.equal(item.metadata.aiAgent.character, 'gpt')
    assert.equal(item.metadata.weather, undefined)
  })

  test('shows the AI agent status on the homepage', async () => {
    const response = await fetch(`${base}/`, { headers: { 'Accept-Language': 'zh-CN' } })
    assert.equal(response.status, 200)
    // React separates adjacent text nodes with comments in server HTML.
    assert.match(await response.text(), /GPT酱(<!-- -->)? · (<!-- -->)?工作中/)
  })
})

describe('reporter authorization', () => {
  const REPORTER_KEY = 'reporter000000000000000000000000'
  const start = (body) => request('POST', '/api/reporter/oauth/authorize', { body })
  const exchange = (requestCode) => request('POST', '/api/reporter/oauth/exchange', { body: { requestCode } })

  test('rejects a request without a device name', async () => {
    assert.equal((await start({ generatedHashKey: REPORTER_KEY })).status, 400)
  })

  test('connects a reporter once an admin approves it', async () => {
    const started = await start({ deviceName: 'Laptop', generatedHashKey: REPORTER_KEY, deviceType: 'desktop', clientName: 'Waken-Wa Reporter' })
    assert.equal(started.status, 201)
    const { requestCode, userCode, authorizeUrl } = started.json.data
    assert.match(userCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    assert.ok(authorizeUrl.endsWith(`/admin/reporter-authorize?code=${userCode}`))
    assert.ok(!authorizeUrl.includes(requestCode), 'the secret request code stays out of the browser')
    assert.equal((await exchange(requestCode)).status, 202)

    const approved = await request('POST', '/api/admin/reporter-oauth', { body: { code: userCode.toLowerCase(), decision: 'approve' } })
    assert.equal(approved.status, 200)
    assert.equal(approved.json.data.state, 'approved')

    const exchanged = await exchange(requestCode)
    assert.equal(exchanged.status, 200)
    assert.equal(exchanged.json.data.generatedHashKey, REPORTER_KEY)
    assert.ok(exchanged.json.data.endpoint.endsWith('/api/activity'))
    assert.equal((await exchange(requestCode)).status, 409)

    const reported = await request('POST', '/api/activity', {
      auth: exchanged.json.data.apiKey,
      body: { generatedHashKey: REPORTER_KEY, device: 'Laptop', device_type: 'desktop', push_mode: 'realtime', process_name: 'Reporter.exe' },
    })
    assert.equal(reported.status, 200)
  })

  test('never hands out a key for a denied request', async () => {
    const started = await start({ deviceName: 'Phone', generatedHashKey: 'reporter111111111111111111111111' })
    const denied = await request('POST', '/api/admin/reporter-oauth', { body: { code: started.json.data.userCode, decision: 'deny' } })
    assert.equal(denied.json.data.state, 'denied')
    assert.equal((await exchange(started.json.data.requestCode)).status, 403)
  })
})

describe('settings', () => {
  test('saves extra public metadata keys and applies them', async () => {
    const saved = await request('PATCH', '/api/admin/settings/core', {
      body: { publicMetadataKeys: 'weather\n bad key \nweather' },
    })
    assert.equal(saved.status, 200)

    const read = await request('GET', '/api/admin/settings/core')
    assert.equal(read.status, 200)
    assert.equal(read.json.data.publicMetadataKeys, 'weather')

    const item = await publicStatus()
    assert.equal(item.metadata.weather, 'sunny')
  })

  test('logs out', async () => {
    assert.equal((await request('POST', '/api/auth/logout')).status, 200)
    cookie = ''
    assert.equal((await request('GET', '/api/admin/settings/core')).status, 401)
  })
})
