import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true, // Trả lại config cũ của bạn
  
  // async headers() {
  //   return [
  //     {
  //       source: "/(.*)",
  //       headers: [
  //         {
  //           key: "Cross-Origin-Opener-Policy",
  //           value: "unsafe-none", // Đổi thành unsafe-none để trị dứt điểm Chrome
  //         },
  //       ],
  //     },
  //   ];
  // },
};

export default nextConfig;