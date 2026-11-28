'use client';

import { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ListChecks,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createStrategy,
  deleteStrategy,
  updateStrategy,
} from '@/lib/db/journal';
import { moveStrategyRule } from '@/lib/trading';
import type { Strategy, StrategyRule } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';

function createRuleId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function StrategiesPage() {
  const { userId, strategies, setStrategies } = useAppContext();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [rules, setRules] = useState<StrategyRule[]>([
    { id: createRuleId(), label: '' },
  ]);
  const [newRuleInput, setNewRuleInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setName('');
    setDescription('');
    setIsActive(true);
    setRules([{ id: createRuleId(), label: '' }]);
    setNewRuleInput('');
    setError(null);
  }

  function startEdit(strategy: Strategy) {
    setEditingId(strategy.id);
    setName(strategy.name);
    setDescription(strategy.description ?? '');
    setIsActive(strategy.is_active);
    setRules(
      strategy.rules && strategy.rules.length > 0
        ? strategy.rules.map((r) => ({ id: r.id, label: r.label }))
        : [{ id: createRuleId(), label: '' }]
    );
    setNewRuleInput('');
    setError(null);
    setSuccess(null);
  }

  function handleAddRule() {
    const trimmed = newRuleInput.trim();
    if (!trimmed) {
      setRules((prev) => {
        const hasEmpty = prev.some((r) => r.label.trim() === '');
        if (hasEmpty) return prev;
        return [...prev, { id: createRuleId(), label: '' }];
      });
      return;
    }

    setRules((prev) => {
      if (prev.length === 1 && prev[0].label.trim() === '') {
        return [{ id: prev[0].id, label: trimmed }];
      }
      return [...prev, { id: createRuleId(), label: trimmed }];
    });
    setNewRuleInput('');
  }

  function handleRuleLabelChange(id: string, label: string) {
    setRules((prev) =>
      prev.map((rule) => (rule.id === id ? { ...rule, label } : rule))
    );
  }

  function handleRemoveRule(id: string) {
    setRules((prev) => prev.filter((rule) => rule.id !== id));
  }

  function handleMoveRule(index: number, direction: 'up' | 'down') {
    setRules((prev) => moveStrategyRule(prev, index, direction));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Strategy name is required.');
      return;
    }

    const cleanedRules = rules
      .map((r) => ({ id: r.id, label: r.label.trim() }))
      .filter((r) => r.label.length > 0);

    if (cleanedRules.length === 0) {
      setError('Add at least one non-empty checklist rule for this strategy.');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        name: trimmedName,
        description: description.trim() || null,
        is_active: isActive,
        rules: cleanedRules,
      };

      if (editingId) {
        const updated = await updateStrategy(supabase, userId, editingId, payload);
        setStrategies((prev) =>
          prev.map((s) => (s.id === editingId ? updated : s))
        );
        setSuccess(`Strategy "${trimmedName}" updated.`);
        resetForm();
      } else {
        const created = await createStrategy(supabase, userId, payload);
        setStrategies((prev) => [created, ...prev]);
        setSuccess(`Strategy "${trimmedName}" created.`);
        resetForm();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save strategy.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(strategy: Strategy) {
    setError(null);
    try {
      const supabase = createClient();
      const updated = await updateStrategy(supabase, userId, strategy.id, {
        name: strategy.name,
        description: strategy.description,
        is_active: !strategy.is_active,
        rules: strategy.rules ?? [],
      });

      setStrategies((prev) =>
        prev.map((s) => (s.id === strategy.id ? updated : s))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update strategy status.'
      );
    }
  }

  async function handleDeleteStrategy(strategy: Strategy) {
    if (
      !window.confirm(
        `Delete strategy "${strategy.name}"? Existing trades will retain their strategy snapshot.`
      )
    ) {
      return;
    }

    setDeletingId(strategy.id);
    setError(null);
    try {
      const supabase = createClient();
      await deleteStrategy(supabase, userId, strategy.id);

      setStrategies((prev) => prev.filter((s) => s.id !== strategy.id));
      if (editingId === strategy.id) {
        resetForm();
      }
      setSuccess(`Strategy "${strategy.name}" deleted.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete strategy.'
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Strategy Builder
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Define your trading playbooks and rule checklists to audit every execution.
          </p>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-sm font-medium text-slate-200 transition cursor-pointer self-start"
          >
            <Plus className="h-4 w-4" />
            New Strategy
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create / Edit Strategy Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">
              {editingId ? 'Edit Strategy' : 'Create Strategy'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="strategy-name"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
            >
              Strategy Name
            </label>
            <input
              id="strategy-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., London Open Liquidity Sweep"
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="strategy-description"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
            >
              Description
            </label>
            <textarea
              id="strategy-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Market conditions, session window, invalidation criteria..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
            <div>
              <p className="text-sm font-medium text-slate-200">Active Playbook</p>
              <p className="text-xs text-slate-500">
                Prioritize in the Trade Logger selector
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                isActive ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-slate-950 shadow transition ${
                  isActive ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Dynamic Rules Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                Checklist Rules ({rules.length})
              </label>
            </div>

            <div className="space-y-2">
              {rules.map((rule, index) => (
                <div
                  key={rule.id}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1.5"
                >
                  <span className="w-6 text-center text-xs font-mono text-slate-500">
                    {index + 1}.
                  </span>
                  <input
                    type="text"
                    value={rule.label}
                    onChange={(e) =>
                      handleRuleLabelChange(rule.id, e.target.value)
                    }
                    placeholder="e.g., Wait for 15m candle close"
                    className="flex-1 bg-transparent px-2 py-1 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleMoveRule(index, 'up')}
                    disabled={index === 0}
                    aria-label="Move rule up"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveRule(index, 'down')}
                    disabled={index === rules.length - 1}
                    aria-label="Move rule down"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveRule(rule.id)}
                    aria-label="Delete rule"
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newRuleInput}
                onChange={(e) => setNewRuleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddRule();
                  }
                }}
                placeholder="Add another rule..."
                className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleAddRule}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-950 transition cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving
              ? 'Saving...'
              : editingId
              ? 'Update Strategy'
              : 'Save Strategy'}
          </button>
        </form>

        {/* Right: Existing Strategies List */}
        <div className="lg:col-span-7 space-y-4">
          {strategies.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center">
              <ListChecks className="h-10 w-10 text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-200">
                No strategies defined yet
              </h3>
              <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
                Create your first strategy playbook on the left with concrete entry and risk rules.
              </p>
            </div>
          ) : (
            strategies.map((strategy) => (
              <div
                key={strategy.id}
                className={`rounded-2xl border bg-slate-900 p-5 transition ${
                  editingId === strategy.id
                    ? 'border-emerald-500/60'
                    : 'border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-semibold text-slate-100">
                        {strategy.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(strategy)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono uppercase tracking-wider cursor-pointer transition ${
                          strategy.is_active
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {strategy.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </div>
                    {strategy.description && (
                      <p className="text-sm text-slate-400 mt-1">
                        {strategy.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(strategy)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 hover:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === strategy.id}
                      onClick={() => handleDeleteStrategy(strategy)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 hover:border-rose-500/40 hover:text-rose-400 px-2.5 py-1.5 text-xs font-medium text-slate-400 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-2">
                    Rules Checklist ({strategy.rules?.length ?? 0})
                  </p>
                  {strategy.rules && strategy.rules.length > 0 ? (
                    <ul className="space-y-1.5">
                      {strategy.rules.map((rule, idx) => (
                        <li
                          key={rule.id}
                          className="flex items-center gap-2 text-sm text-slate-300"
                        >
                          <span className="text-xs font-mono text-emerald-400">
                            {idx + 1}.
                          </span>
                          <span>{rule.label}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500 italic">
                      No rules configured.
                    </p>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
