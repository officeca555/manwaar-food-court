// Manwaar · WhatsApp messages to guests (official WhatsApp Business API)
//
// kind "collect": staff tapped "Please collect your order" → message every guest who paid at that table in the last 3 hours,
//                 or, for a takeaway (ref given), the guest whose payment carried that reference in the last 6 hours.
// kind "bill":    a guest just paid and left their number → send the bill to that number only.
//
// Guest numbers never go to the website: this server function reads them from the private cust_visits table.
// Provider and keys come from Edge Function secrets (Supabase dashboard → Edge Functions → Secrets):
//   WA_PROVIDER         aisensy | interakt | meta
//   WA_API_KEY          the provider's API key (for meta: the permanent access token)
//   WA_PHONE_NUMBER_ID  meta only: the WhatsApp phone number id
//   WA_TPL_READY        template / campaign name for the "order ready" message   (default: order_ready)
//   WA_TPL_BILL         template / campaign name for the bill message            (default: bill_paid)
//   WA_TPL_LANG         template language code (default: en)
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string, d = "") => (Deno.env.get(k) ?? d).trim();

type Send = { phone: string; name: string; params: string[]; tpl: string };

async function sendOne(m: Send): Promise<{ ok: boolean; detail: string }> {
  const p = env("WA_PROVIDER").toLowerCase(), key = env("WA_API_KEY"), lang = env("WA_TPL_LANG", "en");
  const to = "91" + m.phone;
  try {
    if (p === "aisensy") {
      const r = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: key, campaignName: m.tpl, destination: to, userName: m.name || "Guest", templateParams: m.params, source: "manwaar" }),
      });
      return { ok: r.ok, detail: (await r.text()).slice(0, 300) };
    }
    if (p === "interakt") {
      const r = await fetch("https://api.interakt.ai/v1/public/message/", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Basic " + key },
        body: JSON.stringify({ countryCode: "+91", phoneNumber: m.phone, type: "Template", template: { name: m.tpl, languageCode: lang, bodyValues: m.params } }),
      });
      return { ok: r.ok, detail: (await r.text()).slice(0, 300) };
    }
    if (p === "meta") {
      const id = env("WA_PHONE_NUMBER_ID");
      const r = await fetch(`https://graph.facebook.com/v21.0/${id}/messages`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({
          messaging_product: "whatsapp", to, type: "template",
          template: { name: m.tpl, language: { code: lang }, components: [{ type: "body", parameters: m.params.map((t) => ({ type: "text", text: t })) }] },
        }),
      });
      return { ok: r.ok, detail: (await r.text()).slice(0, 300) };
    }
    return { ok: false, detail: "not_configured" };
  } catch (e) {
    return { ok: false, detail: String(e).slice(0, 300) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, reason: "post_only" }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ ok: false, reason: "bad_request" }, 400); }
  const kind = String(b.kind || "");
  const tbl = String(b.table || "").replace(/\D/g, "").slice(0, 4);
  const place = String(b.place || "Manwaar food court").slice(0, 40);
  const token = String(b.token || "").replace(/[^\w#-]/g, "").slice(0, 10);
  const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const configured = ["aisensy", "interakt", "meta"].includes(env("WA_PROVIDER").toLowerCase()) && !!env("WA_API_KEY");

  // who gets it
  let list: { phone: string; name: string | null; amount: number | null; src: string | null; tbl: string | null }[] = [];
  if (kind === "collect") {
    // takeaway: the ticket carries a random reference (never the number); the number is looked up here, privately
    const ref = String(b.ref || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 20);
    if (!tbl && ref.length < 8) return json({ ok: false, reason: "no_table" }, 400);
    const since = new Date(Date.now() - (ref.length >= 8 ? 6 : 3) * 3600e3).toISOString();
    let q = sb.from("cust_visits").select("phone,name,amount,src,tbl").gte("at", since);
    q = ref.length >= 8 ? q.eq("ref", ref) : q.eq("tbl", tbl);
    const { data } = await q.order("at", { ascending: false }).limit(20);
    const seen = new Set<string>();
    for (const r of data ?? []) { if (!seen.has(r.phone)) { seen.add(r.phone); list.push(r); } if (list.length >= 3) break; }
  } else if (kind === "bill") {
    const ph = String(b.phone || "").replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(ph)) return json({ ok: false, reason: "bad_phone" }, 400);
    const since = new Date(Date.now() - 10 * 60e3).toISOString();
    const { data } = await sb.from("cust_visits").select("phone,name,amount,src,tbl").eq("phone", ph).gte("at", since).order("at", { ascending: false }).limit(1);
    list = data ?? [];
  } else return json({ ok: false, reason: "bad_kind" }, 400);
  if (!list.length) return json({ ok: false, reason: "no_number", sent: 0 });

  // flood guard: "collect" at most once per 90 s per number, "bill" once per 10 min, and never more than 6 a day per number
  const out: { phone: string; status: string }[] = [];
  for (const r of list) {
    const gap = kind === "bill" ? 600e3 : 90e3;
    const { count: recent } = await sb.from("wa_log").select("id", { count: "exact", head: true }).eq("phone", r.phone).eq("kind", kind).in("status", ["sent", "not_configured"]).gte("at", new Date(Date.now() - gap).toISOString());
    const { count: today } = await sb.from("wa_log").select("id", { count: "exact", head: true }).eq("phone", r.phone).eq("status", "sent").gte("at", new Date(Date.now() - 24 * 3600e3).toISOString());
    if ((recent ?? 0) > 0) { out.push({ phone: r.phone, status: "skipped_recent" }); continue; }
    if ((today ?? 0) >= 6) { out.push({ phone: r.phone, status: "skipped_limit" }); continue; }
    const name = (r.name || "").split(" ")[0] || "there";
    const msg: Send = kind === "collect"
      ? { phone: r.phone, name, tpl: env("WA_TPL_READY", "order_ready"), params: [name, place, token || (r.tbl ? "Table " + r.tbl : "your order")] }
      : { phone: r.phone, name, tpl: env("WA_TPL_BILL", "bill_paid"), params: [name, (r.src || place).slice(0, 40), String(r.amount ?? 0), r.tbl ? "Table " + r.tbl : "Takeaway"] };
    const res = configured ? await sendOne(msg) : { ok: false, detail: "not_configured" };
    const status = res.ok ? "sent" : res.detail === "not_configured" ? "not_configured" : "failed";
    await sb.from("wa_log").insert({ kind, phone: r.phone, tbl: r.tbl, provider: env("WA_PROVIDER") || null, status, detail: res.detail });
    out.push({ phone: r.phone, status });
  }
  const sent = out.filter((o) => o.status === "sent").length;
  return json({
    ok: sent > 0, sent, configured,
    reason: !configured ? "not_configured" : sent ? "" : out.every((o) => o.status.startsWith("skipped")) ? "already_sent" : "failed",
    to: out.map((o) => ({ last4: o.phone.slice(-4), status: o.status })),
  });
});
