import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { seedOfficialTemplates } from '../src/templates/official-templates';

async function main() {
  const connectionString = process.env['DATABASE_URL']?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run prisma/seed.ts');
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const result = await seedOfficialTemplates(prisma);
    console.log(
      `Seeded official templates (created=${result.created}, updated=${result.updated}, systems=${result.systems.join(', ')})`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Failed to seed official templates:', error);
  process.exitCode = 1;
});
