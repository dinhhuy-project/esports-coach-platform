import { stat } from "node:fs/promises";
try {
  if (process.argv[2] === "worker") {
    if (Date.now() - (await stat("/tmp/esports-worker-health")).mtimeMs > 180000) process.exit(1);
  } else {
    const response = await fetch("http://127.0.0.1:3000/api/v1/health", {signal:AbortSignal.timeout(4000)});
    if (!response.ok) process.exit(1);
  }
} catch { process.exit(1); }
