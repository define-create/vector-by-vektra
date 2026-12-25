import { type DefaultSession, type DefaultJWT } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
      /** A Guest (#60): an Account with no email, kept on this device. */
      guest: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    role: string;
    guest?: boolean;
    /** Made by this sign-in (#56). */
    isNew?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    id: string;
    /** A hint for the Admin link and proxy.ts, from the Club's roles (#77). */
    role: string;
    /** When the hint was last read, in ms; it's read again after 5 minutes. */
    roleCheckedAt?: number;
    guest?: boolean;
    /** Ask for the Account's name before anything else (#56). */
    askForName?: boolean;
  }
}
