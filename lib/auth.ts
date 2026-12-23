// Auth.js (NextAuth v4) configuration
// Using CredentialsProvider + JWT sessions (no PrismaAdapter needed — our User
// schema is custom and incompatible with the adapter's expected field names).

import { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { checkEmailCode, checkPassword } from "@/lib/services/sign-in";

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
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.role = (user as any).role as string;
      }
      return token;
    },

    async session({ session, token }) {
      if (token) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },

  pages: {
    signIn: "/sign-in",
  },
};
