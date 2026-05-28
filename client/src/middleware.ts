import { NextRequest, NextResponse } from "next/server";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE } from "@/lib/authCookies";

export function middleware(request: NextRequest) {
  const clientAuth = request.cookies.get(CLIENT_AUTH_COOKIE);
  const pathname = request.nextUrl.pathname;
  const searchParams = request.nextUrl.searchParams;

  console.log("cookies:", request.cookies.getAll());
  // Bỏ qua middleware cho các file tĩnh và API
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/static") ||
    pathname.match(/\.(.*)$/) // Bỏ qua file có đuôi (như .jpg, .svg, v.v.)
  ) {
    return NextResponse.next();
  }

  // Xóa cookie nếu được yêu cầu từ quá trình xử lý INVALID_SESSION
  if (searchParams.get("clear") === "1") {
    const response = NextResponse.redirect(new URL("/auth", request.url));
    response.cookies.set(CLIENT_AUTH_COOKIE, "", { path: "/", maxAge: 0, expires: new Date(0) });
    response.cookies.delete(CLIENT_AUTH_COOKIE);
    response.cookies.set(LEGACY_AUTH_COOKIE, "", { path: "/", maxAge: 0, expires: new Date(0) });
    response.cookies.delete(LEGACY_AUTH_COOKIE);
    return response;
  }

  const isAuthPage = pathname === "/auth" || pathname.startsWith("/auth/");

  if (!clientAuth && !isAuthPage) {
    return NextResponse.redirect(new URL("/auth", request.url));
  }

  if (clientAuth && isAuthPage && pathname === "/auth") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
};
