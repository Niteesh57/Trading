import { useCallback, useEffect, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { Search, Users } from 'lucide-react';
import { getInvestors, getInvestorProfile, getInvestorCategories, syncInvestor } from '@/services/api';
import { EmptyState, PageHeader, SkeletonCards } from '@/components/shared';
import { Input } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { toast } from '@/components/ui/sonner';
import InvestorCard from './parts/InvestorCard';
import InvestorDetail from './parts/InvestorDetail';
import Pagination from './parts/Pagination';
import { INITIAL_CATEGORIES, TYPE_FILTERS, categoryLabel } from './parts/categories';

const SYNC_REFRESH_DELAY_MS = 3500;

export default function InvestorsHub({ selectedInvestorId = null, onSelectInvestor, onSelectStock }) {
  // Directory state
  const [investors, setInvestors] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [investorTypeFilter, setInvestorTypeFilter] = useState('ALL'); // 'ALL' | 'INDIVIDUAL' | 'INSTITUTIONAL'
  const [categoriesList, setCategoriesList] = useState(INITIAL_CATEGORIES);
  const [pageSize, setPageSize] = useState(24);
  const [currentPage, setCurrentPage] = useState(1);

  // Detail state
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Category list with live profile counts
  useEffect(() => {
    let alive = true;
    getInvestorCategories()
      .then((res) => {
        if (!alive || !Array.isArray(res?.categories)) return;
        setCategoriesList([
          { id: 'All', label: categoryLabel('All'), count: res.total_profiles },
          ...res.categories.map((c) => ({ id: c.category, label: categoryLabel(c.category), count: c.count })),
        ]);
      })
      .catch((err) => console.warn('Failed to fetch dynamic investor categories:', err));
    return () => {
      alive = false;
    };
  }, []);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setCurrentPage(1);
    }, 280);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const handleCategoryChange = useCallback((cat) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  }, []);

  const handleTypeChange = useCallback((type) => {
    setInvestorTypeFilter(type);
    setSelectedCategory('All');
    setCurrentPage(1);
  }, []);

  const handlePageSize = useCallback((size) => {
    setPageSize(size);
    setCurrentPage(1);
  }, []);

  // 1. Paginated directory
  const fetchInvestorsList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await getInvestors({
        type: investorTypeFilter === 'ALL' ? null : investorTypeFilter,
        category: selectedCategory === 'All' ? null : selectedCategory,
        query: debouncedQuery,
        limit: pageSize,
        offset: (currentPage - 1) * pageSize,
      });
      setInvestors(res.investors || []);
      setTotalCount(res.total ?? (res.investors?.length || 0));
    } catch (err) {
      console.error('Failed to fetch investors list:', err);
    } finally {
      setLoadingList(false);
    }
  }, [currentPage, pageSize, debouncedQuery, selectedCategory, investorTypeFilter]);

  useEffect(() => {
    fetchInvestorsList();
  }, [fetchInvestorsList]);

  // 2. Selected profile
  useEffect(() => {
    if (!selectedInvestorId) {
      setDetailData(null);
      return undefined;
    }
    let isMounted = true;
    setLoadingDetail(true);
    getInvestorProfile(selectedInvestorId)
      .then((res) => isMounted && setDetailData(res))
      .catch((err) => console.error(`Failed to load investor profile for ${selectedInvestorId}:`, err))
      .finally(() => isMounted && setLoadingDetail(false));
    return () => {
      isMounted = false;
    };
  }, [selectedInvestorId]);

  const handleTriggerSync = useCallback(async () => {
    if (!selectedInvestorId || isSyncing) return;
    const investorId = selectedInvestorId;
    setIsSyncing(true);
    const toastId = toast.loading('Syncing with SEC EDGAR and Wikipedia…');
    try {
      await syncInvestor(investorId);
      setTimeout(async () => {
        try {
          const refreshed = await getInvestorProfile(investorId);
          setDetailData(refreshed);
          toast.success('Profile and holdings synced', { id: toastId });
        } catch (err) {
          console.error('Refresh after sync failed:', err);
          toast.error('Sync started, but the profile could not be refreshed', { id: toastId });
        } finally {
          setIsSyncing(false);
        }
      }, SYNC_REFRESH_DELAY_MS);
    } catch (err) {
      console.error('Sync failed:', err);
      setIsSyncing(false);
      toast.error('Sync failed. Showing cached filings.', { id: toastId });
    }
  }, [selectedInvestorId, isSyncing]);

  const handleSelect = useCallback((id) => onSelectInvestor && onSelectInvestor(id), [onSelectInvestor]);
  const handleBack = useCallback(() => onSelectInvestor && onSelectInvestor(null), [onSelectInvestor]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  useAssistantSurface('investors', {
    controls: {
      search: field(searchQuery, null, setSearchQuery),
      type: field(investorTypeFilter, ['ALL', 'INDIVIDUAL', 'INSTITUTIONAL'], setInvestorTypeFilter),
      profile: field(selectedInvestorId, investors.map(i => i.investor_id), handleSelect),
    },
    read: () => selectedInvestorId ? (document.querySelector('[data-assistant-investor]')?.innerText || selectedInvestorId).slice(0, 1400) :
      `Investor directory · ${totalCount} profiles. ${investors.slice(0, 6).map(i => i.name).join(', ')}.`,
  });

  /* ── Detail view ─────────────────────────────────────────────────────── */
  if (selectedInvestorId && (detailData || loadingDetail)) {
    return (
      <div data-assistant-investor><InvestorDetail
        key={selectedInvestorId}
        detailData={detailData}
        loading={loadingDetail}
        totalCount={totalCount}
        onBack={handleBack}
        onSelectStock={onSelectStock}
        onSync={handleTriggerSync}
        isSyncing={isSyncing}
      /></div>
    );
  }

  /* ── Directory view ──────────────────────────────────────────────────── */
  const countNoun =
    investorTypeFilter === 'INSTITUTIONAL' ? 'institutions' : investorTypeFilter === 'INDIVIDUAL' ? 'individuals' : 'profiles';
  const filtersActive = selectedCategory !== 'All' || searchQuery.trim() !== '';

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title="Profiles"
        description={loadingList && totalCount === 0 ? 'Loading…' : `${totalCount} ${countNoun} · holdings from 13F and Form 4 filings`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search name, org or ticker"
            aria-label="Search profiles"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 pl-8 text-[13px]"
          />
        </div>

        <ToggleGroup type="single" size="md" value={investorTypeFilter} onValueChange={handleTypeChange} aria-label="Profile type">
          {TYPE_FILTERS.map((t) => (
            <ToggleGroupItem key={t.value} value={t.value}>
              {t.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {/* Categories only apply to individuals (same as before the redesign). */}
        {investorTypeFilter === 'INDIVIDUAL' && (
          <Select value={selectedCategory} onValueChange={handleCategoryChange}>
            <SelectTrigger size="sm" aria-label="Category" className="min-w-44">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              {categoriesList.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.label}
                  {cat.count !== undefined && (
                    <span className="ml-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">{cat.count}</span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {loadingList ? (
        <SkeletonCards
          count={12}
          className="grid-cols-[repeat(auto-fill,minmax(260px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] [&>*]:h-44"
        />
      ) : investors.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={Users}
            title="No profiles found"
            description="Try a broader search or another category."
            action={
              filtersActive ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    handleCategoryChange('All');
                  }}
                >
                  Reset filters
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
          {investors.map((inv, idx) => (
            <InvestorCard key={inv.investor_id || idx} investor={inv} onSelect={handleSelect} />
          ))}
        </div>
      )}

      {totalCount > 0 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalCount={totalCount}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={handlePageSize}
        />
      )}
    </div>
  );
}
