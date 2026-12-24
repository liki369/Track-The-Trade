'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { createRuleId, moveItemInList } from '@/lib/strategyAdapter';
import type {
  ConditionalBlock,
  ConditionalBlockKind,
  StrategyDocumentV2,
} from '@/types/journal';
import { Button } from '@/components/ui';

interface AdvancedConditionalBuilderProps {
  name: string;
  description: string;
  doc: StrategyDocumentV2;
  busy: boolean;
  onChangeName: (name: string) => void;
  onChangeDescription: (description: string) => void;
  onChangeDoc: (next: StrategyDocumentV2) => void;
  onSaveDraft: () => void;
  onSaveActivate: () => void;
}

const BLOCK_KINDS: Array<{
  kind: ConditionalBlockKind;
  label: string;
  badgeClass: string;
  placeholder: string;
}> = [
  {
    kind: 'if',
    label: 'IF',
    badgeClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]',
    placeholder: 'Condition (e.g. 1H liquidity sweep occurs at session open)',
  },
  {
    kind: 'and',
    label: 'AND',
    badgeClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
    placeholder: 'Additional required condition',
  },
  {
    kind: 'or',
    label: 'OR',
    badgeClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
    placeholder: 'Alternative condition',
  },
  {
    kind: 'wait',
    label: 'WAIT',
    badgeClass:
      'border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] text-[var(--status-warn)]',
    placeholder: 'Wait trigger (e.g. Wait for 15m candle close)',
  },
  {
    kind: 'then',
    label: 'THEN',
    badgeClass:
      'border-[var(--status-profit)]/40 bg-[var(--status-profit-bg)] text-[var(--status-profit)]',
    placeholder: 'Execution action (e.g. Enter Long on retest)',
  },
  {
    kind: 'else',
    label: 'ELSE',
    badgeClass:
      'border-[var(--status-loss)]/40 bg-[var(--status-loss-bg)] text-[var(--status-loss)]',
    placeholder: 'Fallback action (e.g. Stay flat, no trade)',
  },
  {
    kind: 'invalidate',
    label: 'INVALIDATE',
    badgeClass:
      'border-[var(--status-loss)]/40 bg-[var(--status-loss-bg)] text-[var(--status-loss)]',
    placeholder: 'Setup invalidation rule',
  },
  {
    kind: 'risk',
    label: 'RISK',
    badgeClass:
      'border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] text-[var(--accent-primary)]',
    placeholder: 'Risk rule (e.g. Max 1% risk, hard SL below swing)',
  },
  {
    kind: 'exit',
    label: 'EXIT',
    badgeClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
    placeholder: 'Exit / Take-Profit rule (e.g. Close 50% at 2R)',
  },
];

function getBlockMeta(kind: ConditionalBlockKind) {
  return BLOCK_KINDS.find((b) => b.kind === kind) ?? BLOCK_KINDS[0];
}

function updateBlockTree(
  blocks: ConditionalBlock[],
  targetId: string,
  updater: (b: ConditionalBlock) => ConditionalBlock
): ConditionalBlock[] {
  return blocks.map((b) => {
    if (b.id === targetId) return updater(b);
    if (b.children.length > 0) {
      return {
        ...b,
        children: updateBlockTree(b.children, targetId, updater),
      };
    }
    return b;
  });
}

function removeBlockFromTree(
  blocks: ConditionalBlock[],
  targetId: string
): ConditionalBlock[] {
  return blocks
    .filter((b) => b.id !== targetId)
    .map((b) => ({
      ...b,
      children: removeBlockFromTree(b.children, targetId),
    }));
}

function renderPreviewLines(
  blocks: ConditionalBlock[],
  depth = 0
): Array<{ id: string; depth: number; kind: ConditionalBlockKind; text: string }> {
  const lines: Array<{
    id: string;
    depth: number;
    kind: ConditionalBlockKind;
    text: string;
  }> = [];
  for (const b of blocks) {
    lines.push({
      id: b.id,
      depth,
      kind: b.kind,
      text: b.condition.trim() || '(empty condition)',
    });
    if (b.children.length > 0) {
      lines.push(...renderPreviewLines(b.children, depth + 1));
    }
  }
  return lines;
}

