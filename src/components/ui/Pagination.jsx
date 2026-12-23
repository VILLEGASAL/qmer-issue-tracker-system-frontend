import { ChevronLeft, ChevronRight } from 'lucide-react';
import './Pagination.css';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis-right');

  pages.push(totalPages);
  return pages;
}

export function Pagination({
  page = 1,
  pageSize = 10,
  total = 0,
  totalPages = 1,
  onPageChange,
  onPageSizeChange,
  disabled = false,
}) {
  if (total === 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  const pageNumbers = buildPageNumbers(page, safeTotalPages);

  return (
    <nav className="ui-pagination" aria-label="Pagination">
      <div className="ui-pagination__left">
        <span className="ui-pagination__summary mono">
          Showing {start}–{end} of {total}
        </span>

        {onPageSizeChange && (
          <label className="ui-pagination__size">
            <span className="ui-pagination__size-label">Per page</span>
            <select
              className="form-select ui-pagination__size-select"
              value={pageSize}
              disabled={disabled}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Items per page"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="ui-pagination__controls">
        <button
          type="button"
          className="ui-pagination__btn"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange?.(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} aria-hidden="true" />
          <span>Prev</span>
        </button>

        <div className="ui-pagination__pages">
          {pageNumbers.map((entry) =>
            typeof entry === 'string' ? (
              <span key={entry} className="ui-pagination__ellipsis" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                className={`ui-pagination__page mono ${
                  entry === page ? 'ui-pagination__page--active' : ''
                }`}
                disabled={disabled}
                aria-current={entry === page ? 'page' : undefined}
                onClick={() => onPageChange?.(entry)}
              >
                {entry}
              </button>
            )
          )}
        </div>

        <span className="ui-pagination__mobile-page mono">
          Page {page} / {safeTotalPages}
        </span>

        <button
          type="button"
          className="ui-pagination__btn"
          disabled={disabled || page >= safeTotalPages}
          onClick={() => onPageChange?.(page + 1)}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
