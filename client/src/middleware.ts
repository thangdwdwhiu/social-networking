import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const token = request.cookies.get("token");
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
    response.cookies.set("token", "", { path: "/", maxAge: 0, expires: new Date(0) });
    response.cookies.delete("token");
    return response;
  }

  const isAuthPage = pathname === "/auth";

  if (!token && !isAuthPage) {
    return NextResponse.redirect(new URL("/auth", request.url));
  }

  if (token && isAuthPage) {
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