// TEMP: 리뉴얼 부트스트랩. 실제 구현 시 교체/삭제.
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ople",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
