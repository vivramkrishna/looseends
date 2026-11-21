// HTTP wrapper (plan §11.2). No Forge imports: the transport is injected (forge/platform.ts wires
// @forge/api), so collectors and adapters are testable against a fake site.

export type ApiProduct = 'jira' | 'confluence';
export type Principal = 'user' | 'app';

export interface RawResponse {
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

export type Transport = (product: ApiProduct, principal: Principal, method: string, path: string, body?: unknown) => Promise<RawResponse>;

export class HttpError extends Error {
  constructor(readonly status: number, readonly path: string, readonly excerpt: string) {
    super(`${status} on ${path.split('?')[0]}${excerpt ? `: ${excerpt}` : ''}`);
  }
  get denied(): boolean { return this.status === 401 || this.status === 403; }
  get missing(): boolean { return this.status === 404; }
}

/** Path builder: every interpolated value is URI-encoded, so a value can never change the route. */
export function p(strings: TemplateStringsArray, ...values: Array<string | number>): string {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), '');
}

export interface Http {
  request(product: ApiProduct, method: string, path: string, body?: unknown, principal?: Principal): Promise<{ status: number; body: unknown }>;
  /** 2xx -> parsed body; anything else -> HttpError. */
  json<T>(product: ApiProduct, method: string, path: string, body?: unknown, principal?: Principal): Promise<T>;
}

export interface HttpOptions {
  sleep?: (ms: number) => Promise<void>;
  maxTries?: number;
  defaultPrincipal?: Principal;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function parse(text: string): unknown {
  if (!text) return undefined;
  try { return JSON.parse(text); } catch { return text; }
}

function excerptOf(body: unknown): string {
  if (body === undefined) return '';
  if (typeof body === 'string') return body.slice(0, 200);
  const b = body as { errorMessages?: string[]; errors?: Record<string, unknown> | unknown[]; message?: string };
  // Jira: errors is {field: text}; Confluence v2: errors is [{title, detail, code}].
  const text = (v: unknown) => (typeof v === 'string' ? v : (v as { detail?: string; title?: string; message?: string; code?: string } | null)?.detail
    ?? (v as { title?: string } | null)?.title ?? (v as { message?: string } | null)?.message ?? (v as { code?: string } | null)?.code ?? JSON.stringify(v));
  const msgs = [...(b.errorMessages ?? []), ...Object.values(b.errors ?? {}).map(text), ...(b.message ? [b.message] : [])];
  return (msgs.length > 0 ? msgs.join('; ') : JSON.stringify(body)).slice(0, 200);
}

export function createHttp(transport: Transport, opts: HttpOptions = {}): Http {
  const sleep = opts.sleep ?? realSleep;
  const maxTries = opts.maxTries ?? 4;
  const request: Http['request'] = async (product, method, path, body, principal = opts.defaultPrincipal ?? 'user') => {
    for (let attempt = 1; ; attempt++) {
      const res = await transport(product, principal, method, path, body);
      if ((res.status === 429 || res.status === 503) && attempt < maxTries) {
        const retryAfter = Number(res.headers.get('Retry-After'));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 10) * 1000 : 1000 * 2 ** (attempt - 1));
        continue;
      }
      return { status: res.status, body: parse(await res.text()) };
    }
  };
  return {
    request,
    async json<T>(product: ApiProduct, method: string, path: string, body?: unknown, principal?: Principal): Promise<T> {
      const res = await request(product, method, path, body, principal);
      if (res.status < 200 || res.status >= 300) throw new HttpError(res.status, path, excerptOf(res.body));
      return res.body as T;
    },
  };
}
