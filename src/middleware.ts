import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: { signIn: "/login" },
});

export const config = {
  // Protect everything except auth endpoints, login/signup, and static assets
  // (PWA manifest + icons must stay public so phones can install the app).
  matcher: [
    "/((?!api/auth|api/signup|login|signup|_next/static|_next/image|favicon\\.ico|icon\\.svg|manifest\\.json|sw\\.js|.*\\.png$).*)",
  ],
};
