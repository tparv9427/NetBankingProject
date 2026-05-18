import sequelize from '../src/database';

async function main() {
  // Drop the stale backup table
  await sequelize.query("DROP TABLE IF EXISTS users_backup");
  console.log('Dropped users_backup');
  
  // Also drop any other backup tables
  const [tables] = await sequelize.query("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%backup%'") as any;
  for (const t of tables) {
    await sequelize.query(`DROP TABLE IF EXISTS "${t.name}"`);
    console.log('Dropped', t.name);
  }
  
  await sequelize.close();
  console.log('Done! Restart the server.');
}

main().catch(e => { console.error(e); process.exit(1); });
