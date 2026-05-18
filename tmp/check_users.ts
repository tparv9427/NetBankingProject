import sequelize from '../src/database';

async function main() {
  const [nullEmails] = await sequelize.query("SELECT id, email FROM users WHERE email IS NULL");
  console.log('Null emails:', JSON.stringify(nullEmails));
  
  const [allUsers] = await sequelize.query("SELECT id, email FROM users");
  console.log('All users:', JSON.stringify(allUsers));
  
  // Check if there's a users_backup table lingering
  const [tables] = await sequelize.query("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%backup%'");
  console.log('Backup tables:', JSON.stringify(tables));
  
  await sequelize.close();
}

main().catch(e => { console.error(e); process.exit(1); });
