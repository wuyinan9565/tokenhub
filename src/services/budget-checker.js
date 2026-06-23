export function getBudgetRisk(spent, limit, warningPercent = 80) {
  const safeLimit = Number(limit);
  if (!Number.isFinite(safeLimit) || safeLimit <= 0) return { level: 'unset', percent: 0, status: '未设置' };
  const safeSpent = Number(spent) || 0;
  const percent = Math.min((safeSpent / safeLimit) * 100, 999);
  if (percent >= 100) return { level: 'danger', percent, status: '已超预算' };
  if (percent >= Number(warningPercent || 80)) return { level: 'warning', percent, status: '接近预算' };
  return { level: 'normal', percent, status: '正常' };
}

export function formatBudgetAmount(amount, currency = 'USD') {
  const value = Number(amount) || 0;
  if (currency === 'CNY') return `¥${value.toFixed(2)}`;
  if (currency === 'USD') return `$${value.toFixed(2)}`;
  return `${currency} ${value.toFixed(2)}`;
}

export function getBudgetType(period, level) {
  const suffix = level === 'danger' ? '100' : '80';
  return period === 'daily' ? `budget_daily_${suffix}` : `budget_monthly_${suffix}`;
}

export function getBudgetPeriodKey(period, now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  if (period === 'daily') {
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return `${year}-${month}`;
}

export function buildBudgetMessage({ period, level, spent, limit, currency }) {
  const periodText = period === 'daily' ? '今日' : '本月';
  const current = formatBudgetAmount(spent, currency);
  const budget = formatBudgetAmount(limit, currency);

  if (level === 'danger') {
    return `${periodText} API 花费已超过预算。\n当前花费：${current}\n预算：${budget}\n\n建议检查是否有程序正在大量调用 API。`;
  }

  return `${periodText} API 花费已达到预算的 80%。\n当前花费：${current}\n预算：${budget}`;
}

export function evaluateBudgetRule(rule, spent) {
  if (!rule || !rule.is_enabled) return null;
  const limit = Number(rule.limit_amount);
  if (!Number.isFinite(limit) || limit <= 0 || !['USD', 'CNY'].includes(rule.currency)) {
    throw new Error('预算规则无效，请检查预算金额和币种设置。');
  }
  const risk = getBudgetRisk(spent, limit, rule.warning_percent ?? 80);
  return {
    rule,
    spent: Number(spent) || 0,
    limit,
    currency: rule.currency,
    percent: risk.percent,
    level: risk.level,
    status: risk.status,
  };
}
