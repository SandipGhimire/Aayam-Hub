import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./config/env.ts";
import { errorHandler, notFound } from "./middleware/error.ts";
import { requestLogger } from "./middleware/requestLogger.ts";
import { apiRoutes } from "./routes/index.ts";

/** The API without a listening server, so tests can start their own. */
export function createApp(): Express {
    const app = express();
    app.set("trust proxy", env.TRUST_PROXY);

    app.use(requestLogger);
    app.use(helmet());
    app.use(cors({ origin: env.CORS_ORIGINS }));
    app.use(express.json({ limit: "1mb" }));

    app.use("/api", apiRoutes());

    app.use(notFound);
    app.use(errorHandler);
    return app;
}
