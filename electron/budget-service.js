import {
  addAlert,
  findAlertByDedupe,
  getBudgetRules,
  getRecentAlerts,
  getUsageSummary,
} from '../src/db/database.js';
import {
  buildBudgetMessage,
  evaluateBudgetRule,
  formatBudgetAmount,
  getBudgetPeriodKey,
  getBudgetType,
} from '../src/services/budget-checker.js';
import { showBudgetNotification } from './notification.js';

function rangeForPeriod(period) {
  return period === 'daily' ? 'today' : 'month';
}

function spentForRule(rule) {
  const summary = getUsageSummary({
    range: rangeForPeriod(rule.period),
    provider_account_id: rule.provider_account_id ?? null,
  });
  if (rule.currency === 'CNY') return Number(summary.cost_cny ?? 0) || 0;
  return Number(summary.cost_usd ?? 0) || 0;
}

function titleForLevel(level) {
  return level === 'danger' ? 'TokenHub 预算超额提醒' : 'TokenHub 预算提醒';
}

function worstStatus(items) {
  if (items.some((item) => item.level === 'danger')) return '已超预算';
  if (items.some((item) => item.level === 'warning')) return '接近预算';
  if (items.length) return '正常';
  return '未设置';
}

function publicEvaluation(evaluation) {
  return {
    rule_id: evaluation.rule.id,
    provider_account_id: evaluation.rule.provider_account_id,
    provider_name: evaluation.rule.provider_name || '全局',
    name: evaluation.rule.name,
    period: evaluation.rule.period,
    spent: evaluation.spent,
    limit: evaluation.limit,
    currency: evaluation.currency,
    percent: evaluation.percent,
    level: evaluation.level,
    status: evaluation.status,
    is_enabled: evaluation.rule.is_enabled,
  };
}

export function getBudgetSummary() {
  const rules = getBudgetRules();
  const evaluations = [];

  for (const rule of rules) {
    if (!rule.is_enabled) {
      evaluations.push({
        rule_id: rule.id,
        provider_account_id: rule.provider_account_id,
        provider_name: rule.provider_name || '全局',
        name: rule.name,
        period: rule.period,
        spent: 0,
        limit: Number(rule.limit_amount) || 0,
        currency: rule.currency,
        percent: 0,
        level: 'disabled',
        status: '已停用',
        is_enabled: false,
      });
      continue;
    }
    const evaluation = evaluateBudgetRule(rule, spentForRule(rule));
    evaluations.push(publicEvaluation(evaluation));
  }

  const active = evaluations.filter((item) => item.is_enabled);
  const globalDaily = active.find((item) => !item.provider_account_id && item.period === 'daily') ?? null;
  const globalMonthly = active.find((item) => !item.provider_account_id && item.period === 'monthly') ?? null;

  return {
    has_rules: rules.length > 0,
    status: worstStatus(active),
    rules: evaluations,
    global_daily: globalDaily,
    global_monthly: globalMonthly,
    recent_alerts: getRecentAlerts(10),
  };
}

export async function checkBudgets({ notify = true } = {}) {
  const rules = getBudgetRules().filter((rule) => rule.is_enabled);
  const triggered = [];

  for (const rule of rules) {
    const evaluation = evaluateBudgetRule(rule, spentForRule(rule));
    const levels = [];
    if (evaluation.percent >= Number(rule.warning_percent ?? 80)) levels.push('warning');
    if (evaluation.percent >= 100) levels.push('danger');

    for (const level of levels) {
      const type = getBudgetType(rule.period, level);
      const periodKey = getBudgetPeriodKey(rule.period);
      const existing = findAlertByDedupe({
        budget_rule_id: rule.id,
        type,
        level,
        period_key: periodKey,
      });
      if (existing) continue;

      const title = titleForLevel(level);
      const message = buildBudgetMessage({
        period: rule.period,
        level,
        spent: evaluation.spent,
        limit: evaluation.limit,
        currency: evaluation.currency,
      });
      const alert = addAlert({
        budget_rule_id: rule.id,
        type,
        provider_name: rule.provider_name || '全局',
        period_key: periodKey,
        level,
        title,
        message,
        is_read: false,
        triggered_at: new Date().toISOString(),
      });

      if (notify) {
        await showBudgetNotification({ title, body: message });
      }

      triggered.push({
        ...alert,
        type,
        level,
        title,
        message,
        provider_name: rule.provider_name || '全局',
        period_key: periodKey,
        spent: formatBudgetAmount(evaluation.spent, evaluation.currency),
        limit: formatBudgetAmount(evaluation.limit, evaluation.currency),
      });
    }
  }

  return {
    triggered,
    summary: getBudgetSummary(),
  };
}
