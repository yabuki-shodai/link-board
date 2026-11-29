import { urlSchema } from "../validation/data";

const PRIVATE_LABELS = new Set([
  "localhost", "local", "localdomain", "internal", "intranet", "corp", "lan",
  "home", "private", "test", "invalid", "onion", "arpa", "alt",
  "svc", "cluster", "ts", "i2p",
]);

/** DNS解決を行わず判定できる内部名・IPを除外する。IPは公開IPも送信しない。 */
export function canSendHostnameToGoogle(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  const labels = host.split(".");
  if (labels.at(-1) === "example" || labels.length < 2 || host.includes(":") || /^[\d.]+$/.test(host)) return false;
  if (labels.some((label) => PRIVATE_LABELS.has(label))) return false;
  // 公開DNS名の書式に制限する。URL APIで正規化されたpunycodeにも対応。
  return host.length <= 253 && labels.every((label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(label)) && /^[a-z]{2,63}$/.test(labels.at(-1)!);
}

export type FaviconOptions = {
  enabled: boolean;
  useGoogle: boolean;
  pageProtocol?: string;
};

export function faviconCandidates(input: string, { enabled, useGoogle, pageProtocol = "https:" }: FaviconOptions): string[] {
  if (!enabled) return [];
  const parsed = urlSchema.safeParse(input);
  if (!parsed.success) return [];
  const url = new URL(parsed.data);
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  url.hostname = hostname;
  // HTTPSページからHTTP画像を送らない。元サイトがHTTPのみなら次の候補へ進む。
  if (pageProtocol === "https:" && url.protocol === "http:") url.protocol = "https:";
  const candidates = [`${url.origin}/favicon.ico`];
  if (useGoogle && canSendHostnameToGoogle(hostname)) {
    candidates.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`);
  }
  return candidates;
}

// 同一ページ内の別カード・再マウントで既知の失敗URLを繰り返し取得しない。
// ブラウザ標準の画像キャッシュと併用し、画像本体をlocalStorageへは保存しない。
const failures = new Set<string>();
const MAX_FAILURES = 512;
export function faviconHasFailed(url: string): boolean { return failures.has(url); }
export function markFaviconFailed(url: string): void {
  if (!/^https?:\/\//.test(url)) return;
  if (failures.size >= MAX_FAILURES && !failures.has(url)) failures.delete(failures.values().next().value!);
  failures.add(url);
}
