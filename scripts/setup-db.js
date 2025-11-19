const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString = process.env.DATABASE_URL || 
  'postgresql://postgres:postgres@localhost:5432/order_engine';

const pool = new Pool({ connectionString });

async function setupDatabase() {
  try {
    console.log('Setting up database...');
    
    const migrationSQL = fs.readFileSync(
      path.join(__dirname, '../src/database/migrations/001_create_orders_table.sql'),
      'utf-8'
    );
    
    await pool.query(migrationSQL);
    console.log('✅ Database setup complete!');
    process.exit(0);
  } catch (error) {
    if (error.code === '42P07') {
      console.log('✅ Database tables already exist');
      process.exit(0);
    } else {
      console.error('❌ Error setting up database:', error);
      process.exit(1);
    }
  } finally {
    await pool.end();
  }
}

setupDatabase();

