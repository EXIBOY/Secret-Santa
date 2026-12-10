// Typed RPC client for the Cloudflare Worker.
// Every action is a POST to /api with {action, args}; the Worker
// answers with the action's result, or {error} with a plain-words
// message the UI shows as-is.

type Api = Record<string, (args?: Record<string, unknown>) => Promise<any>>;

export type ApiResponse<T, K extends keyof T> = T[K] extends (...args: any[]) => Promise<infer R> ? R : never;
export type ApiRequest<T, K extends keyof T> = T[K] extends (args: infer A) => Promise<any> ? A : never;

async function call(action: string, args: Record<string, unknown> = {}): Promise<any> {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data;
}

export const api = new Proxy({} as Api, {
  get(_target, prop: string) {
    return (args?: Record<string, unknown>) => call(prop, args ?? {});
  },
});
