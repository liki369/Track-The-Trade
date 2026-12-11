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
    badgeClass: 'border-[#1A4040] bg-[#172222] text-[#EDCB5C]',
    placeholder: 'Condition (e.g. 1H liquidity sweep occurs at session open)',
  },
  {
    kind: 'and',
    label: 'AND',
    badgeClass: 'border-[#1A4040] bg-[#172222] text-[#A3ADAC]',
    placeholder: 'Additional required condition',
  },
  {
    kind: 'or',
    label: 'OR',
    badgeClass: 'border-[#1A4040] bg-[#172222] text-[#A3ADAC]',
    placeholder: 'Alternative condition',
  },
  {
    kind: 'wait',
    label: 'WAIT',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    placeholder: 'Wait trigger (e.g. Wait for 15m candle close)',
  },
  {
    kind: 'then',
    label: 'THEN',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    placeholder: 'Execution action (e.g. Enter Long on retest)',
  },
  {
    kind: 'else',
    label: 'ELSE',
    badgeClass: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
    placeholder: 'Fallback action (e.g. Stay flat, no trade)',
  },
  {
    kind: 'invalidate',
    label: 'INVALIDATE',
    badgeClass: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
    placeholder: 'Setup invalidation rule',
  },
  {
    kind: 'risk',
    label: 'RISK',
    badgeClass: 'border-[#1A4040] bg-[#172222] text-[#EDCB5C]',
    placeholder: 'Risk rule (e.g. Max 1% risk, hard SL below swing)',
  },
  {
    kind: 'exit',
    label: 'EXIT',
    badgeClass: 'border-[#1A4040] bg-[#172222] text-[#F3F5F4]',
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
      className={`rounded-xl border border-[#1A4040]/75 bg-[#0E1415] p-3.5 space-y-3 ${
        depth > 0 ? 'ml-3 sm:ml-6 border-l-2 border-l-[#EDCB5C]/50' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          aria-label={expanded ? 'Collapse block' : 'Expand block'}
          className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] cursor-pointer"
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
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
            <option key={k.kind} value={k.kind} className="bg-[#090D0E] text-[#F3F5F4]">
              {k.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={block.condition}
          onChange={(e) => onUpdate(block.id, { condition: e.target.value })}
          placeholder={meta.placeholder}
          className="flex-1 min-w-[180px] rounded-lg border border-[#1A4040] bg-[#090D0E] px-3 py-1.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onUpdate(block.id, { required: !block.required })}
            className={`rounded-md border px-2 py-1 text-[10px] font-mono uppercase cursor-pointer ${
              block.required
                ? 'border-[#EDCB5C]/40 bg-[#EDCB5C]/10 text-[#EDCB5C]'
                : 'border-[#1A4040] bg-[#090D0E] text-[#697776]'
            }`}
          >
            {block.required ? 'Req' : 'Opt'}
          </button>

          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(index, 'up')}
            aria-label="Move block up"
            className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(index, 'down')}
            aria-label="Move block down"
            className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(block.id)}
            aria-label="Remove block"
            className="rounded p-1 text-[#697776] hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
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
              className="w-full sm:w-80 rounded-lg border border-[#1A4040]/70 bg-[#090D0E] px-2.5 py-1.5 text-xs font-mono text-[#A3ADAC] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
            />
            {depth < 4 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <CornerDownRight className="h-3.5 w-3.5 text-[#697776]" />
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
                    className="rounded-md border border-[#1A4040] bg-[#111A1A] hover:border-[#EDCB5C]/50 px-2 py-1 text-[10px] font-mono uppercase text-[#A3ADAC] hover:text-[#F3F5F4] cursor-pointer"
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
      <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="adv-strat-name"
            className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
          >
            Strategy Name *
          </label>
          <input
            id="adv-strat-name"
            type="text"
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="e.g. London Breakout Conditional Logic"
            className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="adv-strat-desc"
            className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
          >
            Description
          </label>
          <input
            id="adv-strat-desc"
            type="text"
            value={description}
            onChange={(e) => onChangeDescription(e.target.value)}
            placeholder="Summary of conditional execution flow..."
            className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
          />
        </div>
      </div>

      {/* Main Grid: Structured Logic Editor + Readable Conditional Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F3F5F4]">
                Conditional Logic Blocks
              </h2>
              <p className="text-xs text-[#A3ADAC]">
                Build nested IF / THEN / ELSE / AND / OR / WAIT / INVALIDATE / RISK / EXIT rules.
              </p>
            </div>
          </div>

          {/* Add Block Toolbar */}
          <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[#1A4040]/60">
            {BLOCK_KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                onClick={() => handleAddRootBlock(k.kind)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#1A4040] bg-[#0E1415] hover:border-[#EDCB5C]/50 px-2.5 py-1.5 text-xs font-mono font-semibold text-[#F3F5F4] transition cursor-pointer"
              >
                <Plus className="h-3 w-3 text-[#EDCB5C]" />
                {k.label}
              </button>
            ))}
          </div>

          {doc.conditionalBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#1A4040] bg-[#0E1415] p-8 text-center">
              <p className="text-sm text-[#A3ADAC]">
                No conditional blocks yet. Click <span className="text-[#EDCB5C] font-mono">+ IF</span> above to start your logic tree.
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
        <div className="xl:col-span-4 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F3F5F4]">
                Conditional Preview
              </h3>
              <p className="text-xs text-[#697776]">
                Human-readable execution logic
              </p>
            </div>

            {previewLines.length === 0 ? (
              <p className="text-xs text-[#697776] italic py-4">
                Add conditional blocks to preview your strategy logic.
              </p>
            ) : (
              <div className="rounded-xl border border-[#1A4040]/70 bg-[#090D0E] p-3.5 space-y-1.5 font-mono text-xs max-h-[420px] overflow-y-auto">
                {previewLines.map((line) => (
                  <div
                    key={line.id}
                    style={{ paddingLeft: `${line.depth * 14}px` }}
                    className="flex items-start gap-2 leading-relaxed"
                  >
                    <span className="text-[#EDCB5C] font-bold shrink-0 uppercase">
                      {line.kind}
                    </span>
                    <span className="text-[#F3F5F4] break-words">
                      {line.text}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#1A4040]/60">
            <button
              type="button"
              disabled={busy}
              onClick={onSaveDraft}
              className="rounded-xl border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-[#F3F5F4] transition cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Draft'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onSaveActivate}
              className="rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-[#090D0E] transition cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save & Activate'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
