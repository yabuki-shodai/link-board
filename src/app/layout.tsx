import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LinkBoard | いつものサイトを、ひとつに。",
  description: "よく使うサイトを登録・分類し、すばやくアクセス。ブラウザ内だけで完結するブックマーク管理アプリ。",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ja"><body>{children}</body></html>;
}
