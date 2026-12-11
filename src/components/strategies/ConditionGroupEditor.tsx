'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CornerDownRight,
  FolderPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  createEmptyConditionGroup,
  createRuleId,
  moveItemInList,
} from '@/lib/strategyAdapter';
import type {
  ConditionGroup,
  ConditionItem,
  ConditionOperator,
  RuleCategory,
} from '@/types/journal';

interface PresetOption {
  label: string;
  conditionType: ConditionItem['conditionType'];
  indicator?: string;
}

interface ConditionGroupEditorProps {
  group: ConditionGroup;
  onChange: (next: ConditionGroup) => void;
  category: RuleCategory;
  presets?: PresetOption[];
  placeholder?: string;
  showIndicatorFields?: boolean;
  depth?: number;
}

export default function ConditionGroupEditor({
  group,
  onChange,
  category,
  presets = [],
  placeholder = 'Add a custom condition...',
  showIndicatorFields = false,
  depth = 0,
}: ConditionGroupEditorProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newTimeframe, setNewTimeframe] = useState('');
  const [newIndicator, setNewIndicator] = useState('');
  const [newRequired, setNewRequired] = useState(true);

  const existingLabels = new Set(
    group.items.map((i) => i.label.trim().toLowerCase())
  );

  function setOperator(op: ConditionOperator) {
    onChange({ ...group, operator: op });
  }

  function handleAddCustom() {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const nextItem: ConditionItem = {
      id: createRuleId('cond'),
      label: trimmed,
      category,
      conditionType: newIndicator.trim() ? 'indicator' : 'custom',
      required: newRequired,
      order: group.items.length,
      timeframe: newTimeframe.trim() || undefined,
      indicator: newIndicator.trim() || undefined,
    };
    onChange({
      ...group,
      items: [...group.items, nextItem],
    });
    setNewLabel('');
    setNewTimeframe('');
    setNewIndicator('');
  }

  function handleTogglePreset(preset: PresetOption) {
    const key = preset.label.trim().toLowerCase();
    if (existingLabels.has(key)) {
      onChange({
        ...group,
        items: group.items.filter((i) => i.label.trim().toLowerCase() !== key),
      });
    } else {
      const nextItem: ConditionItem = {
        id: createRuleId('cond'),
        label: preset.label,
        category,
        conditionType: preset.conditionType,
        required: true,
        order: group.items.length,
        indicator: preset.indicator,
      };
      onChange({
        ...group,
        items: [...group.items, nextItem],
      });
    }
  }

  function handleUpdateItem(id: string, patch: Partial<ConditionItem>) {
    onChange({
      ...group,
      items: group.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  }

  function handleRemoveItem(id: string) {
    onChange({
      ...group,
      items: group.items.filter((item) => item.id !== id),
    });
  }

  function handleMoveItem(index: number, dir: 'up' | 'down') {
    onChange({
      ...group,
      items: moveItemInList(group.items, index, dir).map((item, idx) => ({
        ...item,
        order: idx,
      })),
    });
  }

  function handleAddSubGroup() {
    const sub = createEmptyConditionGroup(
      group.operator === 'AND' ? 'OR' : 'AND',
      `Sub-group ${group.groups.length + 1}`
    );
    onChange({
      ...group,
      groups: [...group.groups, sub],
    });
  }

  function handleUpdateSubGroup(index: number, nextSub: ConditionGroup) {
    onChange({
      ...group,
      groups: group.groups.map((g, i) => (i === index ? nextSub : g)),
    });
  }

  function handleRemoveSubGroup(index: number) {
    onChange({
      ...group,
      groups: group.groups.filter((_, i) => i !== index),
    });
  }

  function handleAddSubRule(parentId: string) {
    onChange({
      ...group,
      items: group.items.map((item) => {
        if (item.id !== parentId) return item;
        const existingSubs = item.subRules ?? [];
        const newSub: ConditionItem = {
          id: createRuleId('sub'),
          label: '',
          category,
          conditionType: item.conditionType,
          required: true,
          order: existingSubs.length,
        };
        return {
          ...item,
          subOperator: item.subOperator ?? 'AND',
          subRules: [...existingSubs, newSub],
        };
      }),
    });
  }

  function handleUpdateSubRule(
    parentId: string,
    subId: string,
    patch: Partial<ConditionItem>
  ) {
    onChange({
      ...group,
      items: group.items.map((item) => {
        if (item.id !== parentId) return item;
        return {
          ...item,
          subRules: (item.subRules ?? []).map((sub) =>
            sub.id === subId ? { ...sub, ...patch } : sub
          ),
        };
      }),
    });
  }

  function handleRemoveSubRule(parentId: string, subId: string) {
    onChange({
      ...group,
      items: group.items.map((item) => {
        if (item.id !== parentId) return item;
        return {
          ...item,
          subRules: (item.subRules ?? []).filter((sub) => sub.id !== subId),
        };
      }),
    });
  }

  function handleMoveSubRule(
    parentId: string,
    subIdx: number,
    dir: 'up' | 'down'
  ) {
    onChange({
      ...group,
      items: group.items.map((item) => {
        if (item.id !== parentId) return item;
        return {
          ...item,
          subRules: moveItemInList(item.subRules ?? [], subIdx, dir).map(
            (sub, idx) => ({ ...sub, order: idx })
          ),
        };
      }),
    });
  }

  return (
    <div
      className={`rounded-xl border border-[#1A4040]/75 p-4 space-y-4 ${
        depth === 0 ? 'bg-[#0E1415]' : 'bg-[#111A1A] ml-2 sm:ml-4'
      }`}
    >
      {/* Group Header: Operator AND/OR + Add Sub-Group */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            role="group"
            aria-label="Condition group operator"
            className="inline-flex rounded-lg border border-[#1A4040] bg-[#090D0E] p-0.5"
          >
            {(['AND', 'OR'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => setOperator(op)}
                className={`rounded-md px-2.5 py-1 text-xs font-mono font-semibold transition cursor-pointer ${
                  group.operator === op
                    ? 'bg-[#EDCB5C] text-[#090D0E]'
                    : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
                }`}
              >
                {op}
              </button>
            ))}
          </div>

          {depth > 0 ? (
            <input
              type="text"
              value={group.label ?? ''}
              onChange={(e) => onChange({ ...group, label: e.target.value })}
              placeholder="Group name (optional)"
              className="rounded-lg border border-[#1A4040] bg-[#090D0E] px-2.5 py-1 text-xs text-[#F3F5F4] placeholder:text-[#697776] focus:outline-none focus:border-[#EDCB5C]"
            />
          ) : (
            <span className="text-xs text-[#A3ADAC]">
              {group.operator === 'AND'
                ? 'All conditions in this group must be met'
                : 'At least one condition in this group must be met'}
            </span>
          )}
        </div>

        {depth < 3 && (
          <button
            type="button"
            onClick={handleAddSubGroup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 px-2.5 py-1.5 text-xs font-medium text-[#A3ADAC] hover:text-[#F3F5F4] transition cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#EDCB5C]" />
            + Nested {group.operator === 'AND' ? 'OR' : 'AND'} Rule Group
          </button>
        )}
      </div>

      {/* Preset Checkboxes */}
      {presets.length > 0 && depth === 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#697776]">
            Quick Presets
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {presets.map((preset) => {
              const checked = existingLabels.has(
                preset.label.trim().toLowerCase()
              );
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleTogglePreset(preset)}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition cursor-pointer ${
                    checked
                      ? 'border-[#EDCB5C]/60 bg-[#172222] text-[#F3F5F4]'
                      : 'border-[#1A4040]/60 bg-[#090D0E] text-[#A3ADAC] hover:border-[#1A4040] hover:text-[#F3F5F4]'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-[#EDCB5C] bg-[#EDCB5C] text-[#090D0E]'
                        : 'border-[#697776] bg-transparent'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Conditions List */}
      {group.items.length > 0 && (
        <div className="space-y-2">
          {group.items.map((item, idx) => {
            const subRules = item.subRules ?? [];
            const subOp = item.subOperator ?? 'AND';
            return (
              <div
                key={item.id}
                className="rounded-lg border border-[#1A4040]/70 bg-[#111A1A] p-2.5 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="shrink-0 font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#172222] text-[#EDCB5C] border border-[#1A4040]">
                    {idx === 0 ? 'RULE' : group.operator}
                  </span>

                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      handleUpdateItem(item.id, { label: e.target.value })
                    }
                    aria-label={`Condition ${idx + 1}`}
                    className="flex-1 min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm text-[#F3F5F4] focus:border-[#1A4040] focus:bg-[#090D0E] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {showIndicatorFields && (
                      <>
                        <input
                          type="text"
                          value={item.timeframe ?? ''}
                          onChange={(e) =>
                            handleUpdateItem(item.id, {
                              timeframe: e.target.value || undefined,
                            })
                          }
                          placeholder="TF"
                          aria-label="Timeframe"
                          className="w-14 rounded-md border border-[#1A4040] bg-[#090D0E] px-2 py-1 text-xs font-mono text-[#A3ADAC] focus:border-[#EDCB5C] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.indicator ?? ''}
                          onChange={(e) =>
                            handleUpdateItem(item.id, {
                              indicator: e.target.value || undefined,
                            })
                          }
                          placeholder="Indicator"
                          aria-label="Indicator"
                          className="w-24 rounded-md border border-[#1A4040] bg-[#090D0E] px-2 py-1 text-xs text-[#A3ADAC] focus:border-[#EDCB5C] focus:outline-none"
                        />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => handleAddSubRule(item.id)}
                      title="Link a sub-rule directly under this main rule"
                      className="inline-flex items-center gap-1 rounded-md border border-[#1A4040] bg-[#090D0E] px-2 py-1 text-[10px] font-medium text-[#A3ADAC] hover:border-[#EDCB5C]/50 hover:text-[#EDCB5C] transition cursor-pointer"
                    >
                      <CornerDownRight className="h-3 w-3" />
                      Sub-rule
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItem(item.id, { required: !item.required })
                      }
                      className={`rounded-md px-2 py-1 text-[10px] font-mono font-semibold uppercase border transition cursor-pointer ${
                        item.required
                          ? 'border-[#EDCB5C]/40 bg-[#EDCB5C]/10 text-[#EDCB5C]'
                          : 'border-[#1A4040] bg-[#090D0E] text-[#697776]'
                      }`}
                    >
                      {item.required ? 'Required' : 'Optional'}
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveItem(idx, 'up')}
                      aria-label="Move condition up"
                      className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === group.items.length - 1}
                      onClick={() => handleMoveItem(idx, 'down')}
                      aria-label="Move condition down"
                      className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label="Remove condition"
                      className="rounded p-1 text-[#697776] hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Linked Sub-Rules */}
                {subRules.length > 0 && (
                  <div className="ml-3 sm:ml-6 pl-3 border-l-2 border-[#EDCB5C]/40 space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#A3ADAC]">
                          Linked Sub-Rules
                        </span>
                        <div className="inline-flex rounded-md border border-[#1A4040] bg-[#090D0E] p-0.5">
                          {(['AND', 'OR'] as const).map((op) => (
                            <button
                              key={op}
                              type="button"
                              onClick={() =>
                                handleUpdateItem(item.id, { subOperator: op })
                              }
                              className={`rounded px-2 py-0.5 text-[10px] font-mono font-semibold transition cursor-pointer ${
                                subOp === op
                                  ? 'bg-[#EDCB5C] text-[#090D0E]'
                                  : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
                              }`}
                            >
                              {op}
                            </button>
                          ))}
                        </div>
                      </div>
                      <span className="text-[10px] text-[#697776]">
                        {subOp === 'OR'
                          ? 'Any 1 sub-rule checks the main rule'
                          : 'All required (or 1 optional) sub-rule checks the main rule'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {subRules.map((sub, subIdx) => (
                        <div
                          key={sub.id}
                          className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-[#1A4040]/60 bg-[#0E1415] px-2.5 py-2"
                        >
                          <span className="shrink-0 font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#172222] text-[#A3ADAC] border border-[#1A4040]">
                            {subIdx === 0 ? 'SUB' : subOp}
                          </span>
                          <input
                            type="text"
                            value={sub.label}
                            onChange={(e) =>
                              handleUpdateSubRule(item.id, sub.id, {
                                label: e.target.value,
                              })
                            }
                            placeholder="Describe linked sub-rule..."
                            aria-label={`Sub-rule ${subIdx + 1} for ${item.label || `Rule ${idx + 1}`}`}
                            className="flex-1 min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-xs text-[#F3F5F4] placeholder-[#697776] focus:border-[#1A4040] focus:bg-[#090D0E] focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSubRule(item.id, sub.id, {
                                  required: !sub.required,
                                })
                              }
                              className={`rounded-md px-2 py-0.5 text-[10px] font-mono font-semibold uppercase border transition cursor-pointer ${
                                sub.required
                                  ? 'border-[#EDCB5C]/40 bg-[#EDCB5C]/10 text-[#EDCB5C]'
                                  : 'border-[#1A4040] bg-[#090D0E] text-[#697776]'
                              }`}
                            >
                              {sub.required ? 'Required' : 'Optional'}
                            </button>
                            <button
                              type="button"
                              disabled={subIdx === 0}
                              onClick={() =>
                                handleMoveSubRule(item.id, subIdx, 'up')
                              }
                              aria-label="Move sub-rule up"
                              className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={subIdx === subRules.length - 1}
                              onClick={() =>
                                handleMoveSubRule(item.id, subIdx, 'down')
                              }
                              aria-label="Move sub-rule down"
                              className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveSubRule(item.id, sub.id)
                              }
                              aria-label="Remove sub-rule"
                              className="rounded p-1 text-[#697776] hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Nested Sub-Groups */}
      {group.groups.map((sub, idx) => (
        <div key={sub.id} className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-mono font-semibold text-[#EDCB5C]">
              {group.operator} GROUP ({sub.operator})
            </span>
            <button
              type="button"
              onClick={() => handleRemoveSubGroup(idx)}
              className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
            >
              Remove Group
            </button>
          </div>
          <ConditionGroupEditor
            group={sub}
            onChange={(nextSub) => handleUpdateSubGroup(idx, nextSub)}
            category={category}
            placeholder={placeholder}
            showIndicatorFields={showIndicatorFields}
            depth={depth + 1}
          />
        </div>
      ))}

      {/* Add Custom Condition Input */}
      <div className="flex flex-col sm:flex-row gap-2 pt-1">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-lg border border-[#1A4040] bg-[#090D0E] px-3 py-2 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
        />

        {showIndicatorFields && (
          <div className="flex gap-2">
            <input
              type="text"
              value={newTimeframe}
              onChange={(e) => setNewTimeframe(e.target.value)}
              placeholder="TF (e.g. 15m)"
              className="w-24 rounded-lg border border-[#1A4040] bg-[#090D0E] px-2.5 py-2 text-xs font-mono text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
            />
            <input
              type="text"
              value={newIndicator}
              onChange={(e) => setNewIndicator(e.target.value)}
              placeholder="Indicator"
              className="w-28 rounded-lg border border-[#1A4040] bg-[#090D0E] px-2.5 py-2 text-xs text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => setNewRequired((prev) => !prev)}
          className={`rounded-lg border px-2.5 py-2 text-xs font-mono transition cursor-pointer ${
            newRequired
              ? 'border-[#EDCB5C]/40 bg-[#EDCB5C]/10 text-[#EDCB5C]'
              : 'border-[#1A4040] bg-[#090D0E] text-[#697776]'
          }`}
        >
          {newRequired ? 'Required' : 'Optional'}
        </button>

        <button
          type="button"
          onClick={handleAddCustom}
          disabled={!newLabel.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#172222] hover:bg-[#1A4040] border border-[#1A4040] disabled:opacity-40 px-3.5 py-2 text-xs font-semibold text-[#F3F5F4] transition cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-[#EDCB5C]" />
          Add
        </button>
      </div>
    </div>
  );
}
