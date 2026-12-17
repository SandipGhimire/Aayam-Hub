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
}

export type LoginResult = TokenPair & { user: AuthUser };

/** What is kept to sign in again without a password. */
export interface AuthSession {
  refreshToken: string;
  user: AuthUser;
}
