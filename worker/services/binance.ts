import type { Env } from '../types';

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function syncBinanceDeposits(env: Env): Promise<void> {
  const now = Date.now();
  // 1. 先清理已过期的待支付充值单
  await env.DB.prepare(
    `UPDATE binance_deposits SET status = 'EXPIRED' WHERE status = 'PENDING' AND expires_at <= ?1`
  ).bind(now).run();

  if (!env.BINANCE_API_KEY || !env.BINANCE_API_SECRET) return;

  const { results: pending } = await env.DB.prepare(
    `SELECT * FROM binance_deposits WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT 30`
  ).all<any>();

  if (!pending.length) return;

  try {
    const query = `coin=USDT&status=1&limit=20&timestamp=${now}`;
    const signature = await hmacSha256Hex(env.BINANCE_API_SECRET, query);
    const resp = await fetch(
      `https://api.binance.com/sapi/v1/capital/deposit/hisrec?${query}&signature=${signature}`,
      { headers: { 'X-MBX-APIKEY': env.BINANCE_API_KEY } }
    );
    if (!resp.ok) return;
    const deposits = await resp.json<any[]>();
    if (!Array.isArray(deposits)) return;

    for (const d of deposits) {
      const txId = String(d.txId || d.id || '');
      if (!txId) continue;
      const amountMicro = Math.round(parseFloat(d.amount) * 10000);
      const insertTime = Number(d.insertTime || 0);

      // 按唯一小数金额匹配未过期订单
      const matched = pending.find(
        (p) =>
          p.status === 'PENDING' &&
          p.expected_amount_micro === amountMicro &&
          insertTime >= p.created_at - 60_000
      );
      if (!matched) continue;

      const exists = await env.DB.prepare(
        `SELECT id FROM binance_deposits WHERE tx_id = ?1`
      ).bind(txId).first();
      if (exists) continue;

      matched.status = 'CREDITED';
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE binance_deposits SET status = 'CREDITED', tx_id = ?1 WHERE id = ?2 AND status = 'PENDING'`
        ).bind(txId, matched.id),
        env.DB.prepare(
          `INSERT INTO usdt_wallets (telegram_user_id, balance_micro, updated_at)
           VALUES (?1, ?2, ?3)
           ON CONFLICT(telegram_user_id) DO UPDATE SET
             balance_micro = balance_micro + excluded.balance_micro,
             updated_at = excluded.updated_at`
        ).bind(matched.telegram_user_id, matched.expected_amount_micro, now),
      ]);
    }
  } catch (_) {}
}
