import { Hono } from 'hono';
import type { Env, AppVariables } from '../types';
import { telegramAuth } from '../middleware/telegramAuth';
import { genId } from '../services/crypto';

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();
app.use('*', telegramAuth);

function isAdmin(env: Env, tgUserId: number): boolean {
  const raw = env.ADMIN_TELEGRAM_IDS || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(String(tgUserId));
}

async function notifyTgUser(botToken: string | undefined, chatId: number, text: string) {
  if (!botToken) return;
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
  }).catch(() => {});
}

// 查询虚拟 USDT 余额与充提记录
app.get('/', async (c) => {
  const tgUser = c.get('tgUser');
  const wallet = await c.env.DB.prepare(
    `SELECT balance_micro, updated_at FROM usdt_wallets WHERE telegram_user_id = ?1`
  ).bind(tgUser.id).first<{ balance_micro: number; updated_at: number }>();

  const { results: deposits } = await c.env.DB.prepare(
    `SELECT id, expected_amount_micro, network, status, expires_at, created_at
     FROM binance_deposits WHERE telegram_user_id = ?1 ORDER BY created_at DESC LIMIT 10`
  ).bind(tgUser.id).all<any>();

  const { results: withdrawals } = await c.env.DB.prepare(
    `SELECT id, amount_micro, to_address, network, status, tx_id, created_at
     FROM usdt_withdrawals WHERE telegram_user_id = ?1 ORDER BY created_at DESC LIMIT 10`
  ).bind(tgUser.id).all<any>();

  const trc20 = c.env.BINANCE_TRC20_ADDRESS || c.env.BINANCE_trc20_ADDRESS || c.env.BINANCE_DEPOSIT_ADDRESS || '';
  const bep20 = c.env.BINANCE_BEP20_ADDRESS || c.env.BINANCE_bep20_ADDRESS || '';

  return c.json({
    ok: true,
    data: {
      is_admin: isAdmin(c.env, tgUser.id),
      balance_usdt: ((wallet?.balance_micro || 0) / 10000).toFixed(4),
      balance_micro: wallet?.balance_micro || 0,
      deposit_address: trc20,
      deposit_addresses: { TRC20: trc20, BEP20: bep20 },
      deposits,
      withdrawals,
    },
  });
});

// 创建 Binance 唯一小数金额充值单
app.post('/deposit', async (c) => {
  const tgUser = c.get('tgUser');
  const body = await c.req.json<{ amount_usdt?: number; network?: string }>();
  const baseUsdt = Math.floor(Number(body.amount_usdt || 0));
  if (baseUsdt < 1 || baseUsdt > 100000) {
    return c.json({ ok: false, error: { code: 'INVALID_AMOUNT', message: '充值金额需在 1 ~ 100000 USDT 之间' } }, 400);
  }

  const network = body.network === 'BEP20' ? 'BEP20' : 'TRC20';
  const depositAddress =
    network === 'BEP20'
      ? c.env.BINANCE_BEP20_ADDRESS || c.env.BINANCE_bep20_ADDRESS
      : c.env.BINANCE_TRC20_ADDRESS || c.env.BINANCE_trc20_ADDRESS || c.env.BINANCE_DEPOSIT_ADDRESS;

  if (!depositAddress) {
    return c.json({ ok: false, error: { code: 'NOT_CONFIGURED', message: `平台暂未配置 ${network} 收款地址` } }, 503);
  }

  const now = Date.now();
  const expiresAt = now + 30 * 60 * 1000;
  let expectedMicro = 0;

  for (let i = 0; i < 10; i++) {
    const suffix = Math.floor(1 + Math.random() * 999);
    const candidate = baseUsdt * 10000 + suffix;
    const conflict = await c.env.DB.prepare(
      `SELECT id FROM binance_deposits WHERE status = 'PENDING' AND expected_amount_micro = ?1 AND expires_at > ?2`
    ).bind(candidate, now).first();
    if (!conflict) {
      expectedMicro = candidate;
      break;
    }
  }
  if (!expectedMicro) {
    return c.json({ ok: false, error: { code: 'BUSY', message: '当前充值人数较多，请稍后重试' } }, 429);
  }

  const id = genId('dep');
  await c.env.DB.prepare(
    `INSERT INTO binance_deposits (id, telegram_user_id, expected_amount_micro, network, status, expires_at, created_at)
     VALUES (?1, ?2, ?3, ?4, 'PENDING', ?5, ?6)`
  ).bind(id, tgUser.id, expectedMicro, network, expiresAt, now).run();

  return c.json({
    ok: true,
    data: {
      id,
      deposit_address: depositAddress,
      network,
      expected_amount_usdt: (expectedMicro / 10000).toFixed(4),
      expires_at: expiresAt,
    },
  });
});

