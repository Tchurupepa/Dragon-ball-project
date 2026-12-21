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
  {
    version: 6,
    name: 'Inventário: itens do jogador (item e quantidade)',
    up(db) {
      db.exec(`CREATE TABLE inventario (
        discord_id TEXT NOT NULL, item TEXT NOT NULL, quantidade INTEGER NOT NULL CHECK (quantidade > 0), at INTEGER NOT NULL,
        PRIMARY KEY (discord_id, item)
      )`);
    },
  },
  {
    version: 7,
    name: 'Aparência do site: tema escolhido pelo jogador (vazio = tema padrão)',
    up(db) {
      db.exec('ALTER TABLE characters ADD COLUMN tema TEXT');
    },
  },
  {
    version: 8,
    name: 'Foto do Discord no topo do site: hash do avatar guardado na ficha (vazio = foto padrão)',
    up(db) {
      db.exec('ALTER TABLE characters ADD COLUMN avatar TEXT');
    },
  },
  {
    version: 9,
    name: 'Origem removida do RP: a origem antiga vai para legacy_origem e as colunas saem da ficha e do rascunho',
    up(db) {
      // nunca apagar dado: guarda o que cada ficha tinha antes de tirar as colunas (os atributos já gravados ficam como estão)
      db.exec('CREATE TABLE legacy_origem AS SELECT discord_id, origem FROM characters');
      db.exec('ALTER TABLE characters DROP COLUMN origem; ALTER TABLE sheet_sessions DROP COLUMN origem; ALTER TABLE sheet_sessions DROP COLUMN giros_origem;');
    },
  },
  {
    version: 10,
    name: 'Ficha: sorteio próprio da variante (giros de variante no rascunho)',
    up(db) {
      db.exec('ALTER TABLE sheet_sessions ADD COLUMN giros_variante INTEGER NOT NULL DEFAULT 3');
    },
  },
  {
    version: 11,
    name: 'Perfil: histórico de combates (uma linha por luta terminada; combate_id barra o registro duplo)',
    up(db) {
      db.exec(`
        CREATE TABLE combat_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT, combate_id TEXT NOT NULL UNIQUE, discord_id TEXT NOT NULL,
          inimigo TEXT NOT NULL, resultado TEXT NOT NULL CHECK (resultado IN ('vitoria', 'derrota', 'fuga')),
          xp INTEGER NOT NULL DEFAULT 0, rodadas INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL
        );
        CREATE INDEX combat_log_jogador ON combat_log (discord_id, at DESC);
      `);
    },
  },
  {
    version: 12,
    name: 'Atributos gastam pontos: atr_pontos guarda o que foi posto em cada atributo; via_atributo marca os nós pagos com esse saldo',
    up(db) {
      db.exec("ALTER TABLE characters ADD COLUMN atr_pontos TEXT NOT NULL DEFAULT '{}'; ALTER TABLE skill_owned ADD COLUMN via_atributo INTEGER NOT NULL DEFAULT 0;");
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
