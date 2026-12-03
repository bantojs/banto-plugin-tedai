/**
 * 取引の知らせ（注文のお知らせ）。Banto の同梱メールプラグインの代わりに、手代がお客様（会員もゲストも）にメールで送る。
 * 宣伝ではないので、案内メールの同意・お客様ごとの上限・夜は送らない時間・配信停止のリンクは使わない。
 * そのかわり宣伝を混ぜない（混ぜると特定電子メール法の広告メールになる。画面で注意する）。
 *
 * 知らせの種類と、どの出来事で送るか:
 *   received  ご注文の受付   order.paid（入金の記録で出たものを除く）・order.created（未入金の注文 = 代金引換など）
 *   paid      入金の確認     order.paid の入金の記録（recorded_payment）。既定は送らない（Banto の同梱プラグインも送らない）
 *   shipped   発送           order.shipped
 *   cancelled キャンセル     order.cancelled。既定は送らない
 *
 * お店で試着（Banto の同梱モジュール store_tryon）のお客様あての知らせ（Banto の「メール通知」の skip_tryon で Banto が止める分）:
 *   tryon_requested  お申し込みの受付        tryon.requested
 *   tryon_ready      ご試着いただけます      tryon.updated（ready）
 *   tryon_reminder   期限の前日のお知らせ    tryon.updated（ready・reminder）
 *   tryon_extended   取り置きの延長          tryon.updated（ready・extended）。延長のたびに 1 通（extend_count ごと）
 *   tryon_cancelled  お申し込みの取り消し    tryon.updated（cancelled）
 * 店舗あての知らせは Banto が送る（店舗のアドレスは外部プラグインに渡らない）。
 *
 * 運営者への知らせ（owner_order・owner_tryon）: 新しい注文・試着のお申し込みを、設定の「運営者への知らせ」の宛先にメールで送る。
 *   Banto の「メール通知」の「注文のメールを送らない」「試着のお客様あてを送らない」で止まる運営者への控えの代わり。
 *   お客様の知らせ（received・tryon_requested）と同じ出来事で、別の行として積む（お客様が「LINE だけ」でも送る）。
 *
 * お支払いのお願い（payment_reminder）: KOMOJU の未払いの予約に、Banto が 24 時間後に 1 回 checkout.payment_pending を出す（0181。
 * Banto の「お知らせの文面」で「お支払いのお願いを送る」を ON にしたショップだけ）。中身は 0182 の口で読む（src/notices/reminder.ts）。
 *
 * 差し込みと必ず入れるものは Banto の「お知らせの文面」（0154）にそろえる。受付と発送は明細（{{order_details}}）が必須。
 * 発送は Banto と同じく追跡番号（{{tracking}}、Banto 0172 の注文の tracking）も必須。番号の無い注文では、
 * ご注文の確認ページ（照会のページ）を案内する。
 */

export type NoticeKind = "received" | "paid" | "shipped" | "cancelled" | "tryon_requested" | "tryon_ready" | "tryon_reminder" | "tryon_extended" | "tryon_cancelled" | "payment_reminder" | "owner_order" | "owner_tryon";
/** だれあてか（お客様か、運営者か） */
export type NoticeAudience = "customer" | "owner";
export type NoticeGroup = "order" | "tryon" | "payment";

export const NOTICE_KINDS: { kind: NoticeKind; group: NoticeGroup; audience?: "owner"; label: string; when: string }[] = [
  { kind: "received", group: "order", label: "ご注文の受付", when: "お支払いが済んだとき（代金引換などの未入金の注文は、注文を確定したとき）" },
  { kind: "paid", group: "order", label: "入金の確認", when: "代金引換などの未入金の注文に、運営者が入金を記録したとき" },
  { kind: "shipped", group: "order", label: "発送", when: "Banto の管理画面で「発送済み」にしたとき" },
  { kind: "cancelled", group: "order", label: "キャンセル", when: "Banto の管理画面で「キャンセル」にしたとき" },
  { kind: "tryon_requested", group: "tryon", label: "試着のお申し込みの受付", when: "お客様がお店で試着を申し込んだとき" },
  { kind: "tryon_ready", group: "tryon", label: "ご試着いただけます", when: "店舗で「取り置き中」にしたとき（取り置きの期限つき）" },
  { kind: "tryon_reminder", group: "tryon", label: "お取り置きの期限の前日", when: "取り置きの期限の前日（Banto の試着の設定で送る時刻を決めたとき）" },
  { kind: "tryon_extended", group: "tryon", label: "お取り置きの延長", when: "お客様が会員ページで取り置きを延長したとき（延長のたびに）" },
  { kind: "tryon_cancelled", group: "tryon", label: "試着のお申し込みの取り消し", when: "お申し込みを取り消したとき" },
  { kind: "owner_order", group: "order", audience: "owner", label: "新しい注文（運営者あて）", when: "お支払いが済んだとき（代金引換などの未入金の注文は、注文を確定したとき）" },
  { kind: "owner_tryon", group: "tryon", audience: "owner", label: "試着のお申し込み（運営者あて）", when: "お客様がお店で試着を申し込んだとき" },
  { kind: "payment_reminder", group: "payment", label: "お支払いのお願い（KOMOJU）", when: "コンビニ払い・銀行振込などで、お申し込みから 24 時間たってもお支払いが無いとき（1 回だけ）" },
];

