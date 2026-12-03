import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { claimOwner } from "../src/store/admin-users";
import { processNotices } from "../src/notices/send";
import { checkTemplate, defaultTemplate, DEFAULT_HTML, ownerKindOf, slotsFor, type NoticeKind } from "../src/notices/kinds";
import { parseMailBody } from "../src/mail/html";
import { saveTemplate } from "../src/store/notices";
import { EMPTY_SETTINGS, saveSettings } from "../src/store/settings";
import type { Deps } from "../src/deps";
import { BANTO, HOOK_SECRET, NOW, SHOP, exchangeRoute, makeDeps, signHook, type Route } from "./helpers";

const app = createApp();
const ORIGIN = "https://tedai.example.workers.dev";
const ORDER = "o0000000-0000-4000-8000-000000000001";
const REQ = "r0000000-0000-4000-8000-000000000001";

const exchangeWith = (scopes: string[]): Route => async (req) => {
  const res = await exchangeRoute(req);
  if (!res) return undefined;
  const j = (await res.json()) as Record<string, unknown>;
  return Response.json({ ...j, scopes });
};

function banto(pii = true) {
  const seen: Record<string, unknown>[] = [];
  const route: Route = async (req) => {
    const u = new URL(req.url);
    if (u.pathname === `/api/v1/orders/${ORDER}`) {
      return Response.json({
        id: ORDER, number: 1042, status: "paid", payment_status: "paid", payment_provider: "stripe", customer_id: "c1", total_jpy: 9400, shipping_jpy: 600, discount_jpy: 0, fee_jpy: 0, discounts: [],
        items: [{ product_name: "リネンシャツ", sku_name: "白 / M", qty: 1, unit_price_jpy: 8800 }],
        customer: pii ? { email: "guest@example.com", name: "佐藤 一郎" } : { masked: true },
      });
    }
    if (u.pathname === "/api/v1/tryon-requests/3007") {
      return Response.json({
        id: REQ, number: 3007, status: "requested", store_id: "s1", store_name: "渋谷店", visit_date: "2026-12-05", hold_until: null,
        items: [{ product_name: "リネンシャツ", sku_name: "白 / M", qty: 1, unit_price_jpy: 8800 }],
        ...(pii ? { customer: { email: "guest@example.com", phone: "090", name: "佐藤 一郎" } } : {}),
      });
    }
    if (u.pathname === "/api/v1/stores") return Response.json({ stores: [] });
    if (req.url === "https://api.resend.com/emails") {
      seen.push((await req.json()) as Record<string, unknown>);
      return Response.json({ id: "m1" });
    }
    return undefined;
  };
  return { route, seen };
}

async function setup(b: ReturnType<typeof banto>, opts: { scopes?: string[]; operator?: string } = {}) {
  const deps = makeDeps([exchangeWith(opts.scopes ?? ["orders:read", "orders:contact", "shop:read"]), b.route]);
  deps.config.mail = { transport: "resend", apiKey: "re_test" };
  expect((await app.fetch(new Request(`${ORIGIN}/connect?ticket=${"t".repeat(43)}&banto=${encodeURIComponent(BANTO)}`), deps)).status).toBe(200);
  await claimOwner(deps.db, SHOP, "u", NOW);
  await saveSettings(deps.db, SHOP, { ...EMPTY_SETTINGS, mail_from: "テストの店 <order@shop.example>", operator_email: opts.operator ?? "owner@shop.example" }, NOW);
  return deps;
}

const enable = (deps: Deps, kind: NoticeKind) => saveTemplate(deps.db, SHOP, { ...defaultTemplate(kind), enabled: true }, NOW);

const hook = async (deps: Deps, id: string, event: string, data: Record<string, unknown>) => {
  const body = JSON.stringify({ id, event, created_at: new Date(NOW * 1000).toISOString(), shop_id: SHOP, attempt: 1, data: { shop_id: SHOP, ...data } });
  return app.fetch(new Request(`${ORIGIN}/`, { method: "POST", body, headers: { "Content-Type": "application/json", "X-Banto-Signature": await signHook(HOOK_SECRET, body, NOW) } }), deps);
};

const sends = (deps: Deps) => deps.db.all<{ kind: string; status: string; result: string | null }>(`SELECT kind, status, result FROM notice_sends ORDER BY kind`);

