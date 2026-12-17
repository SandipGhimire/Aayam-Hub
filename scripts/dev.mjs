/**
 * `pnpm dev`: runs the backend and the app on a connected Android phone together. `pnpm dev ios` uses iOS and
 * `pnpm dev web` a browser.
 * Wefter keeps the keyboard, so its shortcuts work. When one of the two stops, so does the other.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const platform = process.argv[2] ?? "android";
const folder = (name) => fileURLToPath(new URL(`../${name}/`, import.meta.url));

const backend = spawn(process.execPath, ["--env-file-if-exists=.env", "--watch", "src/server.ts"], {
    cwd: folder("backend"),
    stdio: ["ignore", "inherit", "inherit"],
});
const [command, args] = platform === "web" ? ["vite", []] : ["wefter", ["run", platform, "--watch"]];
const app = spawn(`node_modules/.bin/${command}`, args, {
    cwd: folder("frontend"),
    stdio: "inherit",
});

let stopping = false;
function stop(code) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    backend.kill();
    app.kill();
}

for (const child of [backend, app]) {
    child.on("exit", (code) => stop(code ?? 0));
    child.on("error", (error) => {
        console.error(error.message);
        stop(1);
    });
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