export const isNoticeKind = (v: string): v is NoticeKind => NOTICE_KINDS.some((k) => k.kind === v);
export const noticeLabel = (k: NoticeKind) => NOTICE_KINDS.find((x) => x.kind === k)!.label;
export const noticeGroup = (k: NoticeKind): NoticeGroup => NOTICE_KINDS.find((x) => x.kind === k)!.group;
export const noticeAudience = (k: NoticeKind): NoticeAudience => NOTICE_KINDS.find((x) => x.kind === k)!.audience ?? "customer";
/** 運営者あての知らせだけで使える差し込み（お客様のメールアドレスと、Banto の管理画面の注文・申し込みのページ） */
export const OWNER_PLACEHOLDERS = ["customer_email", "admin_url"] as const;

/** 差し込み（文字）。name は注文のお名前（無ければ「お客様」） */
export const NOTICE_PLACEHOLDERS = ["name", "shop", "order_number", "order_total", "order_url", "payment_method", "contact"] as const;
/** かたまりの差し込み（1 行に単独で） */
export const NOTICE_SLOTS = ["order_details", "tracking"] as const;

/** お店で試着の差し込み。name は申し込みのお名前。hold_until は取り置きの期限（受付・取り消しでは空）、visit は来店予定日の行（受付だけ） */
export const TRYON_PLACEHOLDERS = ["name", "shop", "tryon_number", "store_name", "hold_until", "visit", "contact", "shop_url"] as const;
/** お店で試着のかたまり（品目・店舗の住所と営業時間） */
export const TRYON_SLOTS = ["tryon_items", "store_info"] as const;

/** お支払いのお願いの差し込み。payment_link はお支払いに進む・取りやめる画面（ボタンやリンクの先にも使える） */
export const PAYMENT_PLACEHOLDERS = ["name", "shop", "total", "pay_until", "payment_method", "payment_link", "contact"] as const;
/** お支払いのお願いのかたまり（品目と合計） */
export const PAYMENT_SLOTS = ["items"] as const;

const PLACEHOLDERS_OF: Record<NoticeGroup, readonly string[]> = { order: NOTICE_PLACEHOLDERS, tryon: TRYON_PLACEHOLDERS, payment: PAYMENT_PLACEHOLDERS };
const SLOTS_OF: Record<NoticeGroup, readonly string[]> = { order: NOTICE_SLOTS, tryon: TRYON_SLOTS, payment: PAYMENT_SLOTS };
export const placeholdersFor = (k: NoticeKind): readonly string[] => (noticeAudience(k) === "owner" ? [...PLACEHOLDERS_OF[noticeGroup(k)], ...OWNER_PLACEHOLDERS] : PLACEHOLDERS_OF[noticeGroup(k)]);
export const slotsFor = (k: NoticeKind): readonly string[] => SLOTS_OF[noticeGroup(k)];

/** 必ず入れる差し込み（本文）。試着は Banto の「お知らせの文面」（0154）の決まりにそろえる */
export const REQUIRED: Record<NoticeKind, string[]> = {
  received: ["order_details"],
  paid: [],
  shipped: ["order_details", "tracking"],
  cancelled: [],
  tryon_requested: ["tryon_items", "store_info"],
  tryon_ready: ["hold_until", "tryon_items", "store_info"],
  tryon_reminder: ["hold_until", "tryon_items", "store_info"],
  tryon_extended: ["hold_until", "tryon_items", "store_info"],
  tryon_cancelled: ["tryon_number"],
  payment_reminder: ["payment_link"],
  owner_order: ["order_details"],
  owner_tryon: ["tryon_items"],
};

