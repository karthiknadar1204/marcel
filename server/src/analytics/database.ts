import { neon } from '@neondatabase/serverless';
import '../config/db';

const sql = neon(process.env.DATABASE_URL!, {fullResults:true});

function rows(result: {fields: {name:string; dataTypeID:number}[]; rows: Record<string, unknown>[]}) {
  const numbers = result.fields.filter(field => field.dataTypeID === 20 || field.dataTypeID === 1700);
  for (const row of result.rows) {
    for (const {name} of numbers) {
      if (row[name] != null) row[name] = Number(row[name]);
    }
  }
  return result.rows;
}

export class Statement {
  constructor(readonly text: string, readonly values: unknown[]) {}

  bind(...values: unknown[]) {
    return new Statement(this.text, values);
  }

  query() {
    let position = 0;
    const text = this.text.replace(/\?/g, () => '$' + ++position);
    if (position !== this.values.length) throw new Error('Unexpected parameter count');
    return sql.query(text, this.values);
  }

  async all<T = Record<string, unknown>>() {
    return { results: rows(await this.query()) as T[] };
  }

  async first<T = Record<string, unknown>>() {
    return (await this.all<T>()).results[0] ?? null;
  }

  async run() {
    await this.query();
  }
}

export const analyticsDb = {
  prepare: (text: string) => new Statement(text, []),
  async batch<T = Record<string, unknown>>(statements: Statement[]) {
    if (!statements.length) return [];
    const batch = await sql.transaction(statements.map(statement => statement.query()));
    return batch.map(result => ({ results: rows(result) as T[] }));
  },
};

export type AnalyticsDatabase = typeof analyticsDb;
export const analyticsEnv = { DB: analyticsDb, SUPPORT_EMAIL: undefined };
