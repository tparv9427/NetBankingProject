const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./banking.sqlite');

db.serialize(() => {
  // List all tables
  db.all("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name", [], (err, tables) => {
    if (err) return console.error(err);
    console.log('All tables:', tables.map(t => t.name));
  });

  // Drop the backup table that is blocking migration
  db.run('DROP TABLE IF EXISTS payment_links_backup', function(err) {
    if (err) console.error('Drop backup error:', err);
    else console.log('Dropped payment_links_backup table. Changes:', this.changes);
  });

  db.close(() => console.log('Done.'));
});
