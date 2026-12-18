import { createHash, randomBytes, randomUUID } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { db, type Executor } from "../config/db.ts";
import { env } from "../config/env.ts";
import { refreshTokens } from "../db/schema.ts";
import { HttpError } from "../utils/httpError.ts";

const ACCESS_TOKEN_SECONDS = 15 * 60;
const REFRESH_TOKEN_MS = 60 * 24 * 60 * 60 * 1000;

export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const signAccessToken = (userId: string) =>
    jwt.sign({}, env.JWT_SECRET, { algorithm: "HS256", subject: userId, expiresIn: ACCESS_TOKEN_SECONDS });

/** The user id in a valid access token, otherwise `null`. */
export function verifyAccessToken(token: string): string | null {
    try {
        const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
        return typeof payload === "object" && payload.sub ? payload.sub : null;
    } catch {
        return null;
    }
}

function insertRefreshToken(tx: Executor, userId: string, familyId: string) {
    const id = randomUUID();
    const token = randomBytes(32).toString("base64url");
    tx.insert(refreshTokens)
        .values({ id, userId, familyId, tokenHash: hashToken(token), expiresAt: Date.now() + REFRESH_TOKEN_MS })
        .run();
    return { id, token };
}

function revokeFamily(tx: Executor, familyId: string): void {
    tx.update(refreshTokens).set({ revokedAt: Date.now() }).where(eq(refreshTokens.familyId, familyId)).run();
}

/** Tokens for a new login. */
export function issueTokens(userId: string): TokenPair {
    db.delete(refreshTokens).where(lt(refreshTokens.expiresAt, Date.now())).run();
    const { token } = insertRefreshToken(db, userId, randomUUID());
    return { accessToken: signAccessToken(userId), refreshToken: token };
}

/**
 * Exchanges a refresh token for a new pair.
 *
 * A phone can lose the reply after the server has already replaced its token. So a used token is still
 * accepted while its replacement is unused; that replacement is then revoked. Using a token whose
 * replacement has been used, or a revoked one, means two parties hold the login, and all of its tokens are
 * revoked.
 */
export function rotateTokens(refreshToken: string): TokenPair {
    const rotated = db.transaction(
        (tx) => {
            const find = (condition: ReturnType<typeof eq>) => tx.select().from(refreshTokens).where(condition).get();

            const current = find(eq(refreshTokens.tokenHash, hashToken(refreshToken)));
            if (!current || current.expiresAt <= Date.now()) return null;

            const replacement = current.replacedById ? find(eq(refreshTokens.id, current.replacedById)) : undefined;
            // Return instead of throwing: an exception would roll the revocation back.
            if (current.revokedAt || replacement?.replacedById) {
                revokeFamily(tx, current.familyId);
                return null;
            }
            if (replacement) {
                tx.update(refreshTokens)
                    .set({ revokedAt: Date.now() })
                    .where(eq(refreshTokens.id, replacement.id))
                    .run();
            }

            const next = insertRefreshToken(tx, current.userId, current.familyId);
            tx.update(refreshTokens).set({ replacedById: next.id }).where(eq(refreshTokens.id, current.id)).run();
            return { userId: current.userId, token: next.token };
        },
        { behavior: "immediate" }
    );

    if (!rotated) throw new HttpError(401, "Your session has ended. Please sign in again.");
    return { accessToken: signAccessToken(rotated.userId), refreshToken: rotated.token };
}

/** Ends the login a refresh token belongs to. Unknown tokens are ignored. */
export function revokeTokens(refreshToken: string): void {
    const current = db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(refreshToken)))
        .get();
    if (current) revokeFamily(db, current.familyId);
}
