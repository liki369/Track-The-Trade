'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Strategy } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import StrategyLibrary from '@/components/strategies/StrategyLibrary';
import StrategyBuilderShell from '@/components/strategies/StrategyBuilderShell';

function StrategiesPageContent() {
  const { strategies } = useAppContext();
  const searchParams = useSearchParams();
  const router = useRouter();

  const editId = searchParams.get('edit');
  const isNewParam = searchParams.get('new') === '1';

  const [manualBuilder, setManualBuilder] = useState<{
    isBuilding: boolean;
    target: Strategy | null;
  }>({ isBuilding: false, target: null });

  const urlTarget = editId
    ? strategies.find((s) => s.id === editId) ?? null
    : null;
  const isBuildingFromUrl = Boolean(urlTarget) || isNewParam;

  const isBuilding = isBuildingFromUrl || manualBuilder.isBuilding;
  const activeTarget = isBuildingFromUrl ? urlTarget : manualBuilder.target;

  function handleBackToLibrary() {
    setManualBuilder({ isBuilding: false, target: null });
    if (editId || isNewParam) {
      router.replace('/strategies');
    }
  }

  if (isBuilding) {
    return (
      <StrategyBuilderShell
        key={activeTarget?.id ?? 'new-strategy'}
        initialStrategy={activeTarget}
        onBackToLibrary={handleBackToLibrary}
      />
    );
  }

  return (
    <StrategyLibrary
      onCreateNew={() => setManualBuilder({ isBuilding: true, target: null })}
      onEditStrategy={(strategy) =>
        setManualBuilder({ isBuilding: true, target: strategy })
      }
    />
  );
}

export default function StrategiesPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-8 text-sm text-[#A3ADAC]">
          Loading strategies...
        </div>
      }
    >
      <StrategiesPageContent />
    </Suspense>
  );
}
