export interface AuthUser {
  id: string;
  username: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface LoginInput {
  username: string;
  password: string;
  turnstileToken?: string;
}

export type LoginResult = TokenPair & { user: AuthUser };

/** What is kept to sign in again without a password. */
export interface AuthSession {
  /** `null` once the server ended the session. The user is kept, so that the app still opens offline. */
  refreshToken: string | null;
  user: AuthUser;
}
