export interface Env {
  ADMIN_TELEGRAM_IDS?: string;
  BINANCE_API_KEY?: string;
  BINANCE_API_SECRET?: string;
  BINANCE_DEPOSIT_ADDRESS?: string;
  BINANCE_TRC20_ADDRESS?: string;
  BINANCE_BEP20_ADDRESS?: string;
  BINANCE_trc20_ADDRESS?: string;
  BINANCE_bep20_ADDRESS?: string;
  DB: D1Database;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  KEY_ENCRYPTION_SECRET: string;
  MINI_APP_URL?: string;
}

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface AppVariables {
  tgUser: TelegramUser;
}
