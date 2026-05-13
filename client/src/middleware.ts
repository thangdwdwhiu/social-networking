import { NextRequest, NextResponse }
from "next/server";

export function middleware(
  request: NextRequest
) {

  const token = request.cookies.get("token");
  const pathname = request.nextUrl.pathname;
  const isAuthPage = pathname.startsWith("/auth");

  if (!token && !isAuthPage) {
    return NextResponse.redirect(
      new URL("/auth", request.url)
    );
  }

  if (token && isAuthPage) {
    return NextResponse.redirect(
      new URL("/", request.url)
    );
  }

  return NextResponse.next();
}

// export const config = {
//   // matcher: [
//   //   "/((?!_next|api|static|favicon.ico|robots.txt|auth).*)"
//   // ],
// };

export const config = {
  matcher: [
    "/",
    "/profile/:path*",
    "/chat/:path*",
    "/friends/:path*",
    "/settings/:path*",
    "/notifications",
    "/auth"
  ],
};