// Diagnóstico automático do app Android do ELVANOQ Play (edição de teste, repositório flixplay).
// POST {action:'report', device_id, reason, device:{...}, app:{...}, server_host, report}  (app, sem login)
// POST {action:'list', device_id?, reason?, days?} com Authorization: Bearer <sessão do Portal> (só admin)
// Guarda a identificação do aparelho no app (MAC privado gerado na instalação), dados do aparelho
// e o texto do Diagnóstico. Nunca usuário, senha nem caminho da lista: o texto passa de novo por
// limpeza aqui. Registros apagados depois de 30 dias (pg_cron android-device-reports-cleanup).
const base = Deno.env.get('SUPABASE_URL')!;
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const portalOrigins = new Set(['https://elvanoq-play-portal.slitherproduction.chatgpt.site', 'https://elvanoqplay.app', 'https://titan.elvanoqplay.app', 'http://terminal.local:4173']);
const REASONS = new Set(['crash', 'playback', 'daily']);
const MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;

class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

function corsHeaders(req: Request) {
  const origin = req.headers.get('origin') || '';
  return {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Origin': portalOrigins.has(origin) ? origin : '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };
}

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(base + '/rest/v1/' + path, {
    ...init,
    headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...(init.headers || {}) }
  });
  if (!r.ok) throw new ApiError(502, 'Falha no banco: ' + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function sha256(text: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function clip(v: unknown, max: number) { return String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max); }
function line(v: unknown, max: number) { return clip(v, max).replace(/\s+/g, ' '); }

// Só o host[:porta] do servidor, nunca usuário/senha nem caminho.
function hostOnly(v: unknown) {
  const raw = clip(v, 300);
  if (!raw) return '';
  try { const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'http://' + raw); return u.host.toLowerCase().slice(0, 120); }
  catch { return ''; }
}

// Segunda limpeza (o app já envia sanitizado): URLs viram só o host; credenciais somem.
function safeReport(v: unknown) {
  return clip(v, 16000)
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi, (url) => { const h = hostOnly(url); return h ? '[' + h + ']' : '[url removida]'; })
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 ***')
    .replace(/\b(password|passwd|pass|senha|token|username|user|usuario|authorization|apikey|api_key)\b\s*[=:]\s*(?:(?:Bearer|Basic) \*\*\*|[^\s,;&]+)/gi, '$1=***');
}

function int(v: unknown, min: number, max: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

async function report(req: Request, b: any) {
  const deviceId = clip(b.device_id, 17).toUpperCase();
  if (!MAC.test(deviceId)) throw new ApiError(400, 'Identificação inválida.');
  const reason = clip(b.reason, 10);
  if (!REASONS.has(reason)) throw new ApiError(400, 'Motivo inválido.');
  // Até 12 relatórios por aparelho por dia e 300 por IP por dia.
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const byDevice = await rest('rpc/portal_rate_limit', { method: 'POST', body: JSON.stringify({ p_bucket: await sha256('android-diag:' + deviceId), p_limit: 12, p_seconds: 86400 }), headers: { Prefer: '' } });
  if (byDevice !== true) return { ok: true, stored: false, throttled: true };
  if (ip) {
    const byIp = await rest('rpc/portal_rate_limit', { method: 'POST', body: JSON.stringify({ p_bucket: await sha256('android-diag-ip:' + ip), p_limit: 300, p_seconds: 86400 }), headers: { Prefer: '' } });
    if (byIp !== true) return { ok: true, stored: false, throttled: true };
  }
  const device = b.device && typeof b.device === 'object' ? b.device : {};
  const app = b.app && typeof b.app === 'object' ? b.app : {};
  await rest('android_device_reports', {
    method: 'POST',
    body: JSON.stringify({
      device_id: deviceId,
      reason,
      device_name: line(device.name, 80),
      manufacturer: line(device.manufacturer, 60),
      model: line(device.model, 80),
      android_version: line(device.android_version, 20),
      ram_mb: int(device.ram_mb, 64, 262144),
      device_tier: ['low', 'standard', 'high'].includes(device.tier) ? device.tier : '',
      is_tv: typeof device.is_tv === 'boolean' ? device.is_tv : null,
      app_version: line(app.version, 20),
      app_build: line(app.build, 20),
      server_host: hostOnly(b.server_host),
      report: safeReport(b.report)
    })
  });
  return { ok: true, stored: true };
}

async function list(req: Request, b: any) {
  const bearer = req.headers.get('authorization');
  if (!bearer?.startsWith('Bearer ')) throw new ApiError(401, 'Entre para continuar.');
  const r = await fetch(base + '/auth/v1/user', { headers: { apikey: service, Authorization: bearer } });
  if (!r.ok) throw new ApiError(401, 'Sessão expirada. Entre novamente.');
  const user = await r.json();
  const roles = await rest('portal_staff?user_id=eq.' + encodeURIComponent(user.id) + '&select=role,active', { headers: { Prefer: '' } });
  if (!roles?.[0]?.active || roles[0].role !== 'admin') throw new ApiError(403, 'Acesso exclusivo do administrador.');
  const days = int(b.days, 1, 30) ?? 7;
  const since = new Date(Date.now() - days * 86400000).toISOString();
  let q = 'android_device_reports?select=*&order=received_at.desc&limit=100&received_at=gte.' + encodeURIComponent(since);
  const deviceId = clip(b.device_id, 17).toUpperCase();
  if (deviceId) {
    if (!MAC.test(deviceId)) throw new ApiError(400, 'Informe a identificação Android completa (AA:BB:CC:DD:EE:FF).');
    q += '&device_id=eq.' + encodeURIComponent(deviceId);
  }
  const reason = clip(b.reason, 10);
  if (REASONS.has(reason)) q += '&reason=eq.' + reason;
  const rows = await rest(q, { headers: { Prefer: '' } });
  return { days, reports: rows || [] };
}

Deno.serve(async (req) => {
  const headers = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Use POST.' }), { status: 405, headers });
  try {
    const text = await req.text();
    if (text.length > 24000) throw new ApiError(413, 'Envio grande demais.');
    let b: any = {};
    try { b = text ? JSON.parse(text) : {}; } catch { throw new ApiError(400, 'JSON inválido.'); }
    const out = b.action === 'report' ? await report(req, b) : b.action === 'list' ? await list(req, b) : (() => { throw new ApiError(400, 'Ação desconhecida.'); })();
    return new Response(JSON.stringify(out), { status: 200, headers });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    return new Response(JSON.stringify({ error: e instanceof ApiError ? e.message : 'Erro interno.' }), { status, headers });
  }
});