/** 出来事 → 知らせの種類（送らないものは null） */
export function kindOf(event: string, data: Record<string, unknown>): NoticeKind | null {
  switch (event) {
    case "order.created":
      // 決済の注文は order.paid と同時に出るので、受付は order.paid で送る。order.created で送るのは未入金の注文だけ
      return data["payment_status"] === "unpaid" ? "received" : null;
    case "order.paid":
      // 未入金の注文の入金の記録で出た order.paid には、受付を重ねて送らない（受付は注文のときに送っている）
      return data["recorded_payment"] === true ? "paid" : "received";
    case "order.shipped":
      return "shipped";
    case "order.cancelled":
      return "cancelled";
    case "checkout.payment_pending":
      return "payment_reminder";
    case "tryon.requested":
      return "tryon_requested";
    case "tryon.updated": {
      // Banto の同梱プラグインと同じ分け方（ready の前日のお知らせ・延長は状態が「取り置き中」のまま、印で分かれる）
      const status = data["status"];
      if (status === "ready") return data["reminder"] === true ? "tryon_reminder" : data["extended"] === true ? "tryon_extended" : "tryon_ready";
      if (status === "cancelled" && data["reminder"] !== true && data["extended"] !== true) return "tryon_cancelled";
      return null;
    }
    default:
      return null;
  }
}

/** 出来事 → 運営者あての知らせの種類（お客様あての受付と同じ出来事。送らないものは null） */
export function ownerKindOf(event: string, data: Record<string, unknown>): NoticeKind | null {
  const k = kindOf(event, data);
  return k === "received" ? "owner_order" : k === "tryon_requested" ? "owner_tryon" : null;
}

/** 知らせの種類を送るのに Banto から購読しておく出来事 */
export const EVENTS_FOR: Record<NoticeKind, string[]> = {
  received: ["order.paid", "order.created"],
  paid: ["order.paid"],
  shipped: ["order.shipped"],
  cancelled: ["order.cancelled"],
  tryon_requested: ["tryon.requested"],
  tryon_ready: ["tryon.updated"],
  tryon_reminder: ["tryon.updated"],
  tryon_extended: ["tryon.updated"],
  tryon_cancelled: ["tryon.updated"],
  payment_reminder: ["checkout.payment_pending"],
  owner_order: ["order.paid", "order.created"],
  owner_tryon: ["tryon.requested"],
};

export interface NoticeTemplate {
  kind: NoticeKind;
  enabled: boolean;
  format: "text" | "html";
  subject: string;
  body: string;
}

