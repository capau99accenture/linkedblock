import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

/** Recreates prisma/test.db from the migrations before the suite runs. */
export default function setup() {
  const root = process.cwd();
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(path.join(root, "prisma", `test.db${suffix}`), { force: true });
  }
  execSync("npx prisma migrate deploy", {
    cwd: root,
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: "file:./prisma/test.db" },
  });
}
