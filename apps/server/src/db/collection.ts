import type { DatabaseSync, StatementSync } from 'node:sqlite';

interface Entity {
  id: string;
}

/**
 * A set of JSON documents. The data is small and always read whole, so one
 * generic table is simpler to evolve than a schema per entity.
 */
export class Collection<T extends Entity> {
  private readonly statements: Record<'get' | 'list' | 'put' | 'remove', StatementSync>;

  constructor(
    db: DatabaseSync,
    private readonly name: string,
  ) {
    this.statements = {
      get: db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?'),
      list: db.prepare(
        'SELECT data FROM documents WHERE collection = ? ORDER BY created_at DESC, rowid DESC',
      ),
      put: db.prepare(`
        INSERT INTO documents (collection, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
      `),
      remove: db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?'),
    };
  }

  get(id: string): T | undefined {
    const row = this.statements.get.get(this.name, id) as { data: string } | undefined;
    return row && (JSON.parse(row.data) as T);
  }

  /** Newest first. */
  list(): T[] {
    const rows = this.statements.list.all(this.name) as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as T);
  }

  put(entity: T): T {
    const now = new Date().toISOString();
    this.statements.put.run(this.name, entity.id, JSON.stringify(entity), now, now);
    return entity;
  }

  remove(id: string): boolean {
    return this.statements.remove.run(this.name, id).changes > 0;
  }
}
