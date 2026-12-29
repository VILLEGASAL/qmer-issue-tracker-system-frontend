import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilePlus2, RefreshCw, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { IssueCard } from '../components/issues/IssueCard.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import './MySubmissionsPage.css';

export function MySubmissionsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const targetIssueId = Number(searchParams.get('issue')) || null;
  const targetCode = searchParams.get('code') || '';
  const openRepliesFlag = searchParams.get('replies') === '1';

  const [issues, setIssues] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  useEffect(() => {
    if (targetCode) {
      setSearchQuery(targetCode);
      setDebouncedSearch(targetCode);
      setStatusFilter('all');
      setPage(1);
    }
  }, [targetCode]);

  const fetchMyIssues = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const params = new URLSearchParams({
          mine: 'true',
          exclude_status: 'done',
          page: String(page),
          page_size: String(pageSize),
        });
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (debouncedSearch) params.set('search', debouncedSearch);

        const data = await api.get(`/api/v1/issues?${params.toString()}`, { signal });
        const list = Array.isArray(data) ? data : data?.items || [];
        setIssues(list);
        setTotal(typeof data?.total === 'number' ? data.total : list.length);
        setTotalPages(typeof data?.total_pages === 'number' ? data.total_pages : 1);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Could not load your submitted concerns.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, pageSize, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchMyIssues(controller.signal);
    return () => controller.abort();
  }, [fetchMyIssues]);

  useEffect(() => {
    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming || String(incoming.reported_by_id) !== String(user?.id)) return;
      fetchMyIssues();
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchMyIssues();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [subscribeIssueEvents, subscribeReconnect, user?.id, fetchMyIssues]);

  const hasFilters = Boolean(searchQuery.trim() || statusFilter !== 'all');

  function clearFilters() {
    setSearchQuery('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setPage(1);
  }

  return (
    <div className="my-submissions-page">
      <div className="my-submissions-page__header">
        <div className="my-submissions-page__title-group">
          <div className="my-submissions-page__title-row">
            <h2 className="my-submissions-page__heading">My Submissions</h2>
            <span className="my-submissions-page__count mono">{total} total</span>
          </div>
          <p className="my-submissions-page__subtext">
            Track the live status of active EMR concerns you have submitted. Resolved concerns move
            automatically to Archived Issues.
          </p>
        </div>

        <div className="my-submissions-page__actions">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fetchMyIssues()}
            disabled={loading}
            aria-label="Refresh my submissions"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
          <Link to="/submit" style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="sm">
              <FilePlus2 size={15} aria-hidden="true" />
              <span>Submit New Issue</span>
            </Button>
          </Link>
        </div>
      </div>

      {loadError && (
        <Alert variant="error" title="Could not load submissions">
          <div className="my-submissions-error-row">
            <span>{loadError}</span>
            <Button variant="secondary" size="sm" onClick={() => fetchMyIssues()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      <div className="my-submissions-toolbar">
        <div className="my-submissions-search">
          <Search size={15} className="my-submissions-search__icon" aria-hidden="true" />
          <input
            type="search"
            className="form-input my-submissions-search__input"
            placeholder="Search by ISS-0001, title, facility..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search my submissions"
          />
        </div>

        <select
          className="form-select my-submissions-status-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="all">All Active Statuses</option>
          <option value="pending">Pending</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="currently_working">Currently Working</option>
          <option value="forwarded_to_programmers">Forwarded to Programmers</option>
        </select>
      </div>

      {loading ? (
        <div className="my-submissions-loading">
          <LoadingSkeleton rows={5} height={52} />
        </div>
      ) : issues.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No matching submissions' : 'No concerns submitted yet'}
          description={
            hasFilters
              ? 'Try adjusting your search query or status filter.'
              : 'Concerns you report will appear here with real-time status updates from QMeR support.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : (
              <Link to="/submit" style={{ textDecoration: 'none' }}>
                <Button variant="primary">Submit Your First Issue</Button>
              </Link>
            )
          }
        />
      ) : (
        <>
          <section className="my-submissions-feed" aria-label="Submitted concerns list">
            {issues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                canOperate={false}
                defaultRepliesOpen={targetIssueId === issue.id && openRepliesFlag}
                autoFocusCard={targetIssueId === issue.id}
              />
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
