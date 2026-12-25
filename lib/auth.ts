// Auth.js (NextAuth v4) configuration
// Using CredentialsProvider + JWT sessions (no PrismaAdapter needed — our User
// schema is custom and incompatible with the adapter's expected field names).

import { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { checkEmailCode, checkEmailLink, checkGuestSecret, checkPassword, refreshRoleHint } from "@/lib/services/sign-in";
import { guestSecretFromCookieHeader } from "@/lib/guests";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },

  // Each way of signing in only asks the sign-in service (lib/services/sign-in.ts).
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        return checkPassword(credentials.email, credentials.password);
      },
    }),
    CredentialsProvider({
      id: "email-code",
      name: "email code",
      credentials: {
        email: { label: "Email", type: "email" },
        code: { label: "Code", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.code) return null;
        return checkEmailCode(credentials.email, credentials.code);
      },
    }),
    // The link in the sign-in email (#55): its page sends the token.
    CredentialsProvider({
      id: "email-link",
      name: "email link",
      credentials: { token: { label: "Token", type: "text" } },
      async authorize(credentials) {
        if (!credentials?.token) return null;
        return checkEmailLink(credentials.token);
      },
    }),
    // A Guest signing back in (#60): the secret is in an http-only cookie,
    // so it's read from the request, never sent by the page.
    CredentialsProvider({
      id: "guest",
      name: "guest",
      credentials: {},
      async authorize(_credentials, req) {
        const cookie = (req?.headers as Record<string, string | undefined> | undefined)?.cookie;
        const secret = guestSecretFromCookieHeader(cookie);
        return secret ? checkGuestSecret(secret) : null;
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.roleCheckedAt = Date.now();
        token.guest = user.guest ?? false;
        // An Account made by this sign-in is asked for its name once (#56).
        token.askForName = user.isNew ?? false;
      }
      // The name page clears it once the name is given. Nothing else in the
      // token can be changed from the browser.
      if (trigger === "update" && (session as { nameGiven?: unknown } | undefined)?.nameGiven === true) {
        token.askForName = false;
      }
      // Admin is read from the Club's roles (#77); the hint follows within
      // minutes, and at once when the Account switches Clubs (#78).
      const clubSwitched = trigger === "update" && (session as { clubSwitched?: unknown } | undefined)?.clubSwitched === true;
      if (!user && token.id) return refreshRoleHint(token, new Date(), { force: clubSwitched });
      return token;
    },

    async session({ session, token }) {
      if (token) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.guest = token.guest ?? false;
      }
      return session;
    },
  },

  pages: {
    signIn: "/sign-in",
  },
};
