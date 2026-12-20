export type Algorithm = "SHA1" | "SHA256" | "SHA512";
export type Digits = 6 | 8;

/** What is needed to make codes, as found in a QR code or a backup. */
export interface OtpDetails {
  name: string;
  username: string;
  /** Base32, upper case, without spaces or padding. */
  secret: string;
  algorithm: Algorithm;
  digits: Digits;
  /** Seconds each code is valid. */
  period: number;
}

export interface Account extends OtpDetails {
  id: string;
  workspaceId: string;
  pinned: boolean;
  createdAt: number;
}

export interface Workspace {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export type WorkspaceInput = Pick<Workspace, "name" | "color">;

/** What can change after an account was added. The secret and code settings are fixed. */
export type AccountChanges = Partial<Pick<Account, "name" | "username" | "pinned" | "workspaceId">>;

export interface AuthenticatorData {
  workspaces: Workspace[];
  accounts: Account[];
}

export type Change =
  | { type: "workspace.add"; workspace: Workspace }
  | { type: "workspace.update"; workspaceId: string; changes: Partial<WorkspaceInput> }
  | { type: "workspace.delete"; workspaceId: string }
  | { type: "account.add"; account: Account }
  | { type: "account.update"; accountId: string; changes: AccountChanges }
  | { type: "account.delete"; accountId: string };

/** A change the server does not have yet. */
export interface PendingChange {
  id: string;
  change: Change;
  /** Why the server refused it. It then waits for the user to try again or discard it. */
  error?: string;
}

/** Everything kept on the phone to work without the server. */
export interface Vault extends AuthenticatorData {
  version: 1;
  userId: string;
  /** Oldest first. */
  pending: PendingChange[];
}

export interface ImportSummary {
  added: number;
  duplicates: number;
  invalid: number;
}
