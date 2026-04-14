import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // クリックジャッキング対策
          { key: "X-Frame-Options", value: "DENY" },
          // MIMEスニッフィング対策
          { key: "X-Content-Type-Options", value: "nosniff" },
          // リファラー制限
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // HTTPSを強制（本番のみ有効）
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // カメラ・マイクは自分のオリジンのみ許可
          { key: "Permissions-Policy", value: "camera=(self), microphone=()" },
          // CSP: スクリプト・スタイルは自分のオリジンのみ、Gemini APIへの接続のみ許可
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              process.env.NODE_ENV === 'development'
                ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
                : "script-src 'self' 'unsafe-inline'", // 本番ではeval無効
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob:",               // カメラ画像(blob/data URL)を許可
              "connect-src 'self' https://generativelanguage.googleapis.com",
              "media-src 'self' blob:",                   // カメラ映像(blob URL)を許可
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      // 証明書ファイルへの直接アクセスをブロック
      {
        source: "/:path*.pem",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },

  async rewrites() {
    return [];
  },

  // .pem / .key ファイルを静的ファイルとして配信しない
  async redirects() {
    return [
      { source: "/:path*.pem", destination: "/404", permanent: false },
      { source: "/:path*.key", destination: "/404", permanent: false },
      { source: "/:path*.env", destination: "/404", permanent: false },
    ];
  },
};

export default nextConfig;
