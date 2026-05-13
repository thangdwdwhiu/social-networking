// src/actions/auth.ts
"use server"; // BẮT BUỘC PHẢI CÓ DÒNG NÀY Ở ĐẦU FILE

import { cookies } from 'next/headers';

export default async function loginAction(tokenFromBackend: string) {
  // 1. Phải có await vì cookies() bây giờ là Promise
  const cookieStore = await cookies(); 

  // 2. Bây giờ bạn có thể gọi .set() bình thường mà không bị lỗi TypeScript
//   cookieStore.set('token', tokenFromBackend, {
//     httpOnly: true,
//     secure: process.env.NODE_ENV === 'production',
//     sameSite: 'lax',
//     path: '/',
//     maxAge: 7 * 24 * 60 * 60, // 7 ngày
//   });
console.log(cookieStore.get("token")?.value)
  
}