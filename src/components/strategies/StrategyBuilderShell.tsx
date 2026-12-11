'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GitBranch,
  ListChecks,
  Loader2,
  Save,
  Sliders,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createStrategy, updateStrategy } from '@/lib/db/journal';
import {
  createEmptyStrategyV2,
  createRuleId,
  parseStrategyRules,
  serializeStrategyV2,
} from '@/lib/strategyAdapter';
import type {
  Strategy,
  StrategyBuilderMode,
  StrategyDocumentV2,
  StrategyNodeKind,
  StrategyRule,
  StrategyStatus,
} from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import SimpleChecklistBuilder from '@/components/strategies/SimpleChecklistBuilder';
import AdvancedConditionalBuilder from '@/components/strategies/AdvancedConditionalBuilder';
import StrategyFlowCanvas, {
  type FlowNode,
} from '@/components/StrategyFlowCanvas';

interface StrategyBuilderShellProps {
  initialStrategy: Strategy | null;
  onBackToLibrary: () => void;
}

function toFlowNodes(rules: StrategyRule[] | undefined): FlowNode[] {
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

export default function StrategyBuilderShell({
  initialStrategy,
  onBackToLibrary,
}: StrategyBuilderShellProps) {
  const { userId, setStrategies } = useAppContext();

  const initialParsed = useMemo(
    () =>
      initialStrategy
        ? parseStrategyRules(initialStrategy.rules, initialStrategy.is_active)
        : null,
    [initialStrategy]
  );

  const [strategyId, setStrategyId] = useState<string | null>(
    initialStrategy?.id ?? null
  );
  const [name, setName] = useState<string>(initialStrategy?.name ?? '');
  const [description, setDescription] = useState<string>(
    initialStrategy?.description ?? ''
  );
  const [doc, setDoc] = useState<StrategyDocumentV2>(() =>
    initialParsed
      ? initialParsed.doc
      : createEmptyStrategyV2('simple', 'draft')
  );
  const [flowNodes, setFlowNodes] = useState<FlowNode[]>(() =>
    initialParsed ? toFlowNodes(initialParsed.legacyFlowNodes) : []
  );

  const [mode, setMode] = useState<StrategyBuilderMode>(() =>
    initialParsed?.isLegacy ? 'flowchart' : initialParsed?.doc.mode ?? 'simple'
  );

  const [isDirty, setIsDirty] = useState(false);
  const [saveState, setSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showLegacyJson, setShowLegacyJson] = useState(false);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Unsaved-change browser warning
  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  function handleNameChange(next: string) {
    setName(next);
    setIsDirty(true);
  }

  function handleDescriptionChange(next: string) {
    setDescription(next);
    setIsDirty(true);
  }

  function handleDocChange(next: StrategyDocumentV2) {
    setDoc(next);
    setIsDirty(true);
  }

  function handleModeSwitch(nextMode: StrategyBuilderMode) {
    setMode(nextMode);
    setDoc((prev) => ({ ...prev, mode: nextMode }));
    setIsDirty(true);
  }

  function handleFlowNodesChange(updater: (prev: FlowNode[]) => FlowNode[]) {
    setFlowNodes((prev) => {
      const next = updater(prev);
      setDoc((d) => ({
        ...d,
        legacyFlowNodes: next.map((n) => ({
          id: n.id,
          label: n.label,
          kind: n.kind,
          x: Math.round(n.x),
          y: Math.round(n.y),
          parentId: n.parentId,
          branch: n.branch,
        })),
      }));
      return next;
    });
    setIsDirty(true);
  }

  function handleAddFlowNode(
    kind: StrategyNodeKind,
    parentId: string | null = null,
    branch: StrategyNodeKind | null = null
  ) {
    handleFlowNodesChange((prev) => {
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
      return [
        ...prev,
        {
          id: createRuleId('node'),
          label: '',
          kind,
          x: parent ? Math.max(20, parent.x + offsetX) : 60 + (prev.length % 4) * 280,
          y: parent ? Math.max(20, parent.y + 205) : 40 + Math.floor(prev.length / 4) * 200,
          parentId,
          branch,
        },
      ];
    });
  }

  const persistStrategy = useCallback(
    async (targetStatus?: StrategyStatus, isAutosave = false) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        if (!isAutosave) {
          setError('Strategy name is required before saving.');
        }
        return;
      }

      setError(null);
      if (!isAutosave) setSuccessMsg(null);
      setSaveState('saving');

      const resolvedStatus: StrategyStatus = targetStatus ?? doc.status ?? 'draft';
      const isActive = resolvedStatus === 'active';

      const nextDoc = serializeStrategyV2({
        ...doc,
        mode,
        status: resolvedStatus,
        legacyFlowNodes:
          flowNodes.length > 0
            ? flowNodes.map((n) => ({
                id: n.id,
                label: n.label.trim(),
                kind: n.kind,
                x: Math.round(n.x),
                y: Math.round(n.y),
                parentId: n.parentId,
                branch: n.branch,
              }))
            : doc.legacyFlowNodes,
      });

      try {
        const supabase = createClient();
        const payload = {
          name: trimmedName,
          description: description.trim() || null,
          is_active: isActive,
          rules: nextDoc,
        };

        if (strategyId) {
          const updated = await updateStrategy(
            supabase,
            userId,
            strategyId,
            payload
          );
          setStrategies((prev) =>
            prev.map((s) => (s.id === strategyId ? updated : s))
          );
          setDoc(nextDoc);
        } else {
          const created = await createStrategy(supabase, userId, payload);
          setStrategies((prev) => [created, ...prev]);
          setStrategyId(created.id);
          setDoc(nextDoc);
        }

        setIsDirty(false);
        setSaveState('saved');
        if (!isAutosave) {
          setSuccessMsg(
            isActive
              ? `Strategy "${trimmedName}" saved and activated.`
              : `Strategy "${trimmedName}" saved as draft.`
          );
        }
      } catch (err) {
        setSaveState('error');
        setError(
          err instanceof Error ? err.message : 'Failed to save strategy.'
        );
      }
    },
    [name, description, doc, mode, flowNodes, strategyId, userId, setStrategies]
  );

  // Debounced autosave for existing strategies when dirty and name is non-empty
  useEffect(() => {
    if (!isDirty || !strategyId || !name.trim()) return;
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = setTimeout(() => {
      void persistStrategy(undefined, true);
    }, 1800);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [isDirty, strategyId, name, doc, description, mode, persistStrategy]);

  function handleBack() {
    if (
      isDirty &&
      !window.confirm(
        'You have unsaved changes. Leave the builder without saving?'
      )
    ) {
      return;
    }
    onBackToLibrary();
  }

  function handleConfirmReviewUnparsed() {
    setDoc((prev) => ({
      ...prev,
      legacyUnparsedRules: undefined,
    }));
    setIsDirty(true);
    setSuccessMsg(
      'Legacy unparsed rules acknowledged. Save the strategy to persist.'
    );
  }

  const hasUnparsed =
    Array.isArray(doc.legacyUnparsedRules) &&
    doc.legacyUnparsedRules.length > 0;

  return (
    <div className="space-y-6">
      {/* Top Builder Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3ADAC] hover:text-[#EDCB5C] transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Strategy Library
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[#F3F5F4]">
              {strategyId ? name || 'Edit Strategy' : 'Create New Strategy'}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold border ${
                doc.status === 'active'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : doc.status === 'archived'
                  ? 'border-[#1A4040] bg-[#172222] text-[#697776]'
                  : 'border-[#EDCB5C]/40 bg-[#EDCB5C]/10 text-[#EDCB5C]'
              }`}
            >
              {doc.status.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Autosave Status */}
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-3 py-1.5 text-xs font-mono">
            {saveState === 'saving' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EDCB5C]" />
                <span className="text-[#EDCB5C]">Saving...</span>
              </>
            ) : isDirty ? (
              <span className="text-amber-300">Unsaved changes</span>
            ) : saveState === 'saved' ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Saved</span>
              </>
            ) : (
              <span className="text-[#697776]">
                {strategyId ? 'Autosave ready' : 'Draft not saved yet'}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={saveState === 'saving'}
            onClick={() => void persistStrategy('draft', false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 px-3.5 py-2 text-xs font-semibold text-[#F3F5F4] transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5 text-[#EDCB5C]" />
            Save Draft
          </button>

          <button
            type="button"
            disabled={saveState === 'saving'}
            onClick={() => void persistStrategy('active', false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] px-4 py-2 text-xs font-semibold text-[#090D0E] transition cursor-pointer"
          >
            Save &amp; Activate
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1A4040]/75 bg-[#111A1A] p-2">
        <div
          role="tablist"
          aria-label="Strategy builder modes"
          className="flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'simple'}
            onClick={() => handleModeSwitch('simple')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              mode === 'simple'
                ? 'bg-[#EDCB5C] text-[#090D0E]'
                : 'text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4]'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Simple Checklist (5-Step)
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'advanced'}
            onClick={() => handleModeSwitch('advanced')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              mode === 'advanced'
                ? 'bg-[#EDCB5C] text-[#090D0E]'
                : 'text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Advanced Conditional
          </button>

          {(flowNodes.length > 0 || initialParsed?.isLegacy) && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'flowchart'}
              onClick={() => handleModeSwitch('flowchart')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'flowchart'
                  ? 'bg-[#EDCB5C] text-[#090D0E]'
                  : 'text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4]'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Legacy Flowchart
            </button>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Legacy / Needs Review Section */}
      {hasUnparsed && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                Legacy Rules Need Manual Review
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLegacyJson((p) => !p)}
                className="text-xs font-mono text-amber-200 underline cursor-pointer"
              >
                {showLegacyJson ? 'Hide Original JSON' : 'Inspect Original JSON'}
              </button>
              <button
                type="button"
                onClick={handleConfirmReviewUnparsed}
                className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1 text-xs font-semibold text-[#090D0E] cursor-pointer"
              >
                Mark Reviewed
              </button>
            </div>
          </div>
          <p className="text-xs text-amber-200/90">
            Some legacy rule entries could not be automatically mapped without risking data loss. Their original JSON is preserved below until you confirm.
          </p>
          {showLegacyJson && (
            <pre className="rounded-lg bg-[#090D0E] border border-[#1A4040] p-3 text-xs font-mono text-[#A3ADAC] overflow-x-auto">
              {JSON.stringify(doc.legacyUnparsedRules, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* Active Builder Mode */}
      {mode === 'simple' && (
        <SimpleChecklistBuilder
          name={name}
          description={description}
          doc={doc}
          busy={saveState === 'saving'}
          onChangeName={handleNameChange}
          onChangeDescription={handleDescriptionChange}
          onChangeDoc={handleDocChange}
          onSaveDraft={() => void persistStrategy('draft', false)}
          onSaveActivate={() => void persistStrategy('active', false)}
        />
      )}

      {mode === 'advanced' && (
        <AdvancedConditionalBuilder
          name={name}
          description={description}
          doc={doc}
          busy={saveState === 'saving'}
          onChangeName={handleNameChange}
          onChangeDescription={handleDescriptionChange}
          onChangeDoc={handleDocChange}
          onSaveDraft={() => void persistStrategy('draft', false)}
          onSaveActivate={() => void persistStrategy('active', false)}
        />
      )}

      {mode === 'flowchart' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1A4040]/75 bg-[#111A1A] p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                Strategy Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => handleDescriptionChange(e.target.value)}
                className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
              />
            </div>
          </div>

          <StrategyFlowCanvas
            strategyName={name || 'Untitled Strategy'}
            isActive={doc.status === 'active'}
            isDirty={isDirty}
            nodes={flowNodes}
            onChangeNodes={handleFlowNodesChange}
            onAddNode={(kind, parentId, branch) =>
              handleAddFlowNode(kind, parentId, branch)
            }
          />
        </div>
      )}
    </div>
  );
}
