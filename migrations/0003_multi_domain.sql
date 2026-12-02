CREATE TABLE IF NOT EXISTS domain_pools (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  domain TEXT NOT NULL UNIQUE,
  tier TEXT NOT NULL DEFAULT 'FREE' CHECK (tier IN ('FREE', 'PRO', 'STANDBY')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FLAGGED')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT OR IGNORE INTO domain_pools (domain, tier, status) VALUES ('aiptv.xyz', 'FREE', 'ACTIVE');

ALTER TABLE merchants ADD COLUMN subdomain TEXT;
ALTER TABLE merchants ADD COLUMN domain_pool_id INTEGER DEFAULT 1;
ALTER TABLE merchants ADD COLUMN menu_mounted INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_merchants_subdomain ON merchants(subdomain);
