'use client';

import { useMemo, useState } from 'react';
import { CheckSquare, GitBranch, ListChecks, Plus, Square } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createStrategy,
  deleteStrategy,
  updateStrategy,
} from '@/lib/db/journal';
import { getNodeMeta, orderStrategyRulesByFlow } from '@/lib/strategyNodes';
import { computeAdherenceScore } from '@/lib/trading';
import type {
  Strategy,
  StrategyNodeKind,
  StrategyRule,
} from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import StrategyFlowCanvas, {
  type FlowNode,
} from '@/components/StrategyFlowCanvas';
import StrategyTerminal, {
  type TerminalLogEntry,
} from '@/components/StrategyTerminal';

function createNodeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `node-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function toFlowNodes(rules: StrategyRule[] | null | undefined): FlowNode[] {
  if (!rules || rules.length === 0) return [];
  return rules.map((rule, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return {
      id: rule.id,
      label: rule.label,
      kind: rule.kind ?? 'if',
      x: typeof rule.x === 'number' ? rule.x : 60 + col * 280,
      y: typeof rule.y === 'number' ? rule.y : 40 + row * 170,
      parentId: rule.parentId ?? null,
      branch: rule.branch ?? null,
    };
  });
}

function createStarterFlow(): FlowNode[] {
  const ifId = createNodeId();
  const thenId = createNodeId();
  const elseId = createNodeId();
  return [
    {
      id: ifId,
      label: 'Wait for 1H zone retest',
      kind: 'if',
      x: 340,
      y: 40,
      parentId: null,
      branch: null,
    },
    {
      id: thenId,
      label: 'Enter position with hard SL',
      kind: 'then',
      x: 160,
      y: 230,
      parentId: ifId,
      branch: 'then',
    },
    {
      id: elseId,
      label: 'Stay flat and wait for next setup',
      kind: 'else',
      x: 520,
      y: 230,
      parentId: ifId,
      branch: 'else',
    },
  ];
}

export default function StrategiesPage() {
  const { userId, strategies, setStrategies, openNewTradeModal } =
    useAppContext();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [strategyName, setStrategyName] = useState<string>('Untitled Strategy');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [nodes, setNodes] = useState<FlowNode[]>(() => createStarterFlow());
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [checkedRuleIds, setCheckedRuleIds] = useState<Record<string, boolean>>(
    {}
  );

  const [logs, setLogs] = useState<TerminalLogEntry[]>([
    {
      id: 'init-1',
      tone: 'info',
      text: 'Strategy Flowchart Terminal ready. Type "help" for commands (new, rename, save, delete, load, list).',
    },
  ]);

  function appendLog(tone: TerminalLogEntry['tone'], text: string) {
    setLogs((prev) => [...prev, { id: createLogId(), tone, text }].slice(-60));
  }

  function handleChangeNodes(updater: (prev: FlowNode[]) => FlowNode[]) {
    setNodes(updater);
    setIsDirty(true);
  }

  function handleAddNode(
    kind: StrategyNodeKind,
    parentId: string | null = null,
    branch: StrategyNodeKind | null = null,
    initialLabel = ''
  ) {
    setNodes((prev) => {
      const parent = parentId ? prev.find((n) => n.id === parentId) : null;
      const siblingsCount = parentId
        ? prev.filter((n) => n.parentId === parentId).length
        : 0;
      const offsetX =
        branch === 'else'
          ? 185
          : branch === 'then'
          ? -185
          : (siblingsCount % 3 - 1) * 185;
      const x = parent
        ? Math.max(20, parent.x + offsetX)
        : 60 + (prev.length % 4) * 280;
      const y = parent
        ? Math.max(20, parent.y + 205)
        : 40 + Math.floor(prev.length / 4) * 200;

      return [
        ...prev,
        {
          id: createNodeId(),
          label: initialLabel,
          kind,
          x,
          y,
          parentId,
          branch,
        },
      ];
    });
    setIsDirty(true);
  }

  function loadStrategy(strategy: Strategy) {
    setEditingId(strategy.id);
    setStrategyName(strategy.name);
    setIsActive(strategy.is_active);
    setNodes(toFlowNodes(strategy.rules));
    setIsDirty(false);
    appendLog('info', `Loaded "${strategy.name}" onto 2D plane.`);
  }

  function findStrategyByQuery(query: string): Strategy | undefined {
    const trimmed = query.trim();
    if (!trimmed) return undefined;
    const index = Number(trimmed);
    if (Number.isInteger(index) && index >= 1 && index <= strategies.length) {
      return strategies[index - 1];
    }
    const lower = trimmed.toLowerCase();
    return (
      strategies.find((s) => s.name.toLowerCase() === lower) ??
      strategies.find((s) => s.name.toLowerCase().includes(lower))
    );
  }

  async function saveCurrentStrategy() {
    const trimmedName = strategyName.trim();
    if (!trimmedName) {
      appendLog('error', 'Strategy name cannot be empty. Run: rename <name>');
      return;
    }

    const cleanedRules: StrategyRule[] = nodes
      .map((n) => ({
        id: n.id,
        label: n.label.trim(),
        kind: n.kind,
        x: Math.round(n.x),
        y: Math.round(n.y),
        parentId: n.parentId,
        branch: n.branch,
      }))
      .filter((r) => r.label.length > 0);

    if (cleanedRules.length === 0) {
      appendLog(
        'error',
        'Add text to at least one IF / THEN / ELSE box before saving.'
      );
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const payload = {
        name: trimmedName,
        description: `${cleanedRules.length} flowchart rule${
          cleanedRules.length === 1 ? '' : 's'
        }`,
        is_active: isActive,
        rules: cleanedRules,
      };

      if (editingId) {
        const updated = await updateStrategy(supabase, userId, editingId, payload);
        setStrategies((prev) =>
          prev.map((s) => (s.id === editingId ? updated : s))
        );
        setIsDirty(false);
        appendLog('success', `Saved changes to "${updated.name}".`);
      } else {
        const created = await createStrategy(supabase, userId, payload);
        setStrategies((prev) => [created, ...prev]);
        setEditingId(created.id);
        setIsDirty(false);
        appendLog('success', `Created and saved "${created.name}".`);
      }
    } catch (err) {
      appendLog(
        'error',
        err instanceof Error ? err.message : 'Failed to save strategy.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCommand(rawCommand: string) {
    appendLog('cmd', `> ${rawCommand}`);
    const parts = rawCommand.trim().split(/\s+/);
    const cmd = parts[0]?.toLowerCase() ?? '';
    const arg = rawCommand.trim().slice(parts[0].length).trim();

    if (cmd === 'help') {
      appendLog(
        'info',
        [
          'Available commands:',
          '  new <name>       Create a fresh flowchart canvas',
          '  rename <name>    Rename the current strategy',
          '  save             Save current flowchart to Supabase',
          '  delete [name]    Delete current or named strategy',
          '  load <name|#>    Load a saved strategy onto the 2D plane',
          '  list             List saved strategies',
          '  add <type> <txt> Add node (if|then|else|and_or|wait|invalidate|risk)',
          '  active on|off    Toggle active playbook status',
          '  clear            Clear terminal output',
        ].join('\n')
      );
      return;
    }

    if (cmd === 'clear') {
      setLogs([]);
      return;
    }

    if (cmd === 'new' || cmd === 'create') {
      const nextName = arg || 'Untitled Strategy';
      setEditingId(null);
      setStrategyName(nextName);
      setIsActive(true);
      setNodes(createStarterFlow());
      setIsDirty(true);
      appendLog(
        'success',
        `Initialized new 2D flowchart "${nextName}". Edit boxes and run "save".`
      );
      return;
    }

    if (cmd === 'rename') {
      if (!arg) {
        appendLog('error', 'Usage: rename <new strategy name>');
        return;
      }
      setStrategyName(arg);
      setIsDirty(true);
      appendLog('success', `Renamed strategy to "${arg}". Run "save" to persist.`);
      return;
    }

    if (cmd === 'active') {
      if (arg.toLowerCase() === 'on') {
        setIsActive(true);
        setIsDirty(true);
        appendLog('success', 'Playbook set to Active. Run "save" to persist.');
      } else if (arg.toLowerCase() === 'off') {
        setIsActive(false);
        setIsDirty(true);
        appendLog('success', 'Playbook set to Paused. Run "save" to persist.');
      } else {
        appendLog('error', 'Usage: active on | active off');
      }
      return;
    }

    if (cmd === 'add') {
      const subParts = arg.split(/\s+/);
      const rawKind = subParts[0]?.toLowerCase() ?? '';
      const text = arg.slice(subParts[0]?.length ?? 0).trim();
      const aliasMap: Record<string, StrategyNodeKind> = {
        if: 'if',
        then: 'then',
        else: 'else',
        and: 'and_or',
        or: 'and_or',
        and_or: 'and_or',
        'and/or': 'and_or',
        wait: 'wait',
        until: 'wait',
        'wait/until': 'wait',
        invalidate: 'invalidate',
        inv: 'invalidate',
        risk: 'risk',
        exit: 'risk',
        'risk/exit': 'risk',
        note: 'note',
        desc: 'note',
        description: 'note',
      };
      const resolvedKind = aliasMap[rawKind];
      if (resolvedKind) {
        handleAddNode(resolvedKind, null, null, text);
        appendLog('success', `Added ${resolvedKind.toUpperCase()} node.`);
      } else {
        appendLog(
          'error',
          'Usage: add if|then|else|and_or|wait|invalidate|risk <rule text>'
        );
      }
      return;
    }

    if (cmd === 'list') {
      if (strategies.length === 0) {
        appendLog('info', 'No saved strategies yet.');
        return;
      }
      appendLog(
        'info',
        strategies
          .map(
            (s, i) =>
              `[${i + 1}] ${s.name} (${s.rules?.length ?? 0} nodes, ${
                s.is_active ? 'active' : 'paused'
              })`
          )
          .join('\n')
      );
      return;
    }

    if (cmd === 'load' || cmd === 'open') {
      if (!arg) {
        appendLog('error', 'Usage: load <strategy name or index>');
        return;
      }
      const match = findStrategyByQuery(arg);
      if (!match) {
        appendLog('error', `Strategy "${arg}" not found.`);
        return;
      }
      loadStrategy(match);
      return;
    }

    if (cmd === 'save') {
      await saveCurrentStrategy();
      return;
    }

    if (cmd === 'delete' || cmd === 'rm') {
      const target = arg ? findStrategyByQuery(arg) : strategies.find((s) => s.id === editingId);
      if (!target) {
        if (!arg && !editingId) {
          setNodes([]);
          setStrategyName('Untitled Strategy');
          setIsDirty(false);
          appendLog('info', 'Cleared unsaved canvas.');
          return;
        }
        appendLog('error', `Strategy "${arg}" not found.`);
        return;
      }

      setBusy(true);
      try {
        const supabase = createClient();
        await deleteStrategy(supabase, userId, target.id);
        setStrategies((prev) => prev.filter((s) => s.id !== target.id));
        if (editingId === target.id) {
          setEditingId(null);
          setStrategyName('Untitled Strategy');
          setNodes(createStarterFlow());
          setIsDirty(false);
        }
        appendLog('success', `Deleted strategy "${target.name}".`);
      } catch (err) {
        appendLog(
          'error',
          err instanceof Error ? err.message : 'Failed to delete strategy.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    appendLog(
      'error',
      `Unknown command "${cmd}". Type "help" for available commands.`
    );
  }

  const checklistStrategy = useMemo(
    () => strategies.find((s) => s.id === editingId) ?? strategies[0] ?? null,
    [strategies, editingId]
  );

  const orderedChecklistFlow = useMemo(
    () =>
      checklistStrategy ? orderStrategyRulesByFlow(checklistStrategy.rules) : [],
    [checklistStrategy]
  );

  const trackableRules = useMemo(
    () => orderedChecklistFlow.filter((r) => r.kind !== 'note'),
    [orderedChecklistFlow]
  );

  const liveChecklistScore = useMemo(() => {
    if (trackableRules.length === 0) return 100;
    return computeAdherenceScore(
      trackableRules.map((r) => ({
        id: r.id,
        label: r.label,
        followed: Boolean(checkedRuleIds[r.id]),
      }))
    );
  }, [trackableRules, checkedRuleIds]);

  const followedChecklistCount = useMemo(
    () => trackableRules.filter((r) => Boolean(checkedRuleIds[r.id])).length,
    [trackableRules, checkedRuleIds]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">
          Strategy Flowchart Studio
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Build IF / THEN / ELSE decision trees on the 2D graph plane and manage strategies from the terminal below.
        </p>
      </div>

      {/* 2D Flowchart Plane + Command Terminal */}
      <div>
        <StrategyFlowCanvas
          strategyName={strategyName}
          isActive={isActive}
          isDirty={isDirty}
          nodes={nodes}
          onChangeNodes={handleChangeNodes}
          onAddNode={(kind, parentId, branch) =>
            handleAddNode(kind, parentId, branch)
          }
        />
        <StrategyTerminal
          logs={logs}
          busy={busy}
          onExecute={handleCommand}
        />
      </div>

      {/* Saved Strategies Quick Loader */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Saved Strategies ({strategies.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Click any card to load onto the 2D plane
          </span>
        </div>

        {strategies.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            No strategies saved yet. Type{' '}
            <code className="text-emerald-400">save</code> in the terminal above to save your first flowchart.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {strategies.map((strategy, idx) => {
              const isSelected = editingId === strategy.id;
              return (
                <button
                  key={strategy.id}
                  type="button"
                  onClick={() => loadStrategy(strategy)}
                  className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                    isSelected
                      ? 'border-emerald-500/60 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-100">
                      {idx + 1}. {strategy.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        strategy.is_active
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {strategy.is_active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                    <GitBranch className="h-3 w-3 text-cyan-400" />
                    <span>{strategy.rules?.length ?? 0} flowchart nodes</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Saved Strategy Flow Checklist (Track Strategy Adherence) */}
      {checklistStrategy && orderedChecklistFlow.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Flow Checklist: {checklistStrategy.name}
              </h2>
              <p className="text-xs text-slate-400">
                Check off each rule node in your saved flow to verify adherence before or during a trade.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {trackableRules.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      for (const r of trackableRules) next[r.id] = true;
                      setCheckedRuleIds((prev) => ({ ...prev, ...next }));
                    }}
                    className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    Check All
                  </button>
                  <span className="text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={() => setCheckedRuleIds({})}
                    className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Reset
                  </button>
                  <span
                    className={`ml-1 rounded-lg border px-2.5 py-1 text-xs font-mono font-semibold ${
                      liveChecklistScore === 100
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                        : liveChecklistScore >= 50
                        ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                        : 'border-rose-500/30 bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {followedChecklistCount}/{trackableRules.length} (
                    {liveChecklistScore}%)
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={openNewTradeModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Log Trade
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {orderedChecklistFlow.map((rule, idx) => {
              const meta = getNodeMeta(rule.kind);
              const Icon = meta.icon;

              if (rule.kind === 'note') {
                return (
                  <div
                    key={rule.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-300"
                  >
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                    >
                      <Icon className="h-2.5 w-2.5" />
                      {meta.label}
                    </span>
                    <p className="whitespace-pre-wrap break-words leading-relaxed">
                      {rule.label}
                    </p>
                  </div>
                );
              }

              const isChecked = Boolean(checkedRuleIds[rule.id]);
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() =>
                    setCheckedRuleIds((prev) => ({
                      ...prev,
                      [rule.id]: !prev[rule.id],
                    }))
                  }
                  className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    isChecked
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {isChecked ? (
                    <CheckSquare className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 mt-0.5 text-slate-500" />
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-500">
                        #{idx + 1}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                      >
                        <Icon className="h-2.5 w-2.5" />
                        {meta.label}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                      {rule.label}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 mt-0.5 font-mono text-[10px] uppercase ${
                      isChecked ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    {isChecked ? 'Followed' : 'Pending'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
