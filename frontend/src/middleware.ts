import { NextResponse, type NextRequest } from "next/server";

// TODO: restore supabase.auth.getUser() route guards when re-enabling login
export async function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|ashen-press/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|css|js|html|woff2?)$).*)",
  ],
};
