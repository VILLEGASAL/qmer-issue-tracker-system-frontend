import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, RefreshCw, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { IssueCard } from '../components/issues/IssueCard.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import './MySubmissionsPage.css';

export function MySubmissionsPage() {
  const { user } = useAuth();
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchMyIssues = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const data = await api.get('/api/v1/issues', { signal });
        const list = Array.isArray(data) ? data : [];
        const mine = user?.id
          ? list.filter((item) => String(item.reported_by_id) === String(user.id))
          : list;
        setIssues(mine);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Could not load your submitted concerns.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchMyIssues(controller.signal);
    return () => controller.abort();
  }, [fetchMyIssues]);

  // Live updates when support staff change status or reassign
  useEffect(() => {
    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming || String(incoming.reported_by_id) !== String(user?.id)) return;

      setIssues((prev) => {
        const exists = prev.some((item) => item.id === incoming.id);
        return exists
          ? prev.map((item) => (item.id === incoming.id ? incoming : item))
          : [incoming, ...prev];
      });
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchMyIssues();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [subscribeIssueEvents, subscribeReconnect, user?.id, fetchMyIssues]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((issue) => {
      if (statusFilter !== 'all' && issue.status !== statusFilter) return false;
      if (q) {
        const haystack = [
          issue.issue_code,
          issue.title,
          issue.description,
          issue.facility_name,
          issue.assigned_to_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [issues, searchQuery, statusFilter]);

  const doneCount = useMemo(() => issues.filter((i) => i.status === 'done').length, [issues]);
  const activeCount = issues.length - doneCount;

  function clearFilters() {
    setSearchQuery('');
    setStatusFilter('all');
  }

  return (
    <div className="my-submissions-page">
      <div className="my-submissions-page__header">
        <div className="my-submissions-page__title-group">
          <div className="my-submissions-page__title-row">
            <h2 className="my-submissions-page__heading">My Submissions</h2>
            <span className="my-submissions-page__count mono">
              {activeCount} active · {doneCount} resolved
            </span>
          </div>
          <p className="my-submissions-page__subtext">
            Track the live status of EMR concerns you have submitted.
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
            placeholder="Search by ISS-0001, title, facility, or assignee..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search my submissions"
          />
        </div>

        <select
          className="form-select my-submissions-status-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="currently_working">Currently Working</option>
          <option value="forwarded_to_programmers">Forwarded to Programmers</option>
          <option value="done">Done (Resolved)</option>
        </select>
      </div>

      {loading ? (
        <div className="my-submissions-loading">
          <LoadingSkeleton rows={5} height={52} />
        </div>
      ) : filteredIssues.length === 0 ? (
        <EmptyState
          title={issues.length === 0 ? 'No concerns submitted yet' : 'No matching submissions'}
          description={
            issues.length === 0
              ? 'Concerns you report will appear here with real-time status updates from QMeR support.'
              : 'Try adjusting your search query or status filter.'
          }
          action={
            issues.length === 0 ? (
              <Link to="/submit" style={{ textDecoration: 'none' }}>
                <Button variant="primary">Submit Your First Issue</Button>
              </Link>
            ) : (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <section className="my-submissions-feed" aria-label="Submitted concerns list">
          {filteredIssues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} canOperate={false} />
          ))}
        </section>
      )}
    </div>
  );
}
