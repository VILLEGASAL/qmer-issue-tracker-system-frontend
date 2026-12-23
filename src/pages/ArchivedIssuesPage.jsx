import { useCallback, useEffect, useState } from 'react';
import { Calendar, RefreshCw, Search, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { IssueCard } from '../components/issues/IssueCard.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import './ArchivedIssuesPage.css';

function getTodayDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ArchivedIssuesPage() {
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [archivedIssues, setArchivedIssues] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedDay, setSelectedDay] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  const fetchArchivedIssues = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const params = new URLSearchParams({
          status: 'done',
          page: String(page),
          page_size: String(pageSize),
        });
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (selectedDay) params.set('resolved_date', selectedDay);

        const data = await api.get(`/api/v1/issues?${params.toString()}`, { signal });
        const list = Array.isArray(data) ? data : data?.items || [];
        setArchivedIssues(list);
        setTotal(typeof data?.total === 'number' ? data.total : list.length);
        setTotalPages(typeof data?.total_pages === 'number' ? data.total_pages : 1);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Could not load archived issues.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, pageSize, debouncedSearch, selectedDay]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchArchivedIssues(controller.signal);
    return () => controller.abort();
  }, [fetchArchivedIssues]);

  // Live sync on newly resolved issues or reconnect
  useEffect(() => {
    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming) return;
      if (incoming.status === 'done' || archivedIssues.some((item) => item.id === incoming.id)) {
        fetchArchivedIssues();
      }
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchArchivedIssues();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [subscribeIssueEvents, subscribeReconnect, fetchArchivedIssues, archivedIssues]);

  const todayKey = getTodayDateKey();
  const hasFilters = Boolean(selectedDay || searchQuery.trim());

  function clearFilters() {
    setSearchQuery('');
    setDebouncedSearch('');
    setSelectedDay('');
    setPage(1);
  }

  return (
    <div className="archived-page">
      <div className="archived-page__header">
        <div className="archived-page__title-group">
          <div className="archived-page__title-row">
            <h2 className="archived-page__heading">Archived Issues</h2>
            <span className="archived-page__count mono">{total} resolved</span>
          </div>
          <p className="archived-page__subtext">
            Completed and resolved EMR concerns are archived here automatically for reference.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => fetchArchivedIssues()}
          disabled={loading}
          aria-label="Refresh archived issues"
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </Button>
      </div>

      {loadError && (
        <Alert variant="error" title="Could not load archived issues">
          <div className="archived-error-row">
            <span>{loadError}</span>
            <Button variant="secondary" size="sm" onClick={() => fetchArchivedIssues()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      <div className="archived-toolbar">
        <div className="archived-search">
          <Search size={15} className="archived-search__icon" aria-hidden="true" />
          <input
            type="search"
            className="form-input archived-search__input"
            placeholder="Search archived ISS-0001, facility, title, reporter..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search archived issues"
          />
        </div>

        <div className="archived-date-controls">
          <div className="archived-date-picker">
            <Calendar size={14} className="archived-date-picker__icon" aria-hidden="true" />
            <input
              type="date"
              className="form-input archived-date-picker__input"
              value={selectedDay}
              onChange={(e) => {
                setSelectedDay(e.target.value);
                setPage(1);
              }}
              aria-label="Filter archived issues by day"
            />
          </div>

          <Button
            variant={selectedDay === todayKey ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              setSelectedDay(selectedDay === todayKey ? '' : todayKey);
              setPage(1);
            }}
          >
            Today
          </Button>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X size={13} aria-hidden="true" />
              <span>Clear</span>
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="archived-loading">
          <LoadingSkeleton rows={5} height={52} />
        </div>
      ) : archivedIssues.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No archived issues match your filters' : 'No archived issues yet'}
          description={
            hasFilters
              ? selectedDay
                ? `No issues were resolved on ${selectedDay}. Try selecting another day or clearing filters.`
                : 'Try adjusting your search query.'
              : 'Issues marked as Done on the Support Dashboard are archived here automatically.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <section className="archived-feed" aria-label="Archived issues list">
            {archivedIssues.map((issue) => (
              <IssueCard key={issue.id} issue={issue} canOperate={false} />
            ))}
          </section>

          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            disabled={loading}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </>
      )}
    </div>
  );
}
