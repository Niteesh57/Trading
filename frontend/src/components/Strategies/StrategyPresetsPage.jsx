import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Layers, Plus, Search } from 'lucide-react';
import {
  getBuiltinStrategyTemplates,
  getStrategyPresets,
  createStrategyPreset,
  updateStrategyPreset,
  deleteStrategyPreset,
} from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/misc';
import { toast } from '@/components/ui/sonner';
import { EmptyState, ErrorState, Hint, PageHeader, SectionTitle, SkeletonCards } from '@/components/shared';
import PresetCard from './parts/PresetCard';
import PresetFormDialog from './parts/PresetFormDialog';
import { isTemplateId, toActiveMap } from './parts/presetCatalog';

const NEW_PRESET_DEFAULTS = {
  name: 'My strategy',
  description: '',
  timeframe: '1d',
  indicators: [
    { id: 'ema20', name: 'EMA 20' },
    { id: 'rsi', name: 'RSI (14)' },
  ],
};

export default function StrategyPresetsPage({ onBack, onApplyToChart }) {
  const [templates, setTemplates] = useState([]);
  const [userPresets, setUserPresets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  // Form dialog: { mode: 'create' | 'edit' | 'copy', preset?: object, initial: object }
  const [form, setForm] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [tpls, custom] = await Promise.all([
        getBuiltinStrategyTemplates().catch(() => []),
        getStrategyPresets().catch(() => []),
      ]);
      setTemplates(tpls || []);
      setUserPresets(custom || []);
    } catch {
      setLoadError('Failed to load strategy presets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const matches = useCallback(
    (p) => !searchFilter || (p.name || '').toLowerCase().includes(searchFilter.toLowerCase()),
    [searchFilter]
  );
  const visibleUser = useMemo(() => userPresets.filter(matches), [userPresets, matches]);
  const visibleTemplates = useMemo(() => templates.filter(matches), [templates, matches]);

  const handleApply = useCallback(
    (preset) => {
      onApplyToChart?.(toActiveMap(preset.indicators), preset.timeframe || '1d');
      toast.success(`Applied "${preset.name}" to chart`);
    },
    [onApplyToChart]
  );

  const openCreate = useCallback(() => setForm({ mode: 'create', initial: NEW_PRESET_DEFAULTS }), []);

  const openEdit = useCallback((preset) => {
    setForm({
      mode: isTemplateId(preset.id) ? 'copy' : 'edit',
      preset,
      initial: {
        name: preset.name,
        description: preset.description || '',
        timeframe: preset.timeframe || '1d',
        indicators: preset.indicators || [],
      },
    });
  }, []);

  const handleDuplicate = useCallback(
    async (preset) => {
      try {
        await createStrategyPreset({
          name: `${preset.name} (copy)`,
          description: preset.description || '',
          timeframe: preset.timeframe || '1d',
          indicators: preset.indicators || [],
          is_default: false,
          is_shared: false,
        });
        await loadData();
        toast.success('Preset duplicated');
      } catch (err) {
        toast.error(err?.message || 'Could not duplicate preset.');
      }
    },
    [loadData]
  );

  const handleSubmit = async (values) => {
    try {
      if (form.mode === 'edit' && form.preset && !isTemplateId(form.preset.id)) {
        await updateStrategyPreset(form.preset.id, values);
      } else {
        await createStrategyPreset({ ...values, is_default: false, is_shared: false });
      }
      await loadData();
      setForm(null);
      toast.success('Preset saved');
    } catch (err) {
      toast.error(err?.message || 'Error saving strategy.');
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || isTemplateId(pendingDelete.id)) return;
    setDeleting(true);
    try {
      await deleteStrategyPreset(pendingDelete.id);
      await loadData();
      toast.success(`Deleted "${pendingDelete.name}"`);
      setPendingDelete(null);
    } catch (err) {
      toast.error(err?.message || 'Error deleting preset.');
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
          placeholder="Filter presets"
          aria-label="Filter presets"
          className="h-8 w-48 pl-8 text-[13px]"
        />
      </div>
      <Button size="sm" onClick={openCreate}>
        <Plus /> New preset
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
          title={<Hint id="strategy_preset">Strategy presets</Hint>}
          description="Saved indicator sets and timeframes you can apply to the chart in one click."
          actions={actions}
        />
      </div>

      {loading ? (
        <SkeletonCards count={6} className="md:grid-cols-2 xl:grid-cols-3" />
      ) : loadError ? (
        <Card>
          <ErrorState description={loadError} onRetry={loadData} />
        </Card>
      ) : (
        <>
          <section>
            <SectionTitle>My presets ({userPresets.length})</SectionTitle>
            {visibleUser.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Layers}
                  title={userPresets.length ? 'No presets match this filter' : 'No presets yet'}
                  description={userPresets.length ? undefined : 'Create one or duplicate a template below.'}
                  action={
                    !userPresets.length && (
                      <Button size="sm" variant="outline" onClick={openCreate}>
                        <Plus /> New preset
                      </Button>
                    )
                  }
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleUser.map((p) => (
                  <PresetCard
                    key={p.id}
                    preset={p}
                    isTemplate={false}
                    onApply={handleApply}
                    onEdit={openEdit}
                    onDuplicate={handleDuplicate}
                    onDelete={setPendingDelete}
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <SectionTitle>Templates ({templates.length})</SectionTitle>
            {visibleTemplates.length === 0 ? (
              <Card>
                <EmptyState icon={Layers} title={templates.length ? 'No templates match this filter' : 'No templates available'} />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleTemplates.map((p) => (
                  <PresetCard
                    key={p.id}
                    preset={p}
                    isTemplate
                    onApply={handleApply}
                    onEdit={openEdit}
                    onDuplicate={handleDuplicate}
                    onDelete={setPendingDelete}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <PresetFormDialog
        open={Boolean(form)}
        onOpenChange={(open) => !open && setForm(null)}
        mode={form?.mode}
        initial={form?.initial}
        onSubmit={handleSubmit}
      />

      <Dialog open={Boolean(pendingDelete)} onOpenChange={(open) => !open && !deleting && setPendingDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete preset?</DialogTitle>
            <DialogDescription>
              &ldquo;{pendingDelete?.name}&rdquo; will be removed permanently.
            </DialogDescription>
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
