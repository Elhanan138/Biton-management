// הרצה: DATABASE_URL=... npm run db:setup  — יוצר/מעדכן את הטבלאות (בטוח להרצה חוזרת)
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL חסר'); process.exit(1); }
const sql = neon(url);
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const statements = schema
  .split(/;\s*\n/)
  .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
  .filter(Boolean);
for (const st of statements) await sql.query(st);
console.log(`✓ ${statements.length} פקודות הורצו. פתח את האתר ב-/setup ליצירת המנהל הראשון.`);
