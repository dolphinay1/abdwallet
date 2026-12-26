const STORAGE_KEY = '__cw_custom_apis__';

export interface CustomAPI {
  id: string;
  name: string;
  symbol: string;
  decimals: number;
  balanceEndpoint: string;   // GET — {address} placeholder
  balanceJsonPath: string;   // dot-path e.g. "data.balance"
  sendEndpoint?: string;     // POST — optional
  sendBodyTemplate?: string; // JSON with {from} {to} {amount} {signedTx} — NEVER privateKey
  apiKey?: string;
  apiKeyHeader?: string;
}

export function loadCustomAPIs(): CustomAPI[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as CustomAPI[];
  } catch { return []; }
}

export function saveCustomAPI(api: CustomAPI): void {
  try {
    const existing = loadCustomAPIs().filter(a => a.id !== api.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...existing, api]));
  } catch {}
}

export function deleteCustomAPI(id: string): void {
  try {
    const updated = loadCustomAPIs().filter(a => a.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {}
}

function getNestedValue(obj: unknown, path: string): unknown {
  return path.split('.').reduce((cur: unknown, key) => {
    if (cur && typeof cur === 'object') return (cur as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

export async function queryBalance(api: CustomAPI, address: string): Promise<number> {
  const url = api.balanceEndpoint.replace('{address}', encodeURIComponent(address));
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (api.apiKey && api.apiKeyHeader) headers[api.apiKeyHeader] = api.apiKey;
  const res = await fetch('/api/custom-call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_get', url, headers }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload?.error || `HTTP ${res.status}`);
  const raw = getNestedValue(payload?.data, api.balanceJsonPath);
  const num = Number(raw);
  if (!Number.isFinite(num)) throw new Error(`Invalid numeric value at path "${api.balanceJsonPath}"`);
  return num / Math.pow(10, api.decimals);
}

/**
 * Broadcasts or submits a transaction via custom API (through SSRF-safe server proxy).
 * CRITICAL SECURITY: Private keys are NEVER accepted or transmitted.
 */
export async function sendViaCustomAPI(
  api: CustomAPI,
  params: { from: string; to: string; amount: string; signedTx?: string }
): Promise<string> {
  if (!api.sendEndpoint) throw new Error('No send endpoint configured');
  const body = (api.sendBodyTemplate ?? '{"from":"{from}","to":"{to}","amount":"{amount}"}')
    .replace(/{from}/g, params.from)
    .replace(/{to}/g, params.to)
    .replace(/{amount}/g, params.amount)
    .replace(/{signedTx}/g, params.signedTx ?? '');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (api.apiKey && api.apiKeyHeader) headers[api.apiKeyHeader] = api.apiKey;
  const res = await fetch('/api/custom-call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_post', url: api.sendEndpoint, headers, body }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `HTTP ${res.status}`);
  }
  const json = payload?.data;
  return (json?.txid ?? json?.hash ?? json?.id ?? JSON.stringify(json)) as string;
}
