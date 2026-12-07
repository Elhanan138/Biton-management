import 'server-only';
import { neon, types } from '@neondatabase/serverless';

// DATE (1082) מוחזר כמחרוזת YYYY-MM-DD — בלי זליגת אזורי זמן
types.setTypeParser(1082, (v) => v);

// שכבת מסד נתונים: Neon בייצור (DATABASE_URL), PGlite מקומי לפיתוח/בדיקות בלבד.
const g = globalThis;

async function getDriver() {
  if (g.__portalDb) return g.__portalDb;
  if (process.env.DATABASE_URL) {
    const client = neon(process.env.DATABASE_URL);
    g.__portalDb = { query: (text, params) => client.query(text, params) };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const pg = new PGlite(process.env.PGLITE_DIR || path.join(process.cwd(), '.pglite'), { parsers: { 1082: (v) => v } });
    const schema = fs.readFileSync(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8');
    await pg.exec(schema);
    g.__portalDb = { query: async (text, params) => (await pg.query(text, params)).rows };
  }
  return g.__portalDb;
}

export async function q(text, params = []) {
  const d = await getDriver();
  return d.query(text, params);
}

export async function one(text, params = []) {
  const rows = await q(text, params);
  return rows[0] || null;
}

// sql`select * from users where id = ${id}` → מערך שורות
export async function sql(strings, ...values) {
  let text = strings[0];
  for (let i = 0; i < values.length; i++) text += `$${i + 1}` + strings[i + 1];
  return q(text, values);
}
