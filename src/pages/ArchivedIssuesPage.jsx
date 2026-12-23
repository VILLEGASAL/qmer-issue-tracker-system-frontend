import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, RefreshCw, Search, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { IssueCard } from '../components/issues/IssueCard.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import './ArchivedIssuesPage.css';

function toLocalDateKey(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayDateKey() {
  return toLocalDateKey(new Date().toISOString());
}

function sortByResolvedDesc(list) {
  return [...list].sort((a, b) => {
    const tA = new Date(a.resolved_at || a.updated_at || a.created_at).getTime();
    const tB = new Date(b.resolved_at || b.updated_at || b.created_at).getTime();
    return tB - tA;
  });
}

export function ArchivedIssuesPage() {
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [archivedIssues, setArchivedIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDay, setSelectedDay] = useState(''); // 'YYYY-MM-DD' or '' for all days

  const fetchArchivedIssues = useCallback(async (signal) => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.get('/api/v1/issues?status=done', { signal });
      const list = Array.isArray(data) ? data : [];
      setArchivedIssues(sortByResolvedDesc(list));
    } catch (err) {
      if (err.name !== 'AbortError') {
        setLoadError(err.message || 'Could not load archived issues.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchArchivedIssues(controller.signal);
    return () => controller.abort();
  }, [fetchArchivedIssues]);

  // Live sync: when an issue is marked done (or reopened from done)
  useEffect(() => {
    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming) return;

      setArchivedIssues((prev) => {
        if (incoming.status === 'done') {
          const exists = prev.some((item) => item.id === incoming.id);
          const next = exists
            ? prev.map((item) => (item.id === incoming.id ? incoming : item))
            : [incoming, ...prev];
          return sortByResolvedDesc(next);
        }
        return prev.filter((item) => item.id !== incoming.id);
      });
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchArchivedIssues();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [subscribeIssueEvents, subscribeReconnect, fetchArchivedIssues]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archivedIssues.filter((issue) => {
      if (selectedDay) {
        const issueDay = toLocalDateKey(issue.resolved_at || issue.updated_at || issue.created_at);
        if (issueDay !== selectedDay) return false;
      }
      if (q) {
        const haystack = [
          issue.issue_code,
          issue.title,
          issue.description,
          issue.facility_name,
          issue.sender_name,
          issue.assigned_to_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [archivedIssues, searchQuery, selectedDay]);

  const todayKey = getTodayDateKey();

  function clearFilters() {
    setSearchQuery('');
    setSelectedDay('');
  }

  return (
    <div className="archived-page">
      <div className="archived-page__header">
        <div className="archived-page__title-group">
          <div className="archived-page__title-row">
            <h2 className="archived-page__heading">Archived Issues</h2>
            <span className="archived-page__count mono">
              {filteredIssues.length} shown / {archivedIssues.length} resolved
            </span>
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
              onChange={(e) => setSelectedDay(e.target.value)}
              aria-label="Filter archived issues by day"
            />
          </div>

          <Button
            variant={selectedDay === todayKey ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setSelectedDay(selectedDay === todayKey ? '' : todayKey)}
          >
            Today
          </Button>

          {(selectedDay || searchQuery) && (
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
      ) : filteredIssues.length === 0 ? (
        <EmptyState
          title={
            archivedIssues.length === 0
              ? 'No archived issues yet'
              : 'No archived issues match your filters'
          }
          description={
            archivedIssues.length === 0
              ? 'Issues marked as Done on the Support Dashboard are archived here automatically.'
              : selectedDay
                ? `No issues were resolved on ${selectedDay}. Try selecting another day or clearing filters.`
                : 'Try adjusting your search query.'
          }
          action={
            archivedIssues.length > 0 ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="archived-feed" aria-label="Archived issues list">
          {filteredIssues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} canOperate={false} />
          ))}
        </section>
      )}
    </div>
  );
}
