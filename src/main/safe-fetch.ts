import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import zlib from 'node:zlib'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import type { Readable } from 'node:stream'
import { FEED_USER_AGENT } from '../shared/user-agent'

/**
 * Shared network guard for the main process and its worker threads.
 *
 * Feed URLs and article links are attacker-controlled data: a malicious feed or
 * OPML file can point at localhost, a LAN service or cloud metadata. Every
 * request that follows such a URL must go through here so private, loopback,
 * link-local, CGNAT and non-http(s) targets are rejected, including on every
 * redirect hop. DNS is resolved once, filtered, and the vetted addresses are
 * handed straight to the socket lookup so a second resolution cannot rebind it.
 */

const nonPublic = new BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3]
] as const)
  nonPublic.addSubnet(address, prefix)
nonPublic.addSubnet('2001::', 23, 'ipv6')
nonPublic.addSubnet('2001:db8::', 32, 'ipv6')
nonPublic.addSubnet('2002::', 16, 'ipv6')
nonPublic.addSubnet('fc00::', 7, 'ipv6')
nonPublic.addSubnet('fe80::', 10, 'ipv6')

const globalIPv6 = new BlockList()
globalIPv6.addSubnet('2000::', 3, 'ipv6')

function normalizedHostname(url: URL): string {
  let host = url.hostname.replace(/\.$/, '').toLowerCase()
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1)
  return host
}

/** True for an http(s) URL whose host is not a literal private/local address. */
export function isPublicHttpUrl(url: URL): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  const host = normalizedHostname(url)
  if (!host) return false
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return false
  const family = isIP(host)
  if (family === 4) return !nonPublic.check(host)
  if (family === 6) return globalIPv6.check(host, 'ipv6') && !nonPublic.check(host, 'ipv6')
  return true
}

// Hand the vetted addresses directly to the socket's DNS lookup callback.
export const lookupPublicHost: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '')
    const publicAddresses = addresses.filter(({ address, family }) =>
      family === 4
        ? !nonPublic.check(address)
        : family === 6 && globalIPv6.check(address, 'ipv6') && !nonPublic.check(address, 'ipv6')
    )
    if (!publicAddresses.length) return callback(new Error('Host has no public address'), '')
    if (options.all) return callback(null, publicAddresses)
    const { address, family } = publicAddresses[0]
    return callback(null, address, family)
  })
}

export interface SafeFetchOptions {
  maxBytes?: number
  maxRedirects?: number
}

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024
const DEFAULT_MAX_REDIRECTS = 5

function headersToObject(headers: Headers, body: Buffer | undefined): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {}
  headers.forEach((value, name) => {
    out[name] = value
  })
  if (body) out['content-length'] = String(body.length)
  return out
}

function requestBody(init: RequestInit): Buffer | undefined {
  if (init.body == null) return undefined
  if (typeof init.body === 'string') return Buffer.from(init.body)
  if (Buffer.isBuffer(init.body)) return init.body
  if (init.body instanceof Uint8Array) return Buffer.from(init.body)
  throw new Error('Unsupported request body')
}

function decodedStream(res: http.IncomingMessage): Readable {
  const encoding = String(res.headers['content-encoding'] || '')
    .trim()
    .toLowerCase()
  if (encoding === 'gzip' || encoding === 'x-gzip') return res.pipe(zlib.createGunzip())
  if (encoding === 'deflate') return res.pipe(zlib.createInflate())
  if (encoding === 'br') return res.pipe(zlib.createBrotliDecompress())
  return res
}

