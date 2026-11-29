"use client";
import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { faviconCandidates, faviconHasFailed, markFaviconFailed } from "@/lib/utils/favicon";
import type { Bookmark } from "@/types";

const subscribeProtocol = () => () => {};
const pageProtocol = () => window.location.protocol;
const serverProtocol = () => "https:";

type SiteIconProps = {
  bookmark: Pick<Bookmark, "title" | "url" | "customIcon">;
  enabled: boolean;
  useGoogle?: boolean;
};

export function SiteIcon({ bookmark, enabled, useGoogle = false }: SiteIconProps) {
  const protocol = useSyncExternalStore(subscribeProtocol, pageProtocol, serverProtocol);
  const candidates = [bookmark.customIcon, ...faviconCandidates(bookmark.url, { enabled, useGoogle, pageProtocol: protocol })].filter((url): url is string => !!url);
  // 候補や取得設定の変更でローカルな読込状態をリセットする。
  return <IconImage key={JSON.stringify(candidates)} candidates={candidates} initial={Array.from(bookmark.title)[0]?.toLocaleUpperCase() ?? "?"} />;
}

function IconImage({ candidates, initial }: { candidates: string[]; initial: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const source = candidates.find((url) => !failed.includes(url) && !faviconHasFailed(url));
  const visible = !!source && loaded === source;
  return <span className={`favicon ${visible ? "has-image" : ""}`} aria-hidden="true">
    {!visible && <span>{initial}</span>}
    {source && <Image
      key={source}
      unoptimized
      src={source}
      alt=""
      width={32}
      height={32}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{ position: "absolute", objectFit: "contain", opacity: visible ? 1 : 0 }}
      onLoad={() => setLoaded(source)}
      onError={() => {
        markFaviconFailed(source);
        setFailed((previous) => previous.includes(source) ? previous : [...previous, source]);
      }}
    />}
  </span>;
}
