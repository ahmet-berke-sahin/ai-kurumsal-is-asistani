import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Proxy (eski adıyla middleware): sayfa render edilmeden önce çalışır.
 *
 * Burada yalnızca "iyimser" bir kontrol yapılır: oturum çerezi var mı?
 * Çerezin geçerliliği burada DOĞRULANMAZ (veritabanına gitmez). Asıl
 * doğrulama her sayfa ve API'de sunucu tarafında `getSession()` ile yapılır.
 * Bu kontrol yalnızca giriş yapmamış kullanıcıyı hızlıca giriş sayfasına yönlendirir.
 */
const PUBLIC_PATHS = ["/giris", "/kayit", "/davet"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSessionCookie = Boolean(getSessionCookie(request));

  if (pathname === "/") {
    return NextResponse.redirect(new URL(hasSessionCookie ? "/genel-bakis" : "/giris", request.url));
  }

  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!isPublic && !hasSessionCookie) {
    const loginUrl = new URL("/giris", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  // API'ler kendi kimlik doğrulamasını yapar; statik dosyalar hariç tutulur.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
