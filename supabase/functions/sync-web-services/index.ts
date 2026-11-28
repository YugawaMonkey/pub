const baseId = "app4kSt3GvCAmGnyA";
const tableId = "tblcIpXPCYDDhi42d";
const viewId = "viw6QVIXhfPVeTyvJ";
const fields = {
  name: "fldoVY0n1yLU8soDQ",
  category: "fldi3W13EHKnRV5Ir",
  userId: "fldSSDDdelBVvmTc9",
  pid: "fldbt7eXVa0IadKaC",
  email: "fldvuUZDWnUdNXqTt",
  phone: "fldt3CQpGeEcIvLH1",
  registeredOn: "fldQC67NDghw0Lrz3",
  importance: "fldujtESshtL9OryE",
  notes: "fldBkLBQoS0PlzP7d",
} as const;

type AirtableRecord = { id: string; fields: Record<string, unknown> };
type AirtablePage = { records: AirtableRecord[]; offset?: string };

function normalize(record: AirtableRecord) {
  if (!record || !/^rec[A-Za-z0-9]+$/.test(record.id) || !record.fields || typeof record.fields !== "object") {
    throw new Error("Invalid record");
  }
  const row: Record<string, string> = { id: record.id };
  for (const [key, field] of Object.entries(fields)) {
    const value = record.fields[field];
    if (value != null && typeof value !== "string") throw new Error("Invalid field type");
    row[key] = value ?? "";
  }
  return row;
}

async function airtablePage(url: URL, token: string): Promise<AirtablePage> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12000),
    });
    if (response.ok) {
      const data = await response.json();
      if (!Array.isArray(data.records) || (data.offset != null && typeof data.offset !== "string")) {
        throw new Error("Invalid page");
      }
      return data;
    }
    if (attempt === 2 || (response.status !== 429 && response.status < 500)) throw new Error("Airtable request failed");
    await response.body?.cancel();
    const retry = Number(response.headers.get("Retry-After"));
    const delay = response.status === 429 ? Math.max(30000, retry * 1000 || 0) : 500 * (attempt + 1);
    await new Promise((resolve) => setTimeout(resolve, Math.min(delay, 30000)));
  }
  throw new Error("Airtable request failed");
}

async function loadServices(token: string) {
  const url = new URL(`https://api.airtable.com/v0/${baseId}/${tableId}`);
  url.searchParams.set("view", viewId);
  url.searchParams.set("returnFieldsByFieldId", "true");
  url.searchParams.set("pageSize", "100");
  for (const field of Object.values(fields)) url.searchParams.append("fields[]", field);
  const services = [];
  const offsets = new Set<string>();
  const ids = new Set<string>();
  const startedAt = Date.now();
  while (true) {
    if (Date.now() - startedAt > 90000) throw new Error("Import timed out");
    const page = await airtablePage(url, token);
    for (const record of page.records) {
      const service = normalize(record);
      if (ids.has(service.id)) throw new Error("Duplicate record");
      ids.add(service.id);
      services.push(service);
    }
    if (!page.offset) return services;
    if (offsets.has(page.offset)) throw new Error("Invalid pagination");
    offsets.add(page.offset);
    url.searchParams.set("offset", page.offset);
    await new Promise((resolve) => setTimeout(resolve, 220));
  }
}

Deno.serve(async (request) => {
  const origin = Deno.env.get("WEB_SERVICE_APP_ORIGIN") ?? "https://yugawamonkey.github.io";
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
  };
  const json = (status: number, data: unknown) => Response.json(data, { status, headers });
  if (request.headers.get("Origin") && request.headers.get("Origin") !== origin) return json(403, { code: "origin" });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json(405, { code: "method" });
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = Deno.env.get("AIRTABLE_WEB_SERVICES_TOKEN");
  const owner = Deno.env.get("WEB_SERVICE_OWNER_ID")?.toLowerCase();
  if (!url || !anonKey || !serviceKey || !token || !owner) return json(503, { code: "setup" });
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401, { code: "login" });
  try {
    const auth = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
      signal: AbortSignal.timeout(8000),
    });
    if (auth.status === 401 || auth.status === 403) return json(401, { code: "login" });
    if (!auth.ok) return json(502, { code: "auth" });
    const user = await auth.json();
    if (user.id !== owner) return json(403, { code: "owner" });
    const startedAt = new Date().toISOString();
    let rows;
    try {
      rows = await loadServices(token);
    } catch {
      return json(502, { code: "airtable" });
    }
    const save = await fetch(`${url}/rest/v1/rpc/save_web_service_snapshot`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ service_owner: owner, service_rows: rows, sync_started_at: startedAt }),
      signal: AbortSignal.timeout(15000),
    });
    if (!save.ok) return json(502, { code: "storage" });
    return json(200, await save.json());
  } catch {
    return json(502, { code: "request" });
  }
});
