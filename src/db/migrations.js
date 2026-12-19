// Migrações versionadas: cada uma roda uma vez, em transação. Nunca apague dado: tabela velha vira `legacy_*`.
// `version` cresce sempre; antes de publicar, confira se não colide com a do remoto (renumere a NOVA, nunca a publicada).
export const MIGRATIONS = [
  {
    version: 1,
    name: 'Ficha: rascunho (sheet_sessions), personagens, ledger de XP e pity por conta',
    up(db) {
      db.exec(`
        CREATE TABLE sheet_sessions (
          discord_id TEXT PRIMARY KEY,
          name TEXT NOT NULL, age INTEGER NOT NULL, story TEXT NOT NULL,
          origem TEXT NOT NULL, raca TEXT NOT NULL, talento TEXT, talento_raridade TEXT,
          giros_origem INTEGER NOT NULL, giros_raca INTEGER NOT NULL, giros_talento INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE characters (
          discord_id TEXT PRIMARY KEY,
          name TEXT NOT NULL, age INTEGER NOT NULL, story TEXT NOT NULL,
          origem TEXT NOT NULL, raca TEXT NOT NULL, talento TEXT, talento_raridade TEXT,
          grau TEXT NOT NULL, nivel INTEGER NOT NULL DEFAULT 1, xp INTEGER NOT NULL DEFAULT 0, pontos INTEGER NOT NULL DEFAULT 0,
          atributos TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE xp_ledger (
          discord_id TEXT NOT NULL, source TEXT NOT NULL, ref TEXT NOT NULL, amount INTEGER NOT NULL, at INTEGER NOT NULL,
          UNIQUE (discord_id, source, ref)
        );
        CREATE TABLE roll_pity (
          discord_id TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (discord_id, kind, key)
        );
      `);
    },
  },
  {
    version: 2,
    name: 'Combate: uma sessão viva por canal (JSON versionado) e uma por jogador',
    up(db) {
      db.exec(`
        CREATE TABLE combats (
          channel_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, state TEXT NOT NULL, updated_at INTEGER NOT NULL
        );
        CREATE UNIQUE INDEX combats_owner ON combats (owner_id);
      `);
    },
  },
  {
    version: 3,
    name: 'Site: habilidades compradas nas árvores (uma linha por nó; a chave primária barra a compra dupla)',
    up(db) {
      db.exec(`
        CREATE TABLE skill_owned (
          discord_id TEXT NOT NULL, tree_id TEXT NOT NULL, node_id TEXT NOT NULL,
          spent INTEGER NOT NULL, at INTEGER NOT NULL,
          PRIMARY KEY (discord_id, tree_id, node_id)
        );
      `);
    },
  },
  {
    version: 4,
    name: 'Recargas em dias (Zenkai): último uso por jogador',
    up(db) {
      db.exec('CREATE TABLE recargas (discord_id TEXT NOT NULL, chave TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (discord_id, chave))');
    },
  },
  {
    version: 5,
    name: 'Variantes de raça: coluna variante na ficha e no rascunho (ficha antiga ganha a variante mais comum da raça)',
    up(db) {
      db.exec('ALTER TABLE sheet_sessions ADD COLUMN variante TEXT; ALTER TABLE characters ADD COLUMN variante TEXT;');
      const padrao = { humano: 'artista_marcial', saiyajin: 'baixa', arcosiano: 'comum', namekusejin: 'cla_guerreiro' };
      for (const tabela of ['characters', 'sheet_sessions']) {
        for (const [raca, variante] of Object.entries(padrao)) db.prepare(`UPDATE ${tabela} SET variante = ? WHERE raca = ?`).run(variante, raca);
      }
    },
  },
];

export function migrate(db, migrations = MIGRATIONS) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
  const aplicadas = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version));
  const pendentes = migrations.filter((m) => !aplicadas.has(m.version)).sort((a, b) => a.version - b.version);
  for (const m of pendentes) {
    db.exec('BEGIN IMMEDIATE');
    try {
      m.up(db);
      db.prepare('INSERT INTO schema_migrations VALUES (?, ?, ?)').run(m.version, m.name, Date.now());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Migração ${m.version} (${m.name}) falhou: ${e.message}`);
    }
  }
  return pendentes.length;
}