/** 既定の文面（Banto の同梱メールプラグインの文面にそろえる） */
export const DEFAULT_TEXTS: Record<NoticeKind, { subject: string; body: string }> = {
  received: {
    subject: "【{{shop}}】ご注文ありがとうございます（注文番号 {{order_number}}）",
    body: "{{name}} 様\n\nご注文を承りました。内容をご確認ください。\n\n{{order_details}}\n\nご注文の状況はこちらから確認できます。\n{{order_url}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  paid: {
    subject: "【{{shop}}】ご入金を確認しました（注文番号 {{order_number}}）",
    body: "{{name}} 様\n\nご注文（注文番号 {{order_number}}）のお支払い {{order_total}} を確認しました。ありがとうございます。\n\n{{order_url}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  shipped: {
    subject: "【{{shop}}】ご注文の商品を発送しました（注文番号 {{order_number}}）",
    body: "{{name}} 様\n\nご注文の商品を発送しました。到着までしばらくお待ちください。\n\n{{tracking}}\n\n{{order_details}}\n\nご注文の状況はこちらから確認できます。\n{{order_url}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  cancelled: {
    subject: "【{{shop}}】ご注文をキャンセルしました（注文番号 {{order_number}}）",
    body: "{{name}} 様\n\nご注文（注文番号 {{order_number}}）をキャンセルしました。お支払い済みの場合は、お支払いの方法で返金します。\n\n{{order_url}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  tryon_requested: {
    subject: "【{{shop}}】お店で試着のお申し込みを承りました（受付番号 {{tryon_number}}）",
    body: "{{name}} 様\n\nお店で試着のお申し込みを承りました。お支払いはご来店時に店舗でお願いします（ご試着だけでも大丈夫です）。\n{{visit}}\n店舗でご用意ができしだい、あらためてお知らせします。\n\n{{tryon_items}}\n\n{{store_info}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  tryon_ready: {
    subject: "【{{shop}}】{{store_name}}でご試着いただけます（受付番号 {{tryon_number}}）",
    body: "{{name}} 様\n\nお申し込みの商品を {{store_name}} にご用意しました。\n{{hold_until}}までお取り置きします。営業時間をご確認のうえ、お越しください。\n\n{{tryon_items}}\n\n{{store_info}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  tryon_reminder: {
    subject: "【{{shop}}】お取り置きは{{hold_until}}までです（受付番号 {{tryon_number}}）",
    body: "{{name}} 様\n\n{{store_name}}でお取り置きしている商品は、{{hold_until}}までです。営業時間をご確認のうえ、お越しください。\n\n{{tryon_items}}\n\n{{store_info}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  tryon_extended: {
    subject: "【{{shop}}】お取り置きの期限を延長しました（受付番号 {{tryon_number}}）",
    body: "{{name}} 様\n\n{{store_name}}でのお取り置きを{{hold_until}}まで延長しました。営業時間をご確認のうえ、お越しください。\n\n{{tryon_items}}\n\n{{store_info}}\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  tryon_cancelled: {
    subject: "【{{shop}}】お店で試着のお申し込みを取り消しました（受付番号 {{tryon_number}}）",
    body: "{{name}} 様\n\nお店で試着のお申し込み（受付番号 {{tryon_number}}）を取り消しました。\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
  owner_order: {
    subject: "【{{shop}}】新しい注文がありました（注文番号 {{order_number}}）",
    body: "新しい注文がありました。\n\nお名前: {{name}}\nメールアドレス: {{customer_email}}\nお支払い: {{payment_method}}\n\n{{order_details}}\n\n管理画面で見る:\n{{admin_url}}",
  },
  owner_tryon: {
    subject: "【{{shop}}】お店で試着のお申し込みがありました（受付番号 {{tryon_number}}）",
    body: "お店で試着のお申し込みがありました。\n\nお名前: {{name}}\nメールアドレス: {{customer_email}}\n店舗: {{store_name}}\n{{visit}}\n\n{{tryon_items}}\n\n管理画面で見る:\n{{admin_url}}",
  },
  payment_reminder: {
    subject: "【{{shop}}】お支払いのお願い（期限 {{pay_until}}）",
    body: "{{name}} 様\n\n{{shop}} でのお申し込みのお支払いが、まだ確認できていません。\nお支払いの期限は {{pay_until}} です。期限を過ぎると、お申し込みは取り消しになります。\n\n{{items}}\n\nお支払いに進む・お申し込みを取りやめる:\n{{payment_link}}\n\n行き違いでお支払いいただいていましたら、ご容赦ください。\n\nお問い合わせ: {{contact}}\n\n{{shop}}",
  },
};

/** 飾りあり（HTML）の既定の文面（決まった書き方。src/mail/html.ts） */
export const DEFAULT_HTML: Record<NoticeKind, string> = {
  received: "# ご注文ありがとうございます\n{{name}} 様\n\nご注文を承りました。内容をご確認ください。\n\n{{order_details}}\n\n[[ご注文の状況を見る]]({{order_url}})\n\nお問い合わせ: {{contact}}",
  paid: "# ご入金を確認しました\n{{name}} 様\n\nご注文（注文番号 {{order_number}}）のお支払い {{order_total}} を確認しました。ありがとうございます。\n\n[[ご注文の状況を見る]]({{order_url}})\n\nお問い合わせ: {{contact}}",
  shipped: "# ご注文の商品を発送しました\n{{name}} 様\n\n到着までしばらくお待ちください。\n\n{{tracking}}\n\n{{order_details}}\n\n[[ご注文の状況を見る]]({{order_url}})\n\nお問い合わせ: {{contact}}",
  cancelled: "# ご注文をキャンセルしました\n{{name}} 様\n\nご注文（注文番号 {{order_number}}）をキャンセルしました。お支払い済みの場合は、お支払いの方法で返金します。\n\n[[ご注文を見る]]({{order_url}})\n\nお問い合わせ: {{contact}}",
  tryon_requested: "# お店で試着のお申し込みを承りました\n{{name}} 様\n\nお支払いはご来店時に店舗でお願いします（ご試着だけでも大丈夫です）。\n{{visit}}\n店舗でご用意ができしだい、あらためてお知らせします。\n\n{{tryon_items}}\n\n## ご来店いただく店舗\n{{store_info}}\n\nお問い合わせ: {{contact}}",
  tryon_ready: "# {{store_name}}でご試着いただけます\n{{name}} 様\n\nお申し込みの商品をご用意しました。**{{hold_until}}まで**お取り置きします。営業時間をご確認のうえ、お越しください。\n\n{{tryon_items}}\n\n## ご来店いただく店舗\n{{store_info}}\n\nお問い合わせ: {{contact}}",
  tryon_reminder: "# お取り置きは{{hold_until}}までです\n{{name}} 様\n\n{{store_name}}でお取り置きしている商品は、**{{hold_until}}まで**です。営業時間をご確認のうえ、お越しください。\n\n{{tryon_items}}\n\n## ご来店いただく店舗\n{{store_info}}\n\nお問い合わせ: {{contact}}",
  tryon_extended: "# お取り置きの期限を延長しました\n{{name}} 様\n\n{{store_name}}でのお取り置きを**{{hold_until}}まで**延長しました。営業時間をご確認のうえ、お越しください。\n\n{{tryon_items}}\n\n## ご来店いただく店舗\n{{store_info}}\n\nお問い合わせ: {{contact}}",
  tryon_cancelled: "# お申し込みを取り消しました\n{{name}} 様\n\nお店で試着のお申し込み（受付番号 {{tryon_number}}）を取り消しました。\n\nお問い合わせ: {{contact}}",
  owner_order: "# 新しい注文がありました\nお名前: {{name}}\nメールアドレス: {{customer_email}}\nお支払い: {{payment_method}}\n\n{{order_details}}\n\n[[管理画面で見る]]({{admin_url}})",
  owner_tryon: "# お店で試着のお申し込みがありました\nお名前: {{name}}\nメールアドレス: {{customer_email}}\n店舗: {{store_name}}\n{{visit}}\n\n{{tryon_items}}\n\n[[管理画面で見る]]({{admin_url}})",
  payment_reminder: "# お支払いのお願い\n{{name}} 様\n\nお申し込みのお支払いが、まだ確認できていません。お支払いの期限は **{{pay_until}}** です。期限を過ぎると、お申し込みは取り消しになります。\n\n{{items}}\n\n[[お支払いに進む]]({{payment_link}})\n\nお支払いの方法を変えたいとき・お申し込みを取りやめるときも、上のボタンからお進みください。行き違いでお支払いいただいていましたら、ご容赦ください。\n\nお問い合わせ: {{contact}}",
};

export const defaultTemplate = (kind: NoticeKind): NoticeTemplate => ({ kind, enabled: false, format: "text", ...DEFAULT_TEXTS[kind] });

const placeholdersIn = (text: string) => [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]!);

