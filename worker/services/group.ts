import type { Env } from '../types';
import { decryptKey } from './crypto';

export async function resolveBotToken(env: Env, customEnc?: string | null): Promise<string> {
  if (customEnc) {
    try {
      return await decryptKey(customEnc, env.KEY_ENCRYPTION_SECRET);
    } catch (_) {}
  }
  return env.TELEGRAM_BOT_TOKEN;
}

export async function createGroupInviteLink(
  botToken: string,
  chatId: string,
  orderNo: string
): Promise<string> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/createChatInviteLink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      name: `Order ${orderNo}`,
      member_limit: 1,
    }),
  });
  const json = await res.json<any>();
  if (!json.ok || !json.result?.invite_link) {
    throw new Error('生成入群链接失败，请确认 Bot 已是群管理员: ' + (json.description || ''));
  }
  return json.result.invite_link;
}

export async function kickExpiredGroupMembers(env: Env): Promise<void> {
  const now = Date.now();
  const { results } = await env.DB.prepare(
    `SELECT gs.id, gs.chat_id, gs.buyer_telegram_id, m.custom_bot_token_enc
     FROM group_subscriptions gs
     JOIN merchants m ON m.id = gs.merchant_id
     WHERE gs.status = 'ACTIVE' AND gs.expires_at <= ?1
     LIMIT 20`
  ).bind(now).all<any>();

  for (const sub of results) {
    try {
      const botToken = await resolveBotToken(env, sub.custom_bot_token_enc);
      // 软踢出：先 ban 再 unban，确保用户被移出群但未来续费后仍可重新进群
      await fetch(`https://api.telegram.org/bot${botToken}/banChatMember`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: sub.chat_id, user_id: sub.buyer_telegram_id }),
      });
      await fetch(`https://api.telegram.org/bot${botToken}/unbanChatMember`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: sub.chat_id, user_id: sub.buyer_telegram_id, only_if_banned: true }),
      });
      await env.DB.prepare(
        `UPDATE group_subscriptions SET status = 'KICKED' WHERE id = ?1`
      ).bind(sub.id).run();
    } catch (_) {}
  }
}