// 客户发起虚拟 USDT 提现申请（原子扣减余额）
app.post('/withdraw', async (c) => {
  const tgUser = c.get('tgUser');
  const body = await c.req.json<{ amount_usdt?: number; to_address?: string; network?: string }>();
  const amountMicro = Math.round(Number(body.amount_usdt || 0) * 10000);
  const toAddress = String(body.to_address || '').trim();
  const network = body.network === 'BEP20' ? 'BEP20' : 'TRC20';

  if (amountMicro < 100000) {
    return c.json({ ok: false, error: { code: 'MIN_WITHDRAW', message: '最低提现金额为 10 USDT' } }, 400);
  }
  if (toAddress.length < 20) {
    return c.json({ ok: false, error: { code: 'INVALID_ADDRESS', message: '请输入有效的收款钱包地址' } }, 400);
  }

  const now = Date.now();
  const res = await c.env.DB.prepare(
    `UPDATE usdt_wallets
     SET balance_micro = balance_micro - ?1, updated_at = ?2
     WHERE telegram_user_id = ?3 AND balance_micro >= ?1`
  ).bind(amountMicro, now, tgUser.id).run();

  if (!res.meta.changes) {
    return c.json({ ok: false, error: { code: 'INSUFFICIENT_BALANCE', message: '虚拟 USDT 余额不足' } }, 400);
  }

  const id = genId('wdw');
  await c.env.DB.prepare(
    `INSERT INTO usdt_withdrawals (id, telegram_user_id, amount_micro, to_address, network, status, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, 'PENDING', ?6, ?6)`
  ).bind(id, tgUser.id, amountMicro, toAddress, network, now).run();

  return c.json({
    ok: true,
    data: { id, amount_usdt: (amountMicro / 10000).toFixed(4), to_address: toAddress, network, status: 'PENDING' },
  });
});

// ================= 管理员提现审核接口 =================

// 获取全站提现列表（待审核置顶）
app.get('/admin/withdrawals', async (c) => {
  const tgUser = c.get('tgUser');
  if (!isAdmin(c.env, tgUser.id)) {
    return c.json({ ok: false, error: { code: 'FORBIDDEN', message: '无管理员权限' } }, 403);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT * FROM usdt_withdrawals
     ORDER BY CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END, created_at DESC
     LIMIT 50`
  ).all<any>();

  return c.json({ ok: true, data: results });
});

// 审核通过并标记已打款
app.post('/admin/withdrawals/:id/approve', async (c) => {
  const tgUser = c.get('tgUser');
  if (!isAdmin(c.env, tgUser.id)) {
    return c.json({ ok: false, error: { code: 'FORBIDDEN', message: '无管理员权限' } }, 403);
  }

  const id = c.req.param('id');
  const body = await c.req.json<{ tx_id?: string }>().catch(() => ({ tx_id: '' }));
  const txId = String(body.tx_id || '').trim() || null;
  const now = Date.now();

  const row = await c.env.DB.prepare(`SELECT * FROM usdt_withdrawals WHERE id = ?1`).bind(id).first<any>();
  if (!row || row.status !== 'PENDING') {
    return c.json({ ok: false, error: { code: 'INVALID_STATUS', message: '该提现单不存在或已处理' } }, 400);
  }

  const res = await c.env.DB.prepare(
    `UPDATE usdt_withdrawals SET status = 'PAID', tx_id = ?1, updated_at = ?2 WHERE id = ?3 AND status = 'PENDING'`
  ).bind(txId, now, id).run();

  if (!res.meta.changes) {
    return c.json({ ok: false, error: { code: 'CONFLICT', message: '状态已变更，请刷新' } }, 409);
  }

  const usdt = (row.amount_micro / 10000).toFixed(4);
  await notifyTgUser(
    c.env.TELEGRAM_BOT_TOKEN,
    row.telegram_user_id,
    `✅ <b>您的 USDT 提现已打款</b>\n\n金额：<b>${usdt} USDT</b> (${row.network})\n地址：<code>${row.to_address}</code>${txId ? `\nTxID：<code>${txId}</code>` : ''}`
  );

  return c.json({ ok: true, data: { id, status: 'PAID', tx_id: txId } });
});

// 驳回提现并原路退回虚拟 USDT 余额
app.post('/admin/withdrawals/:id/reject', async (c) => {
  const tgUser = c.get('tgUser');
  if (!isAdmin(c.env, tgUser.id)) {
    return c.json({ ok: false, error: { code: 'FORBIDDEN', message: '无管理员权限' } }, 403);
  }

  const id = c.req.param('id');
  const now = Date.now();

  const row = await c.env.DB.prepare(`SELECT * FROM usdt_withdrawals WHERE id = ?1`).bind(id).first<any>();
  if (!row || row.status !== 'PENDING') {
    return c.json({ ok: false, error: { code: 'INVALID_STATUS', message: '该提现单不存在或已处理' } }, 400);
  }

  const res = await c.env.DB.prepare(
    `UPDATE usdt_withdrawals SET status = 'REJECTED', updated_at = ?1 WHERE id = ?2 AND status = 'PENDING'`
  ).bind(now, id).run();

  if (!res.meta.changes) {
    return c.json({ ok: false, error: { code: 'CONFLICT', message: '状态已变更，请刷新' } }, 409);
  }

  await c.env.DB.prepare(
    `INSERT INTO usdt_wallets (telegram_user_id, balance_micro, updated_at)
     VALUES (?1, ?2, ?3)
     ON CONFLICT(telegram_user_id) DO UPDATE SET
       balance_micro = balance_micro + excluded.balance_micro,
       updated_at = excluded.updated_at`
  ).bind(row.telegram_user_id, row.amount_micro, now).run();

  const usdt = (row.amount_micro / 10000).toFixed(4);
  await notifyTgUser(
    c.env.TELEGRAM_BOT_TOKEN,
    row.telegram_user_id,
    `❌ <b>您的 USDT 提现申请已被驳回</b>\n\n金额 <b>${usdt} USDT</b> 已原路退回您的虚拟 USDT 钱包余额。`
  );

  return c.json({ ok: true, data: { id, status: 'REJECTED' } });
});

export default app;