interface BlockCardProps {
  block: ConditionalBlock;
  index: number;
  total: number;
  depth: number;
  onUpdate: (id: string, patch: Partial<ConditionalBlock>) => void;
  onRemove: (id: string) => void;
  onMove: (index: number, dir: 'up' | 'down') => void;
  onAddChild: (parentId: string, kind: ConditionalBlockKind) => void;
  onMoveChild: (parentId: string, childIndex: number, dir: 'up' | 'down') => void;
}

function BlockCard({
  block,
  index,
  total,
  depth,
  onUpdate,
  onRemove,
  onMove,
  onAddChild,
  onMoveChild,
}: BlockCardProps) {
  const [expanded, setExpanded] = useState(true);
  const meta = getBlockMeta(block.kind);

  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-3 ${
        depth > 0 ? 'ml-3 sm:ml-6 border-l-2 border-l-[var(--accent-primary)]/50' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          aria-label={expanded ? 'Collapse block' : 'Expand block'}
          className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <select
          value={block.kind}
          onChange={(e) =>
            onUpdate(block.id, {
              kind: e.target.value as ConditionalBlockKind,
              title: e.target.value.toUpperCase(),
            })
          }
          aria-label="Logic operator"
          className={`rounded-lg border px-2.5 py-1 text-xs font-mono font-bold uppercase focus:outline-none cursor-pointer ${meta.badgeClass}`}
        >
          {BLOCK_KINDS.map((k) => (
            <option
              key={k.kind}
              value={k.kind}
              className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
            >
              {k.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={block.condition}
          onChange={(e) => onUpdate(block.id, { condition: e.target.value })}
          placeholder={meta.placeholder}
          className="flex-1 min-w-[180px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onUpdate(block.id, { required: !block.required })}
            className={`rounded-md border px-2 py-1 text-[10px] font-mono uppercase cursor-pointer ${
              block.required
                ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
            }`}
          >
            {block.required ? 'Req' : 'Opt'}
          </button>

          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(index, 'up')}
            aria-label="Move block up"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(index, 'down')}
            aria-label="Move block down"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(block.id)}
            aria-label="Remove block"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-loss-bg)] hover:text-[var(--status-loss)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-2.5 pl-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={block.value ?? ''}
              onChange={(e) =>
                onUpdate(block.id, { value: e.target.value || undefined })
              }
              placeholder="Optional parameter / threshold (e.g. 15m, 1.5R, 1%)"
              className="w-full sm:w-80 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            {depth < 4 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <CornerDownRight
                  className="h-3.5 w-3.5 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                {(
                  [
                    'if',
                    'and',
                    'or',
                    'wait',
                    'then',
                    'else',
                    'invalidate',
                    'risk',
                    'exit',
                  ] as const
                ).map((childKind) => (
                  <button
                    key={childKind}
                    type="button"
                    onClick={() => onAddChild(block.id, childKind)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]/50 px-2 py-1 text-[10px] font-mono uppercase text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    + {childKind}
                  </button>
                ))}
              </div>
            )}
          </div>

          {block.children.length > 0 && (
            <div className="space-y-2 pt-1">
              {block.children.map((child, childIdx) => (
                <BlockCard
                  key={child.id}
                  block={child}
                  index={childIdx}
                  total={block.children.length}
                  depth={depth + 1}
                  onUpdate={onUpdate}
                  onRemove={onRemove}
                  onMove={(idx, dir) => onMoveChild(block.id, idx, dir)}
                  onAddChild={onAddChild}
                  onMoveChild={onMoveChild}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdvancedConditionalBuilder({
  name,
  description,
  doc,
  busy,
  onChangeName,
  onChangeDescription,
  onChangeDoc,
  onSaveDraft,
  onSaveActivate,
}: AdvancedConditionalBuilderProps) {
  function setBlocks(next: ConditionalBlock[]) {
    onChangeDoc({ ...doc, conditionalBlocks: next });
  }

  function handleAddRootBlock(kind: ConditionalBlockKind) {
    const nextBlock: ConditionalBlock = {
      id: createRuleId('blk'),
      kind,
      title: kind.toUpperCase(),
      condition: '',
      required: true,
      order: doc.conditionalBlocks.length,
      children: [],
    };
    setBlocks([...doc.conditionalBlocks, nextBlock]);
  }

  function handleUpdateBlock(id: string, patch: Partial<ConditionalBlock>) {
    setBlocks(
      updateBlockTree(doc.conditionalBlocks, id, (b) => ({ ...b, ...patch }))
    );
  }

  function handleRemoveBlock(id: string) {
    setBlocks(removeBlockFromTree(doc.conditionalBlocks, id));
  }

  function handleMoveRoot(index: number, dir: 'up' | 'down') {
    setBlocks(moveItemInList(doc.conditionalBlocks, index, dir));
  }

  function handleAddChild(parentId: string, kind: ConditionalBlockKind) {
    setBlocks(
      updateBlockTree(doc.conditionalBlocks, parentId, (parent) => ({
        ...parent,
        children: [
          ...parent.children,
          {
            id: createRuleId('blk'),
            kind,
            title: kind.toUpperCase(),
            condition: '',
            required: true,
            order: parent.children.length,
            children: [],
          },
        ],
      }))
    );
  }

  function handleMoveChild(
    parentId: string,
    childIndex: number,
    dir: 'up' | 'down'
  ) {
    setBlocks(
      updateBlockTree(doc.conditionalBlocks, parentId, (parent) => ({
        ...parent,
        children: moveItemInList(parent.children, childIndex, dir),
      }))
    );
  }

  const previewLines = renderPreviewLines(doc.conditionalBlocks);

  return (
    <div className="space-y-6">
      {/* Name & Description */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="adv-strat-name"
            className="block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
          >
            Strategy Name *
          </label>
          <input
            id="adv-strat-name"
            type="text"
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="e.g. London Breakout Conditional Logic"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="adv-strat-desc"
            className="block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
          >
            Description
          </label>
          <input
            id="adv-strat-desc"
            type="text"
            value={description}
            onChange={(e) => onChangeDescription(e.target.value)}
            placeholder="Summary of conditional execution flow..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>

      {/* Main Grid: Structured Logic Editor + Readable Conditional Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Conditional Logic Blocks
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Build nested IF / THEN / ELSE / AND / OR / WAIT / INVALIDATE / RISK / EXIT rules.
              </p>
            </div>
          </div>

          {/* Add Block Toolbar */}
          <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[var(--border-subtle)]">
            {BLOCK_KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                onClick={() => handleAddRootBlock(k.kind)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/50 px-2.5 py-1.5 text-xs font-mono font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Plus
                  className="h-3 w-3 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                {k.label}
              </button>
            ))}
          </div>

          {doc.conditionalBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-8 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                No conditional blocks yet. Click{' '}
                <span className="text-[var(--accent-primary)] font-mono font-semibold">
                  + IF
                </span>{' '}
                above to start your logic tree.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {doc.conditionalBlocks.map((block, idx) => (
                <BlockCard
                  key={block.id}
                  block={block}
                  index={idx}
                  total={doc.conditionalBlocks.length}
                  depth={0}
                  onUpdate={handleUpdateBlock}
                  onRemove={handleRemoveBlock}
                  onMove={handleMoveRoot}
                  onAddChild={handleAddChild}
                  onMoveChild={handleMoveChild}
                />
              ))}
            </div>
          )}
        </div>

        {/* Readable Conditional Preview */}
        <div className="xl:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Conditional Preview
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Human-readable execution logic
              </p>
            </div>

            {previewLines.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] italic py-4">
                Add conditional blocks to preview your strategy logic.
              </p>
            ) : (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-1.5 font-mono text-xs max-h-[420px] overflow-y-auto">
                {previewLines.map((line) => (
                  <div
                    key={line.id}
                    style={{ paddingLeft: `${line.depth * 14}px` }}
                    className="flex items-start gap-2 leading-relaxed"
                  >
                    <span className="text-[var(--accent-primary)] font-bold shrink-0 uppercase">
                      {line.kind}
                    </span>
                    <span className="text-[var(--text-primary)] break-words">
                      {line.text}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={onSaveDraft}
            >
              {busy ? 'Saving...' : 'Save Draft'}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={onSaveActivate}
            >
              {busy ? 'Saving...' : 'Save & Activate'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
