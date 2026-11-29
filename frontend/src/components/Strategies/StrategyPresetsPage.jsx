import { useCallback, useEffect, useMemo, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { ArrowLeft, Layers, Plus, Search } from 'lucide-react';
import { getStrategyPresets, createStrategyPreset, updateStrategyPreset, deleteStrategyPreset } from '@/services/api';
import { STRATEGIES } from '@/lib/strategies';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/misc';
import { toast } from '@/components/ui/sonner';
import { EmptyState, ErrorState, Hint, PageHeader, SectionTitle, SkeletonCards } from '@/components/shared';
import StrategyCard from './parts/StrategyCard';
import StrategyBuilder from './parts/StrategyBuilder';
import BacktestDialog from './parts/BacktestDialog';
import { applyArgsFor, buildPayload, cardModel, newBuilderState, stateFromStrategy } from './parts/builderModel';

const GRID = 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3';

/** A saved strategy is applied to the chart under the id `user_<presetId>`; accept either form. */
const isAppliedId = (appliedId, item) => Boolean(appliedId) && (appliedId === item.id || appliedId === `user_${item.id}`);

/**
 * Strategies page.
 *  onApplyToChart(indicatorMap, timeframe, strategyDef)   the first two arguments keep the original call shape;
 *                                                         strategyDef is set when the strategy has entry/exit rules
 *  appliedStrategyId / onRemoveStrategy                   optional: show an "Applied" badge and a remove button
 */
export default function StrategyPresetsPage({ onBack, onApplyToChart, appliedStrategyId, onRemoveStrategy }) {
  const [userPresets, setUserPresets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  // Builder: { key, mode: 'create' | 'edit' | 'copy', preset?, initial: { state, dropped?, notice?, allowIndicatorOnly? } }
  const [builder, setBuilder] = useState(null);
  const [backtest, setBacktest] = useState(null); // { strategy }
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setUserPresets((await getStrategyPresets()) || []);
    } catch (err) {
      setUserPresets([]);
      setLoadError(err?.message || 'Could not load your strategies.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const matches = useCallback(
    (item) => {
      const q = searchFilter.trim().toLowerCase();
      return !q || `${item.name || ''} ${item.category || ''}`.toLowerCase().includes(q);
    },
    [searchFilter]
  );
  const visibleUser = useMemo(() => userPresets.filter(matches), [userPresets, matches]);
  const visibleTemplates = useMemo(() => STRATEGIES.filter(matches), [matches]);
  useAssistantSurface('strategies', {
    controls: { search: field(searchFilter, null, setSearchFilter) },
    read: () => 'Matching strategies: ' + [...visibleTemplates, ...visibleUser].map(s => s.name).join(', '),
  });

  const handleApply = useCallback(
    (item) => {
      const { indicatorMap, timeframe, strategyDef } = applyArgsFor(item);
      onApplyToChart?.(indicatorMap, timeframe, strategyDef);
      toast.success(`Applied "${cardModel(item).name}" to chart`);
    },
    [onApplyToChart]
  );

  const handleBacktest = useCallback((item) => setBacktest({ strategy: cardModel(item).strategy }), []);

  const openCreate = useCallback(() => {
    setBuilder({ key: `new-${Date.now()}`, mode: 'create', initial: { state: newBuilderState({ name: 'My strategy' }) } });
  }, []);

  const openEdit = useCallback((item, isTemplate) => {
    const { state, dropped, notice } = stateFromStrategy(item, { copy: isTemplate });
    setBuilder({
      key: `${isTemplate ? 'tpl' : 'edit'}-${item.id}-${Date.now()}`,
      mode: isTemplate ? 'copy' : 'edit',
      preset: isTemplate ? null : item,
      initial: { state, dropped, notice, allowIndicatorOnly: !isTemplate && !item.rules },
    });
  }, []);

  const handleDuplicate = useCallback(
    async (item, isTemplate) => {
      try {
        let payload;
        if (isTemplate || item.rules) {
          // Same path as "Customize": the copy keeps its rules.
          payload = buildPayload(stateFromStrategy(item, { copy: true }).state);
        } else {
          payload = { name: `${item.name} (copy)`, description: item.description || '', timeframe: item.timeframe || '1d', indicators: item.indicators || [], rules: null };
        }
        await createStrategyPreset({ ...payload, is_default: false, is_shared: false });
        await loadData();
        toast.success('Strategy duplicated');
      } catch (err) {
        toast.error(err?.message || 'Could not duplicate strategy.');
      }
    },
    [loadData]
  );

  const handleSave = async (payload) => {
    try {
      if (builder.mode === 'edit' && builder.preset) {
        await updateStrategyPreset(builder.preset.id, payload);
      } else {
        await createStrategyPreset({ ...payload, is_default: false, is_shared: false });
      }
      await loadData();
      setBuilder(null);
      toast.success('Strategy saved');
    } catch (err) {
      toast.error(err?.message || 'Error saving strategy.');
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteStrategyPreset(pendingDelete.id);
      await loadData();
      toast.success(`Deleted "${pendingDelete.name}"`);
      setPendingDelete(null);
    } catch (err) {
      toast.error(err?.message || 'Error deleting strategy.');
    } finally {
      setDeleting(false);
    }
  };

  const actions = (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
          placeholder="Filter strategies"
          aria-label="Filter strategies"
          className="h-8 w-48 pl-8 text-[13px]"
        />
      </div>
      <Button size="sm" onClick={openCreate}>
        <Plus /> New strategy
      </Button>
    </>
  );

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-3">
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 w-fit">
            <ArrowLeft /> Back
          </Button>
        )}
        <PageHeader
          title={<Hint id="strategy_preset">Strategies</Hint>}
          description="Rule-based strategies you can backtest and apply to the chart, plus your saved indicator sets."
          actions={actions}
        />
      </div>

      {loading ? (
        <SkeletonCards count={6} className="md:grid-cols-2 xl:grid-cols-3" />
      ) : (
        <>
          <section>
            <SectionTitle>My strategies ({userPresets.length})</SectionTitle>
            {loadError ? (
              <Card>
                <ErrorState description={loadError} onRetry={loadData} />
              </Card>
            ) : visibleUser.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Layers}
                  title={userPresets.length ? 'No strategies match this filter' : 'No strategies yet'}
                  description={userPresets.length ? undefined : 'Build one or customize a template below.'}
                  action={
                    !userPresets.length && (
                      <Button size="sm" variant="outline" onClick={openCreate}>
                        <Plus /> New strategy
                      </Button>
                    )
                  }
                />
              </Card>
            ) : (
              <div className={GRID}>
                {visibleUser.map((p) => (
                  <StrategyCard
                    key={p.id}
                    item={p}
                    isTemplate={false}
                    isApplied={isAppliedId(appliedStrategyId, p)}
                    onApply={handleApply}
                    onBacktest={handleBacktest}
                    onEdit={(item) => openEdit(item, false)}
                    onDuplicate={(item) => handleDuplicate(item, false)}
                    onDelete={setPendingDelete}
                    onRemoveApplied={onRemoveStrategy}
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <SectionTitle>Templates ({STRATEGIES.length})</SectionTitle>
            {visibleTemplates.length === 0 ? (
              <Card>
                <EmptyState icon={Layers} title="No templates match this filter" />
              </Card>
            ) : (
              <div className={GRID}>
                {visibleTemplates.map((s) => (
                  <StrategyCard
                    key={s.id}
                    item={s}
                    isTemplate
                    isApplied={isAppliedId(appliedStrategyId, s)}
                    onApply={handleApply}
                    onBacktest={handleBacktest}
                    onEdit={(item) => openEdit(item, true)}
                    onDuplicate={(item) => handleDuplicate(item, true)}
                    onDelete={setPendingDelete}
                    onRemoveApplied={onRemoveStrategy}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {builder && (
        <StrategyBuilder
          key={builder.key}
          initial={builder.initial}
          mode={builder.mode}
          onSave={handleSave}
          onTest={(strategy) => setBacktest({ strategy })}
          onClose={() => setBuilder(null)}
        />
      )}

      <BacktestDialog
        open={Boolean(backtest)}
        onOpenChange={(open) => !open && setBacktest(null)}
        strategy={backtest?.strategy || null}
        defaultSymbol="AAPL"
        autoRun
      />

      <Dialog open={Boolean(pendingDelete)} onOpenChange={(open) => !open && !deleting && setPendingDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete strategy?</DialogTitle>
            <DialogDescription>&ldquo;{pendingDelete?.name}&rdquo; will be removed permanently.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
