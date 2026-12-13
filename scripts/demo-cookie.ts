/** Dev helper: prints a DEMO session cookie for a seeded user e-mail (used by smoke checks). */
import "dotenv/config";
import { prisma } from "../src/server/db";
import { encodeSession, SESSION_COOKIE } from "../src/server/auth/session";

const email = process.argv[2] ?? "alejandro.martinez@demo.test";
prisma.user
  .findUniqueOrThrow({ where: { email } })
  .then((u) => console.log(`${SESSION_COOKIE}=${encodeSession(u.id)}`))
  .finally(() => prisma.$disconnect());