/** 画面の値を確かめる。誤りは画面に出す文 */
export function checkTemplate(t: NoticeTemplate, parseErrors: string[]): string[] {
  const errors: string[] = [];
  if (!t.subject) errors.push("件名を入れてください");
  if (!t.body) errors.push("本文を入れてください");
  const slots = slotsFor(t.kind);
  const known = [...placeholdersFor(t.kind), ...slots] as readonly string[];
  const used = [...placeholdersIn(t.subject), ...placeholdersIn(t.body)];
  const unknown = [...new Set(used.filter((p) => !known.includes(p)))];
  if (unknown.length > 0) errors.push(`使えない差し込みがあります: ${unknown.map((u) => `{{${u}}}`).join(" ")}`);
  for (const p of placeholdersIn(t.subject)) if (slots.includes(p)) errors.push(`{{${p}}} は件名には使えません`);
  const inBody = placeholdersIn(t.body);
  for (const r of REQUIRED[t.kind]) {
    const n = inBody.filter((p) => p === r).length;
    if (n === 0) errors.push(`本文に {{${r}}} を必ず入れてください`);
    else if (n > 1 && slots.includes(r)) errors.push(`{{${r}}} は 1 回だけにしてください`);
  }
  errors.push(...parseErrors);
  return errors;
}
