#!/usr/bin/env node

const { existsSync } = require("node:fs");
const { spawn, spawnSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const net = require("node:net");
const path = require("node:path");

const root = __dirname;
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const isDev = process.argv.includes("--dev");
const host = process.env.HOST || "127.0.0.1";
const port = process.env.PORT || "3000";
const cronSecret = process.env.CRON_SECRET || randomBytes(24).toString("hex");
const checkIntervalMinutes = Math.max(1, Number(process.env.CHECK_INTERVAL_MINUTES || "30"));

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });

  if (result.error) {
    console.error(`Could not run ${command}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) process.exit(result.status || 1);
}

function assertPortAvailable() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", (error) => {
      if (error && error.code === "EADDRINUSE") {
        reject(new Error(`Port ${port} is already in use. Stop the old The Watcher server first, then start again.`));
        return;
      }
      reject(error);
    });
    server.once("listening", () => {
      server.close(resolve);
    });
    server.listen(Number(port), host);
  });
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 18) {
  console.error("The Watcher requires Node.js 18 or newer.");
  process.exit(1);
}

process.chdir(root);

if (!existsSync(path.join(root, "node_modules", "next"))) {
  console.log("Installing dependencies...");
  run(npm, ["install"]);
}

if (!isDev) {
  console.log("Building The Watcher...");
  run(npm, ["run", "build"]);
}

const mode = isDev ? "development" : "production";
console.log(`Starting The Watcher in ${mode} mode at http://${host}:${port}`);

const args = isDev
  ? ["run", "dev", "--", "--hostname", host, "--port", port]
  : ["run", "start", "--", "--hostname", host, "--port", port];

assertPortAvailable()
  .then(() => {
    const child = spawn(npm, args, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, HOST: host, PORT: port, CRON_SECRET: cronSecret },
    });

    let checkerInterval;

    async function runProductChecker() {
      if (process.env.DISABLE_LOCAL_CHECKER === "true") return;

      try {
        const response = await fetch(`http://${host}:${port}/api/check-products`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cronSecret}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ scheduled: true }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          console.warn(`Product checker failed with ${response.status}: ${data?.error || "unknown error"}`);
          return;
        }
        console.log(`Product checker: checked ${data.checked}, failed ${data.failed}, alerts ${data.alertsQueued}`);
      } catch (error) {
        console.warn(`Product checker could not run: ${error.message}`);
      }
    }

    const checkerDelay = Math.min(30_000, checkIntervalMinutes * 60_000);
    const checkerTimeout = setTimeout(() => {
      runProductChecker();
      checkerInterval = setInterval(runProductChecker, checkIntervalMinutes * 60_000);
    }, checkerDelay);

    child.on("error", (error) => {
      console.error(`Could not start The Watcher: ${error.message}`);
      process.exit(1);
    });

    child.on("exit", (code, signal) => {
      clearTimeout(checkerTimeout);
      if (checkerInterval) clearInterval(checkerInterval);
      if (signal) process.kill(process.pid, signal);
      process.exit(code || 0);
    });

    for (const signal of ["SIGINT", "SIGTERM"]) {
      process.on(signal, () => child.kill(signal));
    }
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
