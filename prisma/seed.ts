import "dotenv/config";
import { prisma } from "../src/server/db";
import { seedDemo } from "../src/server/seed";

seedDemo(prisma)
  .then((r) => {
    console.log(`Seed DEMO completado: ${r.users} usuarios, ${r.credentials} credenciales, ${r.jobs} ofertas (datos ficticios).`);
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
