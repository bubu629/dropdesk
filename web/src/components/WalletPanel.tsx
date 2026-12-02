import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';

interface WalletData {
  is_admin?: boolean;
  balance_usdt: string;
  deposit_address: string;
  deposits: any[];
  withdrawals: any[];
}

export default function WalletPanel({ username }: { username?: string }) {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [depNetwork, setDepNetwork] = useState<'TRC20' | 'BEP20'>('TRC20');
  const [activeDeposit, setActiveDeposit] = useState<any>(null);
  const [wdAmount, setWdAmount] = useState('');
  const [wdNetwork, setWdNetwork] = useState<'TRC20' | 'BEP20'>('TRC20');
  const [wdAddress, setWdAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  // 管理员提现审核状态
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminList, setAdminList] = useState<any[]>([]);
  const [txInputs, setTxInputs] = useState<Record<string, string>>({});

  const loadWallet = () => {
    apiRequest('/api/wallet')
      .then((res) => setWallet(res))
      .catch((e: any) => setMsg(e.message || '加载钱包失败'));
  };

  const loadAdminWithdrawals = () => {
    apiRequest('/api/wallet/admin/withdrawals')
      .then((res) => setAdminList(Array.isArray(res) ? res : []))
      .catch((e: any) => setMsg('❌ ' + (e.message || '加载提现单失败')));
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleDeposit = async (amount: number) => {
    setLoading(true);
    setMsg('');
    try {
      const res = await apiRequest('/api/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount_usdt: amount, network: depNetwork }),
      });
      setActiveDeposit(res);
      loadWallet();
    } catch (e: any) {
      setMsg(e.message || '创建充值单失败');
    } finally {
      setLoading(false);
    }
  };

  const handleWithdraw = async () => {
    setLoading(true);
    setMsg('');
    try {
      await apiRequest('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount_usdt: Number(wdAmount),
          network: wdNetwork,
          to_address: wdAddress.trim(),
        }),
      });
      setMsg('✅ 提现申请已提交，等待审核打款');
      setWdAmount('');
      setWdAddress('');
      loadWallet();
    } catch (e: any) {
      setMsg('❌ ' + (e.message || '提现失败'));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminAction = async (id: string, action: 'approve' | 'reject') => {
    setLoading(true);
    setMsg('');
    try {
      await apiRequest(`/api/wallet/admin/withdrawals/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ tx_id: txInputs[id] || '' }),
      });
      setMsg(action === 'approve' ? '✅ 已标记打款并通知用户' : '✅ 已驳回并退回用户余额');
      loadAdminWithdrawals();
      loadWallet();
    } catch (e: any) {
      setMsg('❌ ' + (e.message || '操作失败'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#17212B] text-slate-100 p-4 pb-24 space-y-4">
      {/* 顶部用户信息与余额栏 */}
      <div className="flex items-center justify-between border-b border-slate-600/70/70 pb-4">
        <div>
          <div className="text-xs text-slate-400">当前用户：{username || 'Telegram User'}</div>
          <div className="flex items-center gap-6 mt-1.5">
            <div>
              <div className="text-xs text-slate-400">虚拟 USDT 余额：</div>
              <div className="text-base font-bold text-emerald-400">
                {wallet?.balance_usdt || '0.0000'} <span className="text-xs font-normal">USDT</span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {wallet?.is_admin && (
            <button
              onClick={() => {
                const next = !showAdmin;
                setShowAdmin(next);
                if (next) loadAdminWithdrawals();
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-xs font-bold text-slate-950"
            >
              {showAdmin ? '返回钱包' : '🛡️ 提现审核'}
            </button>
          )}
          <button
            onClick={showAdmin ? loadAdminWithdrawals : loadWallet}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-xs font-semibold text-white"
          >
            刷新
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-slate-800/90 border border-slate-600/70 text-xs text-amber-300">
          {msg}
        </div>
      )}

      {showAdmin ? (
        <div className="space-y-3">
          <div className="text-sm font-semibold text-amber-400">🛡️ 全站提现审核与打款管理</div>
          {adminList.length === 0 ? (
            <div className="rounded-2xl bg-[#232E3C] border border-slate-600/70/70 p-6 text-center text-xs text-slate-400">
              暂无提现申请记录
            </div>
          ) : (
            adminList.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl bg-[#232E3C] border border-slate-600/70/70 p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-base text-emerald-400">
                    {(w.amount_micro / 10000).toFixed(4)} USDT ({w.network})
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-semibold ${
                      w.status === 'PENDING'
                        ? 'bg-amber-500/20 text-amber-300'
                        : w.status === 'PAID'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {w.status === 'PENDING' ? '待审核' : w.status === 'PAID' ? '已打款' : '已驳回'}
                  </span>
                </div>

                <div className="text-slate-400">用户 TG ID：{w.telegram_user_id}</div>
                <div className="flex items-center justify-between gap-2 bg-[#17212B] p-2 rounded-lg border border-slate-600/70/70">
                  <span className="break-all text-slate-200 select-all">{w.to_address}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(w.to_address);
                      setMsg('✅ 已复制用户收款地址');
                    }}
                    className="px-2 py-1 rounded bg-slate-800 text-emerald-400 shrink-0"
                  >
                    复制
                  </button>
                </div>

                {w.tx_id && (
                  <div className="text-slate-400 break-all">
                    TxID：<span className="text-slate-200">{w.tx_id}</span>
                  </div>
                )}

                {w.status === 'PENDING' && (
                  <div className="pt-1 space-y-2">
                    <input
                      type="text"
                      placeholder="选填：打款后的链上 TxID / 交易哈希"
                      value={txInputs[w.id] || ''}
                      onChange={(e) => setTxInputs({ ...txInputs, [w.id]: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#2B394A] border border-slate-600/70 text-xs text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        disabled={loading}
                        onClick={() => handleAdminAction(w.id, 'approve')}
                        className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                      >
                        ✅ 标记已打款
                      </button>
                      <button
                        disabled={loading}
                        onClick={() => handleAdminAction(w.id, 'reject')}
                        className="py-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-semibold"
                      >
                        ❌ 驳回并退款
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          {/* 卡片 1：充值消费余额 */}
          <div className="rounded-2xl bg-[#232E3C] border border-slate-600/70/70 p-4 space-y-4">
            <div className="text-sm font-semibold text-emerald-400">充值消费余额 (USDT)</div>

            <div className="grid grid-cols-2 gap-3">
              {(['TRC20', 'BEP20'] as const).map((net) => (
                <button
                  key={net}
                  onClick={() => setDepNetwork(net)}
                  className={`py-2.5 rounded-xl text-sm font-semibold transition ${
                    depNetwork === net
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#2B394A] text-slate-300'
                  }`}
                >
                  {net === 'TRC20' ? 'TRC20 (Tron)' : 'BEP20 (BSC)'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {[10, 50, 100].map((amt) => (
                <button
                  key={amt}
                  disabled={loading}
                  onClick={() => handleDeposit(amt)}
                  className="py-2.5 rounded-xl bg-[#2B394A] hover:bg-slate-700 text-sm font-semibold text-slate-100"
                >
                  {amt} USDT
                </button>
              ))}
            </div>

            {activeDeposit && (
              <div className="p-3 rounded-xl bg-[#17212B] border border-emerald-500/40 space-y-2 text-xs">
                <div className="text-emerald-400 font-semibold">
                  请务必转账精确金额（含尾数，5 分钟内自动到账）：
                </div>
                <div className="text-lg font-bold text-amber-400">
                  {activeDeposit.expected_amount_usdt} USDT ({activeDeposit.network})
                </div>
                <div className="text-slate-400 break-all">
                  收款地址：<span className="text-slate-100 select-all">{activeDeposit.deposit_address}</span>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(activeDeposit.deposit_address);
                    setMsg('✅ 收款地址已复制');
                  }}
                  className="w-full py-1.5 rounded-lg bg-emerald-600/20 text-emerald-300 font-medium"
                >
                  复制收款地址
                </button>
              </div>
            )}
          </div>

          {/* 卡片 2：收益提现 */}
          <div className="rounded-2xl bg-[#232E3C] border border-slate-600/70/70 p-4 space-y-3.5">
            <div className="text-sm font-semibold text-amber-400">收益提现（满 10 USDT）</div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">提现金额 (USDT)</label>
              <input
                type="number"
                min="10"
                placeholder="最低 10"
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#2B394A] border border-slate-600/70 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">收款网络</label>
              <select
                value={wdNetwork}
                onChange={(e) => setWdNetwork(e.target.value as 'TRC20' | 'BEP20')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#2B394A] border border-slate-600/70 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                <option value="TRC20">TRC20 (USDT)</option>
                <option value="BEP20">BEP20 (BSC)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">收款钱包地址</label>
              <input
                type="text"
                placeholder="请输入您的 USDT 收款地址"
                value={wdAddress}
                onChange={(e) => setWdAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#2B394A] border border-slate-600/70 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <button
              disabled={loading}
              onClick={handleWithdraw}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-sm font-bold text-slate-950 transition"
            >
              {loading ? '提交中...' : '提交提现申请'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
