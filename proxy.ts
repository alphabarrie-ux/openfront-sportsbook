import type { NextRequest } from "next/server";
import { handleDashboardRoutes, getAuthenticatedUser } from "@/features/dashboard/middleware";
import { handleStorefrontRoutes } from "@/features/storefront/middleware";
import { NextResponse } from "next/server";
import { isDashboardRoute } from "@/features/dashboard/lib/authFlow";
import { PREVIEW_COOKIE, previewAllowed } from "@/features/lionbet/preview-lock";

const dashboardPath = "/dashboard";

// Main middleware function that handles all routes
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // LionBet pre-launch lock (PREVIEW_PASSWORD): everything except /coming-soon, the unlock form and health checks
  // needs the team preview cookie. APIs get 401; pages show the coming-soon page. Nothing is indexed while locked.
  if (!(await previewAllowed(pathname, request.cookies.get(PREVIEW_COOKIE)?.value))) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "PREVIEW_LOCKED" }, { status: 401, headers: { "X-Robots-Tag": "noindex, nofollow" } });
    }
    const response = NextResponse.rewrite(new URL("/coming-soon", request.url));
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  // API routes pass through the lock above only; they keep their own authentication.
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }
  if (pathname === "/coming-soon") {
    return NextResponse.next();
  }

  // Get authenticated user once
  const { user, redirectToInit } = await getAuthenticatedUser(request);

  // If redirectToInit is true (no users exist) and user is on storefront, redirect to dashboard init
  if (redirectToInit && !isDashboardRoute(request.nextUrl.pathname, "init")) {
    return NextResponse.redirect(new URL(`${dashboardPath}/init`, request.url));
  }

  // Let each handler manage its own routes and logic
  const response = await handleDashboardRoutes(request, user, redirectToInit);
  
  // If dashboard handler didn't handle the route, pass to storefront
  if (!response) {
    return handleStorefrontRoutes(request, user);
  }
  
  return response;
}

export const config = {
  matcher: [
    // LionBet: API routes go through the preview lock too (see top of proxy()).
    "/api/:path*",
    "/((?!api|oauth|\\.well-known|_next/static|_next/image|favicon.svg|favicon.ico|icons|sw\\.js|offline\\.html|manifest\\.webmanifest|apple-icon\\.png|images|assets|png|svg|jpg|jpeg|gif|webp).*)",
  ],
};