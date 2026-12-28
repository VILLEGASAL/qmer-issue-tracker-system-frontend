import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import './StaffSearchSelect.css';

const ROLE_TAGS = {
  support: 'SUPPORT',
  trainer: 'TRAINER',
  admin: 'ADMIN',
};

export function StaffSearchSelect({
  id,
  value = '',
  staff = [],
  emptyLabel = 'Any Available',
  ariaLabel = 'Re-assign staff',
  onChange,
  disabled = false,
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuPos, setMenuPos] = useState(null);

  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedMember = useMemo(
    () => staff.find((member) => String(member.id) === String(value)) || null,
    [staff, value]
  );

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...staff].sort((a, b) => {
      if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
      return (a.full_name || a.username || '').localeCompare(b.full_name || b.username || '');
    });
    if (!q) return sorted;
    return sorted.filter((member) => {
      const name = (member.full_name || '').toLowerCase();
      const uname = (member.username || '').toLowerCase();
      const role = (member.role || '').toLowerCase();
      return name.includes(q) || uname.includes(q) || role.includes(q);
    });
  }, [staff, query]);

  // Compute portal position relative to trigger button (auto-flip upward near bottom)
  useEffect(() => {
    if (!open || !triggerRef.current) return undefined;

    function updatePosition() {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const menuWidth = Math.max(rect.width, 250);
      const estimatedHeight = 270;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

      let left = rect.left;
      if (left + menuWidth > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - menuWidth - 12);
      }

      setMenuPos({
        left,
        width: menuWidth,
        top: openUpward ? undefined : rect.bottom + 4,
        bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      });
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  // Focus search input when opened
  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
    setQuery('');
    return undefined;
  }, [open]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return undefined;

    function handleMouseDown(event) {
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function handleSelect(nextValue) {
    setOpen(false);
    if (String(nextValue || '') !== String(value || '')) {
      onChange?.(nextValue || null);
    }
  }

  return (
    <div className={`staff-search-select ${compact ? 'staff-search-select--compact' : ''}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`staff-search-select__trigger ${
          open ? 'staff-search-select__trigger--open' : ''
        }`}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="staff-search-select__value">
          {selectedMember ? (
            <>
              <span
                className={`staff-search-select__dot ${
                  selectedMember.is_online
                    ? 'staff-search-select__dot--online'
                    : 'staff-search-select__dot--offline'
                }`}
                aria-hidden="true"
              />
              <span className="staff-search-select__label">
                {selectedMember.full_name || selectedMember.username}
              </span>
            </>
          ) : (
            <span className="staff-search-select__label staff-search-select__label--empty">
              {emptyLabel}
            </span>
          )}
        </span>
        <ChevronDown size={14} className="staff-search-select__chevron" aria-hidden="true" />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            className="staff-search-menu"
            role="listbox"
            aria-label={ariaLabel}
            style={{
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
              bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
            }}
          >
            <div className="staff-search-menu__search">
              <Search size={13} className="staff-search-menu__search-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                className="staff-search-menu__input"
                placeholder="Search staff name..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search staff"
              />
              {query && (
                <button
                  type="button"
                  className="staff-search-menu__clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="staff-search-menu__list">
              {!query.trim() && (
                <button
                  type="button"
                  role="option"
                  aria-selected={!value}
                  className={`staff-search-menu__option ${
                    !value ? 'staff-search-menu__option--selected' : ''
                  }`}
                  onClick={() => handleSelect('')}
                >
                  <span className="staff-search-menu__option-main">
                    <span className="staff-search-menu__name">{emptyLabel}</span>
                  </span>
                  {!value && <Check size={14} className="staff-search-menu__check" />}
                </button>
              )}

              {filteredStaff.length === 0 ? (
                <div className="staff-search-menu__empty">No matching staff found.</div>
              ) : (
                filteredStaff.map((member) => {
                  const isSelected = String(member.id) === String(value);
                  const roleTag = ROLE_TAGS[member.role];
                  return (
                    <button
                      key={member.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`staff-search-menu__option ${
                        isSelected ? 'staff-search-menu__option--selected' : ''
                      }`}
                      onClick={() => handleSelect(member.id)}
                    >
                      <span className="staff-search-menu__option-main">
                        <span
                          className={`staff-search-select__dot ${
                            member.is_online
                              ? 'staff-search-select__dot--online'
                              : 'staff-search-select__dot--offline'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="staff-search-menu__name">
                          {member.full_name || member.username}
                        </span>
                        {roleTag && (
                          <span
                            className={`staff-search-menu__role staff-search-menu__role--${member.role}`}
                          >
                            {roleTag}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check size={14} className="staff-search-menu__check" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
