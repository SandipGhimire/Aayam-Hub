import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../config/db.ts";
import { authWorkspaces, refreshTokens, users } from "../db/schema.ts";
import type { LoginInput, NewUserInput } from "../schemas/auth.schema.ts";
import { HttpError } from "../utils/httpError.ts";
import { issueTokens, type TokenPair } from "./token.service.ts";

const BCRYPT_COST = 12;

/** Compared against when the username is unknown, so both failures take equally long. */
const unknownUserHash = bcrypt.hashSync(randomUUID(), BCRYPT_COST);

export interface PublicUser {
    id: string;
    username: string;
}

export type Session = TokenPair & { user: PublicUser };

const findByUsername = (username: string) => db.select().from(users).where(eq(users.username, username)).get();

/** Creates a user with a first workspace, "Default". */
export async function createUser({ username, password }: NewUserInput): Promise<PublicUser> {
    const user = { id: randomUUID(), username, passwordHash: await bcrypt.hash(password, BCRYPT_COST) };

    db.transaction(
        (tx) => {
            const taken = tx.select({ id: users.id }).from(users).where(eq(users.username, username)).get();
            if (taken) {
                throw new HttpError(409, "This username is taken.");
            }
            tx.insert(users).values(user).run();
            tx.insert(authWorkspaces)
                .values({ id: randomUUID(), userId: user.id, name: "Default", color: "#7ec1f0" })
                .run();
        },
        { behavior: "immediate" }
    );

    return { id: user.id, username };
}

/** The app's only user, or `undefined` before `pnpm user:set` or the seeder has run. */
export function getOnlyUser(): PublicUser | undefined {
    const found = db.select({ id: users.id, username: users.username }).from(users).limit(2).all();
    if (found.length > 1) throw new HttpError(409, "The database has more than one user.");
    return found[0];
}

/** Creates the only user, or gives the existing one a new login. Its data stays, and every device is signed out. */
export async function setOnlyUser(input: NewUserInput): Promise<PublicUser> {
    const current = getOnlyUser();
    if (!current) return createUser(input);

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
    db.transaction((tx) => {
        tx.update(users).set({ username: input.username, passwordHash }).where(eq(users.id, current.id)).run();
        tx.update(refreshTokens).set({ revokedAt: Date.now() }).where(eq(refreshTokens.userId, current.id)).run();
    });
    return { id: current.id, username: input.username };
}

export async function login({ username, password }: LoginInput): Promise<Session> {
    const user = findByUsername(username);
    const matches = await bcrypt.compare(password, user?.passwordHash ?? unknownUserHash);
    if (!user || !matches) throw new HttpError(401, "Wrong username or password.");
    return { user: { id: user.id, username: user.username }, ...issueTokens(user.id) };
}

export function getUser(userId: string): PublicUser {
    const user = db.select({ id: users.id, username: users.username }).from(users).where(eq(users.id, userId)).get();
    if (!user) throw new HttpError(401, "Please sign in.");
    return user;
}
