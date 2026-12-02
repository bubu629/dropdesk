-- 1. 给商品表增加付费群组字段（不为空即代表付费入群商品）
ALTER TABLE products ADD COLUMN group_chat_id TEXT;
ALTER TABLE products ADD COLUMN duration_days INTEGER DEFAULT 30;

-- 2. 付费入群订阅记录表（供 Cron 定时踢人使用）
CREATE TABLE IF NOT EXISTS group_subscriptions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  merchant_id TEXT NOT NULL,
  buyer_telegram_id INTEGER NOT NULL,
  chat_id TEXT NOT NULL,
  invite_link TEXT,
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'KICKED', 'EXPIRED')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_group_subs_expire ON group_subscriptions(status, expires_at);

-- 3. 客户虚拟 USDT 钱包表（金额单位：1 USDT = 10000，避免浮点精度问题）
CREATE TABLE IF NOT EXISTS usdt_wallets (
  telegram_user_id INTEGER PRIMARY KEY,
  balance_micro INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- 4. Binance 充值订单表（唯一小数金额匹配）
CREATE TABLE IF NOT EXISTS binance_deposits (
  id TEXT PRIMARY KEY,
  telegram_user_id INTEGER NOT NULL,
  expected_amount_micro INTEGER NOT NULL,
  network TEXT NOT NULL DEFAULT 'TRC20',
  tx_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CREDITED', 'EXPIRED')),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_binance_dep_status ON binance_deposits(status, expires_at);

-- 5. 虚拟 USDT 提现申请表
CREATE TABLE IF NOT EXISTS usdt_withdrawals (
  id TEXT PRIMARY KEY,
  telegram_user_id INTEGER NOT NULL,
  amount_micro INTEGER NOT NULL,
  to_address TEXT NOT NULL,
  network TEXT NOT NULL DEFAULT 'TRC20',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'REJECTED')),
  tx_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
