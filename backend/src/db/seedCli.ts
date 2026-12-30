import 'dotenv/config';
import { closeDatabase, initDatabase } from './index';
import { seedDemoWorkoutsIfEmpty } from './seed';

async function main() {
  await initDatabase();
  const inserted = seedDemoWorkoutsIfEmpty(true);
  console.log(`Seeded ${inserted} sample morning walk/run sessions into SQLite.`);
  closeDatabase();
}

main().catch((err) => {
  console.error('Failed to seed database:', err);
  process.exit(1);
});