async function requestOnce(
  url: URL,
  init: RequestInit,
  maxBytes: number,
  redirectsLeft: number
): Promise<Response> {
  if (!isPublicHttpUrl(url)) {
    throw new Error(`Blocked non-public URL: ${url.href}`)
  }

  const method = (init.method || 'GET').toUpperCase()
  const headers = new Headers(init.headers || {})
  if (!headers.has('User-Agent')) headers.set('User-Agent', FEED_USER_AGENT)
  // We request identity and decode ourselves, so the byte cap sees the real
  // payload size instead of a compressed stream.
  headers.set('Accept-Encoding', 'identity')
  const body = requestBody(init)

  return new Promise<Response>((resolve, reject) => {
    let settled = false
    let abortListener: (() => void) | null = null
    const settleReject = (error: unknown): void => {
      if (settled) return
      settled = true
      reject(error)
    }

    let req: http.ClientRequest
    try {
      const client = url.protocol === 'https:' ? https : http
      req = client.request(
        {
          protocol: url.protocol,
          hostname: normalizedHostname(url),
          port: url.port || undefined,
          path: `${url.pathname}${url.search}`,
          method,
          headers: headersToObject(headers, body),
          lookup: lookupPublicHost,
          signal: init.signal ?? undefined,
          agent: false
        },
        (res) => {
          const status = res.statusCode ?? 0
          const location = res.headers.location
          if (status >= 300 && status < 400 && location) {
            res.resume()
            if (redirectsLeft <= 0) {
              settleReject(new Error('Too many redirects'))
              req.destroy()
              return
            }
            let next: URL
            try {
              next = new URL(location, url)
            } catch {
              settleReject(new Error('Invalid redirect URL'))
              req.destroy()
              return
            }
            if (!isPublicHttpUrl(next)) {
              settleReject(new Error('Blocked redirect to a non-public URL'))
              req.destroy()
              return
            }
            settled = true
            const nextMethod = status === 303 ? 'GET' : method
            requestOnce(
              next,
              {
                ...init,
                method: nextMethod,
                body: nextMethod === 'GET' ? undefined : init.body
              },
              maxBytes,
              redirectsLeft - 1
            ).then(resolve, reject)
            return
          }

          const stream = decodedStream(res)
          const chunks: Buffer[] = []
          let size = 0
          stream.on('data', (chunk: Buffer) => {
            if (settled) return
            size += chunk.length
            if (size > maxBytes) {
              settleReject(new Error('Response too large'))
              stream.destroy()
              req.destroy()
              return
            }
            chunks.push(chunk)
          })
          stream.on('end', () => {
            if (settled) return
            settled = true
            const responseHeaders = new Headers()
            for (const [name, value] of Object.entries(res.headers)) {
              if (value === undefined) continue
              if (Array.isArray(value)) {
                for (const item of value) responseHeaders.append(name, item)
              } else {
                responseHeaders.set(name, value)
              }
            }
            responseHeaders.delete('content-encoding')
            responseHeaders.delete('content-length')
            const empty = status === 204 || status === 304 || method === 'HEAD'
            resolve(
              new Response(empty ? null : Buffer.concat(chunks, size), {
                status,
                statusText: res.statusMessage,
                headers: responseHeaders
              })
            )
          })
          stream.on('error', (error) => settleReject(error))
          res.on('error', (error) => settleReject(error))
        }
      )
    } catch (error) {
      settleReject(error)
      return
    }

    req.on('error', (error) => settleReject(error))
    req.on('close', () => {
      if (abortListener && init.signal) init.signal.removeEventListener('abort', abortListener)
    })

    if (init.signal) {
      abortListener = (): void => {
        req.destroy()
        settleReject(new DOMException('The operation was aborted.', 'AbortError'))
      }
      if (init.signal.aborted) {
        abortListener()
        return
      }
      init.signal.addEventListener('abort', abortListener, { once: true })
    }

    if (body && method !== 'GET' && method !== 'HEAD') req.write(body)
    req.end()
  })
}

/** Guarded replacement for the global fetch used with untrusted URLs. */
export async function safeFetch(
  url: string,
  init: RequestInit = {},
  options: SafeFetchOptions = {}
): Promise<Response> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('Invalid URL')
  }
  return requestOnce(
    parsed,
    init,
    options.maxBytes ?? DEFAULT_MAX_BYTES,
    options.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  )
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Fetch with timeout + retries on 429/503 (honors Retry-After when present).
 * Every attempt and redirect goes through `safeFetch`.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  opts: { retries?: number; timeoutMs?: number; maxBytes?: number } = {}
): Promise<Response> {
  const retries = opts.retries ?? 2
  const timeoutMs = opts.timeoutMs ?? 5500
  let lastError: unknown

  for (let attempt = 0; attempt < retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const headers = new Headers(init.headers || {})
      if (!headers.has('User-Agent')) headers.set('User-Agent', FEED_USER_AGENT)
      if (!headers.has('Accept')) {
        headers.set(
          'Accept',
          'application/atom+xml, application/rss+xml, application/xml, text/xml, */*'
        )
      }

      const resp = await safeFetch(
        url,
        { ...init, signal: controller.signal, headers },
        { maxBytes: opts.maxBytes }
      )

      if ((resp.status === 429 || resp.status === 503) && attempt < retries - 1) {
        const retryAfter = Number(resp.headers.get('retry-after'))
        const waitMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 3000)
            : 1000 + Math.floor(Math.random() * 300)
        await sleep(waitMs)
        continue
      }

      return resp
    } catch (err) {
      lastError = err
      if (attempt < retries - 1) {
        await sleep(800)
        continue
      }
    } finally {
      clearTimeout(timer)
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${url}`)
}
