import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const compiledServerPath = path.join(__dirname, "dist-server", "server.cjs");

if (!fs.existsSync(compiledServerPath)) {
  console.error(
    "[Talky Bean] Compiled server not found at dist-server/server.cjs. " +
      "Set Build command to 'npm run build' in your hosting settings so the frontend (dist/) and backend (dist-server/server.cjs) are built before startup."
  );
  process.exit(1);
}

process.env.NODE_ENV = process.env.NODE_ENV || "production";

const require = createRequire(import.meta.url);
require(compiledServerPath);
