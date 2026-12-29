// The server of the website version: one Supabase Edge Function named "game".
// It keeps the AI key secret, asks the AI only for the game's own tasks, and stores what players share.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { PROMPTS } from './prompts.js';
import { ask, Problem } from './gemini.js';
import { Bad, SHARE, TASK, worldId } from './check.js';

const MINE = Number(Deno.env.get('LIMIT_PLAYER') || 60), ALL = Number(Deno.env.get('LIMIT_ALL') || 600);   // AI requests a day
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-player', 'access-control-max-age': '86400' };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

async function sql(name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  if (error) { console.error(name, error.message); throw new Problem('slow'); }
  return data;
}
async function count(name: string, args: Record<string, unknown>) { const r = await sql(name, args); if (r !== 'ok') throw new Problem(r); }

// A player is known by the fingerprint of the random secret that their browser made. The secret itself is never stored.
async function player(req: Request) {
  const key = req.headers.get('x-player') || '';
  if (!/^[0-9a-f]{48}$/.test(key)) throw new Bad();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return 'p' + [...hash.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply({ game: 'Knowledge World' });
  try {
    const raw = await req.text(); if (raw.length > 700000) throw new Bad();
    const me = await player(req), b = JSON.parse(raw);
    if (b.do === 'hello') return reply({ id: me, ai: !!Deno.env.get('GEMINI_API_KEY') });
    if (b.do === 'shared') return reply(await sql('kw_shared', { p_owner: me, p_since: typeof b.since === 'string' && !isNaN(Date.parse(b.since)) ? b.since : null }));
    if (b.do === 'world') { const w = await sql('kw_world', { p_owner: worldId(b.by), p_id: worldId(b.id) }); return w ? reply({ world: w }) : reply({ error: 'gone' }, 404); }
    if (b.do === 'share' && Object.hasOwn(SHARE, b.kind)) { await count('kw_share', { p_owner: me, p_kind: b.kind, p_body: b.body === null ? null : SHARE[b.kind as keyof typeof SHARE](b.body || {}) }); return reply({ ok: true }); }
    if (b.do === 'ask' && Object.hasOwn(TASK, b.task)) {
      const task = b.task as keyof typeof TASK, prompt = (PROMPTS[task] as (d: unknown) => string)(TASK[task](b.data || {}));
      await count('kw_count', { p_owner: me, p_mine: MINE, p_all: ALL });
      return reply(await ask(task, prompt, b.again === true));
    }
    throw new Bad();
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.code, wait: e.wait }, ['rate_limited', 'daily_limit', 'player_limit'].includes(e.code) ? 429 : 502);
    if (e instanceof Bad || e instanceof SyntaxError || e instanceof TypeError) return reply({ error: 'bad_request' }, 400);
    console.error(e); return reply({ error: 'slow' }, 500);
  }
});
