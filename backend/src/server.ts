import { createApp } from "./app.ts";
import { closeDatabase, runMigrations } from "./config/db.ts";
import { env } from "./config/env.ts";
import { startServerMonitor, stopServerMonitor } from "./services/serverMonitor.service.ts";
import { logger } from "./utils/logger.ts";

try {
    runMigrations();
    logger.success("Database ready");
} catch (error) {
    logger.error("Could not prepare the database", error);
    process.exit(1);
}

const server = createApp().listen(env.PORT, (error) => {
    if (error) {
        logger.error(`Could not start on port ${env.PORT}: ${error.message}`);
        process.exit(1);
    }
    logger.success(`Aayam Hub backend listening on http://localhost:${env.PORT}`);
    startServerMonitor();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
        logger.info("Shutting down");
        stopServerMonitor();
        server.close(() => {
            closeDatabase();
            process.exit(0);
        });
        server.closeAllConnections();
    });
}
