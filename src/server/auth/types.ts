export interface AuthUser { id: string; email: string; requestedUsername?: string }
export type SignUpResult = { status: "signed_in"; user: AuthUser } | { status: "confirm_email" };

/** Identity provider boundary: Supabase in live mode, local tables in local mode. */
export interface AuthProvider {
  currentUser(): Promise<AuthUser | null>;
  signUp(email: string, password: string, username: string): Promise<SignUpResult>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
}
