import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isBlockedEmail, onSignIn } from "@/lib/db";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // blocked accounts cannot sign in
    async signIn({ user }) {
      if (user.email && (await isBlockedEmail(user.email).catch(() => false))) return "/login?error=blocked";
      // register the account and hand out "log in during this period" rewards
      if (user.email) await onSignIn(user.email).catch(() => {});
      return true;
    },
  },
});