describe("運営者あての知らせ: 種類と文面", () => {
  it("お客様の受付と同じ出来事で、既定の文面は通る", () => {
    expect(ownerKindOf("order.paid", {})).toBe("owner_order");
    expect(ownerKindOf("order.created", { payment_status: "unpaid" })).toBe("owner_order");
    expect(ownerKindOf("order.created", { payment_status: "paid" })).toBeNull();
    expect(ownerKindOf("order.paid", { recorded_payment: true })).toBeNull();
    expect(ownerKindOf("order.shipped", {})).toBeNull();
    expect(ownerKindOf("tryon.requested", {})).toBe("owner_tryon");
    expect(ownerKindOf("tryon.updated", { status: "ready" })).toBeNull();
    for (const k of ["owner_order", "owner_tryon"] as const) {
      expect(checkTemplate(defaultTemplate(k), [])).toEqual([]);
      expect(checkTemplate({ ...defaultTemplate(k), format: "html", body: DEFAULT_HTML[k] }, parseMailBody(DEFAULT_HTML[k], slotsFor(k)).errors)).toEqual([]);
    }
    // お客様あての知らせには、お客様のアドレス・管理画面の差し込みは使えない
    expect(checkTemplate({ ...defaultTemplate("received"), body: "{{order_details}}\n{{admin_url}}" }, []).join()).toContain("使えない差し込み");
  });
});

describe("運営者あての知らせを送る", () => {
  it("新しい注文を運営者に送る。お客様あてとは別の行で、「LINE だけ」でも送る", async () => {
    const b = banto();
    const deps = await setup(b);
    await enable(deps, "received");
    await enable(deps, "owner_order");
    await hook(deps, "d1", "order.paid", { order_id: ORDER, customer_id: "c1", notice_line_only: true });
    expect(await processNotices(deps, 10)).toBe(1);
    expect(await sends(deps)).toEqual([
      { kind: "owner_order", status: "done", result: "sent" },
      { kind: "received", status: "skipped", result: "line_only" },
    ]);
    expect(b.seen).toHaveLength(1);
    const m = b.seen[0]!;
    expect(m["to"]).toEqual(["owner@shop.example"]);
    expect(m["subject"]).toBe("【テストの店】新しい注文がありました（注文番号 1042）");
    expect(String(m["text"])).toContain("お名前: 佐藤 一郎");
    expect(String(m["text"])).toContain("メールアドレス: guest@example.com");
    expect(String(m["text"])).toContain("リネンシャツ（白 / M） × 1");
    expect(String(m["text"])).toContain(`${BANTO}/admin/shops/${SHOP}/orders/${ORDER}`);
  });

  it("お客様の宛先を読めないつなぎ方でも、運営者には送る", async () => {
    const b = banto(false);
    const deps = await setup(b, { scopes: ["orders:read"] });
    await enable(deps, "owner_order");
    await hook(deps, "d1", "order.paid", { order_id: ORDER });
    await processNotices(deps, 10);
    expect(b.seen).toHaveLength(1);
    expect(String(b.seen[0]!["text"])).toContain("お名前: お客様");
    expect(String(b.seen[0]!["text"])).not.toContain("guest@example.com");
  });

  it("試着のお申し込みを運営者に送る", async () => {
    const b = banto();
    const deps = await setup(b);
    await enable(deps, "owner_tryon");
    await hook(deps, "d1", "tryon.requested", { request_id: REQ, number: 3007, status: "requested" });
    await processNotices(deps, 10);
    expect(b.seen).toHaveLength(1);
    const m = b.seen[0]!;
    expect(m["to"]).toEqual(["owner@shop.example"]);
    expect(m["subject"]).toBe("【テストの店】お店で試着のお申し込みがありました（受付番号 3007）");
    expect(String(m["text"])).toContain("店舗: 渋谷店");
    expect(String(m["text"])).toContain("ご来店予定日: 12月5日（土）");
    expect(String(m["text"])).toContain(`${BANTO}/admin/shops/${SHOP}/modules/store-tryon/requests/${REQ}`);
  });

  it("運営者への知らせの宛先が無ければ送らずに失敗", async () => {
    const b = banto();
    const deps = await setup(b, { operator: "" });
    await enable(deps, "owner_order");
    await hook(deps, "d1", "order.paid", { order_id: ORDER });
    await processNotices(deps, 10);
    expect(b.seen).toHaveLength(0);
    expect((await sends(deps))[0]).toMatchObject({ status: "failed", result: "no_operator_email" });
  });

  it("order.created は運営者あてだけを送るショップでも受け取る（未入金の注文）", async () => {
    const b = banto();
    const deps = await setup(b);
    await enable(deps, "owner_order");
    await hook(deps, "d1", "order.created", { order_id: ORDER, payment_status: "unpaid" });
    expect(await sends(deps)).toEqual([{ kind: "owner_order", status: "pending", result: null }]);
  });
});
