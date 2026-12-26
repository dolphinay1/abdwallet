import { NextResponse } from 'next/server';
import dns from 'dns';
import net from 'net';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const MAX_BODY_CHARS = 8_192;
const MAX_RESPONSE_CHARS = 65_536;
const UPSTREAM_TIMEOUT_MS = 8_000;

const ALLOWED_RPC_METHODS = new Set([
  'eth_chainId', 'net_version', 'eth_blockNumber', 'eth_gasPrice',
  'eth_maxPriorityFeePerGas', 'eth_feeHistory',
  'eth_getBalance', 'eth_getTransactionCount', 'eth_getCode', 'eth_getStorageAt',
  'eth_call', 'eth_estimateGas', 'eth_sendRawTransaction',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt',
  'eth_getBlockByNumber', 'eth_getBlockByHash',
]);

const ALLOWED_HEADER_KEYS = new Set(['x-api-key', 'authorization', 'accept']);
const FORBIDDEN_SECRET_RE = /"(privateKey|private_key|mnemonic|seedPhrase|seed_phrase)"/i;

function isPrivateIp(ip: string): boolean {
  const ipVer = net.isIP(ip);
  if (ipVer === 0) return false;

  if (ipVer === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true;
    return false;
  }

  if (ipVer === 6) {
    const normalized = ip.toLowerCase();
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized === '0:0:0:0:0:0:0:1' ||
      normalized === '0:0:0:0:0:0:0:0'
    ) {
      return true;
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (/^fe[89ab]/i.test(normalized)) return true;
    if (normalized.includes('::ffff:')) {
      const v4 = normalized.split('::ffff:')[1];
      if (v4 && isPrivateIp(v4)) return true;
    }
    return false;
  }

  return false;
}

async function validateHostIsNotPrivate(hostname: string): Promise<boolean> {
  try {
    if (net.isIP(hostname) !== 0) {
      return !isPrivateIp(hostname);
    }
    const lower = hostname.toLowerCase();
    if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) {
      return false;
    }
    let addresses: string[] = [];
    try {
      const records = await dns.promises.lookup(hostname, { all: true });
      addresses = records.map((r) => r.address);
    } catch {
      const [v4, v6] = await Promise.allSettled([
        dns.promises.resolve4(hostname),
        dns.promises.resolve6(hostname),
      ]);
      if (v4.status === 'fulfilled') addresses.push(...v4.value);
      if (v6.status === 'fulfilled') addresses.push(...v6.value);
    }
    if (addresses.length === 0) return false;
    return addresses.every((addr) => !isPrivateIp(addr));
  } catch {
    return false;
  }
}

function sanitizeHeaders(raw: unknown): Record<string, string> {
  const safe: Record<string, string> = { Accept: 'application/json' };
  if (typeof raw === 'object' && raw !== null) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (ALLOWED_HEADER_KEYS.has(k.toLowerCase()) && typeof v === 'string' && v.length <= 512) {
        safe[k] = v;
      }
    }
  }
  return safe;
}

async function validateHttpsPublicUrl(target: string): Promise<{ ok: true; url: URL } | { ok: false; status: number; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return { ok: false, status: 400, error: 'Invalid URL' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, status: 400, error: 'HTTPS protocol is required' };
  }
  if (parsed.port && parsed.port !== '443') {
    return { ok: false, status: 400, error: 'Only standard HTTPS port 443 is permitted' };
  }
  const safe = await validateHostIsNotPrivate(parsed.hostname);
  if (!safe) {
    return { ok: false, status: 403, error: 'SSRF blocked: Private or reserved IP target' };
  }
  return { ok: true, url: parsed };
}

async function readBoundedJson(res: Response): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const text = await res.text();
  if (text.length > MAX_RESPONSE_CHARS) {
    return { ok: false, status: 502, error: 'Upstream response exceeded size limit' };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 502, error: 'Upstream returned non-JSON response' };
  }
}

/**
 * SSRF-safe proxy for user-configured Custom Chains (JSON-RPC) and Custom APIs (JSON GET/POST).
 * Never transmits private keys or mnemonics, enforces HTTPS:443, blocks private IPs/redirects,
 * and caps payload/response sizes and execution time.
 */
export async function POST(req: Request) {
  const limit = await checkRateLimitAsync(req, 30, 60_000);
  if (!limit.allowed) return limit.response!;

  let rawBody = '';
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  if (rawBody.length > MAX_BODY_CHARS) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const mode = body?.mode;

  try {
    if (mode === 'rpc') {
      const rpcUrl = typeof body.rpcUrl === 'string' ? body.rpcUrl.trim() : '';
      const method = typeof body.method === 'string' ? body.method : '';
      const params = Array.isArray(body.params) ? body.params : [];

      if (!rpcUrl) return NextResponse.json({ error: 'rpcUrl is required' }, { status: 400 });
      if (!ALLOWED_RPC_METHODS.has(method)) {
        return NextResponse.json({ error: 'RPC method not allowed' }, { status: 403 });
      }
      const check = await validateHttpsPublicUrl(rpcUrl);
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

      const res = await fetch(check.url.href, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        redirect: 'manual',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (res.status >= 300 && res.status < 400) {
        return NextResponse.json({ error: 'Redirects not permitted' }, { status: 403 });
      }
      const parsed = await readBoundedJson(res);
      if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
      return NextResponse.json(parsed.data, { status: res.ok ? 200 : res.status });
    }

    if (mode === 'json_get') {
      const targetUrl = typeof body.url === 'string' ? body.url.trim() : '';
      if (!targetUrl) return NextResponse.json({ error: 'url is required' }, { status: 400 });
      const check = await validateHttpsPublicUrl(targetUrl);
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

      const res = await fetch(check.url.href, {
        method: 'GET',
        headers: sanitizeHeaders(body.headers),
        redirect: 'manual',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (res.status >= 300 && res.status < 400) {
        return NextResponse.json({ error: 'Redirects not permitted' }, { status: 403 });
      }
      const parsed = await readBoundedJson(res);
      if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
      return NextResponse.json({ data: parsed.data }, { status: res.ok ? 200 : res.status });
    }

    if (mode === 'json_post') {
      const targetUrl = typeof body.url === 'string' ? body.url.trim() : '';
      if (!targetUrl) return NextResponse.json({ error: 'url is required' }, { status: 400 });
      const payloadStr = typeof body.body === 'string' ? body.body : '{}';
      if (FORBIDDEN_SECRET_RE.test(payloadStr)) {
        return NextResponse.json({ error: 'Sensitive keys must never be transmitted' }, { status: 400 });
      }
      const check = await validateHttpsPublicUrl(targetUrl);
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

      const headers = sanitizeHeaders(body.headers);
      headers['Content-Type'] = 'application/json';
      const res = await fetch(check.url.href, {
        method: 'POST',
        headers,
        body: payloadStr,
        redirect: 'manual',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (res.status >= 300 && res.status < 400) {
        return NextResponse.json({ error: 'Redirects not permitted' }, { status: 403 });
      }
      const parsed = await readBoundedJson(res);
      if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
      return NextResponse.json({ data: parsed.data }, { status: res.ok ? 200 : res.status });
    }

    return NextResponse.json({ error: 'Invalid mode. Use rpc, json_get, or json_post.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Custom endpoint request failed' }, { status: 502 });
  }
}
