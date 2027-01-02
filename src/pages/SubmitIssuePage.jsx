import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Check,
  ClipboardList,
  Lightbulb,
  Send,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { MediaUploader } from '../components/issues/MediaUploader.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import './SubmitIssuePage.css';

function getInitials(name, username) {
  const source = (name || username || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function SubmitIssuePage() {
  const { user } = useAuth();
  const location = useLocation();
  const { supportStaff, onlineCount } = useLiveStream();

  // Official facilities dropdown (used when non-focal staff/admin submits)
  const [facilities, setFacilities] = useState([]);
  const [facilitiesLoading, setFacilitiesLoading] = useState(true);
  const [facilitiesError, setFacilitiesError] = useState('');

  // Form state
  const [senderName, setSenderName] = useState(() =>
    (user?.full_name || user?.username || '').toUpperCase()
  );
  const [facilityName, setFacilityName] = useState(() =>
    (user?.facility_name || '').toUpperCase()
  );
  const [assignedToId, setAssignedToId] = useState('');
  const [title, setTitle] = useState(() =>
    (location.state?.prefillTitle || '').toUpperCase()
  );
  const [description, setDescription] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [attachments, setAttachments] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatusText, setSubmitStatusText] = useState('');
  const [feedback, setFeedback] = useState(null); // { variant, title, message }

  useEffect(() => {
    if (user?.full_name && !senderName) {
      setSenderName(user.full_name.toUpperCase());
    }
    if (user?.facility_name && !facilityName) {
      setFacilityName(user.facility_name.toUpperCase());
    }
  }, [user, senderName, facilityName]);

  const loadFacilities = useCallback((signal) => {
    setFacilitiesLoading(true);
    setFacilitiesError('');
    api
      .get('/api/v1/facilities', { auth: false, signal })
      .then((data) => {
        setFacilities(Array.isArray(data) ? data : data?.items || []);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setFacilitiesError('Could not load official facilities.');
        }
      })
      .finally(() => {
        if (!signal?.aborted) setFacilitiesLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadFacilities(controller.signal);
    return () => controller.abort();
  }, [loadFacilities]);

  const sortedSupportStaff = useMemo(() => {
    return [...supportStaff].sort((a, b) => {
      if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
      const nameA = (a.full_name || a.username || '').toLowerCase();
      const nameB = (b.full_name || b.username || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [supportStaff]);

  function validateForm() {
    const errors = {};
    if (!senderName.trim()) {
      errors.senderName = 'Reporter name is required.';
    }
    if (!facilityName.trim() || facilityName.trim().length < 2) {
      errors.facilityName = 'Please select your hospital or RHU.';
    }
    if (!title.trim() || title.trim().length < 3) {
      errors.title = 'Please enter a short summary (at least 3 characters).';
    }
    if (!description.trim() || description.trim().length < 5) {
      errors.description = 'Please describe what happened (at least 5 characters).';
    }
    return errors;
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    setFeedback(null);

    const errors = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setConfirmOpen(true);
  }

  async function handleConfirmSubmit() {
    setSubmitting(true);
    setSubmitStatusText('Sending your concern...');

    try {
      const createdIssue = await api.post('/api/v1/issues', {
        sender_name: senderName.trim().toUpperCase(),
        facility_name: facilityName.trim().toUpperCase(),
        assigned_to_id: assignedToId || null,
        title: title.trim().toUpperCase(),
        description: description.trim().toUpperCase(),
        is_urgent: isUrgent,
      });

      let attachmentWarning = '';

      if (attachments.length > 0) {
        setSubmitStatusText(`Uploading ${attachments.length} attachment(s)...`);
        const formData = new FormData();
        for (const item of attachments) {
          formData.append('files', item.file);
        }

        try {
          await api.post(`/api/v1/issues/${createdIssue.id}/attachments`, formData);
        } catch (uploadErr) {
          attachmentWarning =
            uploadErr.message ||
            'Concern was sent, but one or more attachments could not be uploaded.';
        }
      }

      setTitle('');
      setDescription('');
      setAssignedToId('');
      setIsUrgent(false);
      setAttachments([]);
      setFieldErrors({});
      setConfirmOpen(false);

      if (attachmentWarning) {
        setFeedback({
          variant: 'warning',
          title: `${createdIssue.issue_code} submitted with attachment warning`,
          message: attachmentWarning,
        });
      } else {
        setFeedback({
          variant: 'success',
          title: `${createdIssue.issue_code} sent to QMeR Support`,
          message:
            'Your concern is now live with the support team. You can check updates anytime in My Submissions.',
        });
      }
    } catch (err) {
      setConfirmOpen(false);
      setFeedback({
        variant: 'error',
        title: 'Could not send concern',
        message: err.message || 'Please check your connection and try again.',
      });
    } finally {
      setSubmitting(false);
      setSubmitStatusText('');
    }
  }

  const selectedStaff = sortedSupportStaff.find(
    (member) => String(member.id) === String(assignedToId)
  );
  const isFocalWithAssignedFacility =
    user?.role === 'focal_person' && Boolean(user?.facility_name);
  const reporterInitials = getInitials(senderName, user?.username);

  return (
    <div className="submit-page">
      {feedback && (
        <Alert
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </Alert>
      )}

      {facilitiesError && !isFocalWithAssignedFacility && (
        <Alert variant="error" title="Facilities unavailable">
          <div className="submit-inline-retry">
            <span>{facilitiesError}</span>
            <Button variant="secondary" size="sm" onClick={() => loadFacilities()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      <div className="submit-desk">
        {/* LEFT COLUMN — Maximized Focused Concern Form */}
        <section className="submit-main-card" aria-label="Report an EMR concern">
          <header className="submit-main-card__header">
            <div>
              <h2 className="submit-main-card__title">Report an EMR Concern</h2>
              <p className="submit-main-card__subtitle">
                Fill out the simple steps below and our support team will assist you right away.
              </p>
            </div>
            <Link to="/my-issues" style={{ textDecoration: 'none' }}>
              <Button variant="secondary" size="sm">
                <ClipboardList size={14} aria-hidden="true" />
                <span>My Submissions</span>
              </Button>
            </Link>
          </header>

          {/* Compact Read-Only Reporter & Facility Identity Strip */}
          <div className="submit-identity-strip">
            <div className="submit-identity-strip__person">
              <span className="submit-identity-strip__avatar" aria-hidden="true">
                {reporterInitials}
              </span>
              <div className="submit-identity-strip__meta">
                <span className="submit-identity-strip__label">Reporting as</span>
                <strong className="submit-identity-strip__name">{senderName || 'USER'}</strong>
              </div>
            </div>

            {isFocalWithAssignedFacility ? (
              <div className="submit-identity-strip__facility-pill">
                <Building2 size={14} aria-hidden="true" />
                <span>{facilityName}</span>
              </div>
            ) : (
              <div className="submit-identity-strip__facility-picker">
                <label htmlFor="issue-facility" className="submit-identity-strip__picker-label">
                  Hospital / RHU <span className="form-label__required">*</span>
                </label>
                <select
                  id="issue-facility"
                  className={`form-select submit-identity-strip__select ${
                    fieldErrors.facilityName ? 'form-select--error' : ''
                  }`}
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  disabled={submitting || facilitiesLoading}
                >
                  <option value="">
                    {facilitiesLoading ? 'Loading facilities...' : 'Select hospital or RHU'}
                  </option>
                  {facilities.map((facility) => (
                    <option key={facility.id} value={facility.facility_name}>
                      {facility.facility_name}
                    </option>
                  ))}
                </select>
                {fieldErrors.facilityName && (
                  <span className="form-error">{fieldErrors.facilityName}</span>
                )}
              </div>
            )}
          </div>

          <form
            id="submit-concern-form"
            className="submit-steps-form"
            onSubmit={handleFormSubmit}
            noValidate
          >
            {/* Step 1: Problem Summary */}
            <div className="submit-step">
              <div className="submit-step__heading">
                <span className="submit-step__num" aria-hidden="true">
                  1
                </span>
                <label htmlFor="issue-title" className="submit-step__label">
                  What is the problem? <span className="form-label__required">*</span>
                </label>
              </div>
              <input
                id="issue-title"
                type="text"
                maxLength={255}
                className={`form-input submit-step__input ${
                  fieldErrors.title ? 'form-input--error' : ''
                }`}
                placeholder="e.g., CANNOT SAVE PATIENT RECORD OR PHILHEALTH ERROR"
                value={title}
                onChange={(e) => setTitle(e.target.value.toUpperCase())}
                disabled={submitting}
              />
              {fieldErrors.title && <span className="form-error">{fieldErrors.title}</span>}
            </div>

            {/* Step 2: Detailed Description */}
            <div className="submit-step">
              <div className="submit-step__heading">
                <span className="submit-step__num" aria-hidden="true">
                  2
                </span>
                <label htmlFor="issue-description" className="submit-step__label">
                  Describe what happened <span className="form-label__required">*</span>
                </label>
              </div>
              <textarea
                id="issue-description"
                rows={5}
                maxLength={5000}
                className={`form-input submit-textarea ${
                  fieldErrors.description ? 'form-input--error' : ''
                }`}
                placeholder="EXPLAIN IN YOUR OWN WORDS WHAT WENT WRONG AND WHICH SCREEN YOU WERE USING..."
                value={description}
                onChange={(e) => setDescription(e.target.value.toUpperCase())}
                disabled={submitting}
              />
              {fieldErrors.description && (
                <span className="form-error">{fieldErrors.description}</span>
              )}
            </div>

            {/* Step 3: Media Attachment */}
            <div className="submit-step">
              <div className="submit-step__heading">
                <span className="submit-step__num" aria-hidden="true">
                  3
                </span>
                <span className="submit-step__label">
                  Add a photo or screen video{' '}
                  <span className="submit-step__optional">(Optional)</span>
                </span>
              </div>
              <MediaUploader files={attachments} onChange={setAttachments} disabled={submitting} />
            </div>
          </form>
        </section>

        {/* RIGHT COLUMN — Step 4: Live Support Staff Picker & Helpful Tips */}
        <aside className="submit-aside" aria-label="Support staff availability and tips">
          <section className="submit-side-card">
            <div className="submit-side-card__header">
              <div className="submit-side-card__title">
                <span className="submit-step__num" aria-hidden="true">
                  4
                </span>
                <span>
                  Choose Support Staff <span className="submit-step__optional">(Optional)</span>
                </span>
              </div>
              <span
                className={`submit-online-pill mono ${
                  onlineCount > 0 ? 'submit-online-pill--active' : ''
                }`}
              >
                <span className="submit-online-pill__dot" aria-hidden="true" />
                {onlineCount} Online
              </span>
            </div>

            <div className="submit-staff-picker" role="radiogroup" aria-label="Assign support staff">
              <button
                type="button"
                role="radio"
                aria-checked={assignedToId === ''}
                className={`submit-staff-option submit-staff-option--any ${
                  assignedToId === '' ? 'submit-staff-option--selected' : ''
                }`}
                onClick={() => setAssignedToId('')}
                disabled={submitting}
              >
                <span className="submit-staff-option__avatar submit-staff-option__avatar--any">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <circle cx="5.5" cy="9.5" r="2.3" opacity="0.82" />
                    <path
                      d="M2 18.5c0-2.1 1.6-3.6 3.7-3.6.7 0 1.4.2 1.9.5-.8 1-1.3 2.2-1.3 3.6H2v-.5z"
                      opacity="0.82"
                    />
                    <circle cx="18.5" cy="9.5" r="2.3" opacity="0.82" />
                    <path
                      d="M22 18.5c0-2.1-1.6-3.6-3.7-3.6-.7 0-1.4.2-1.9.5.8 1 1.3 2.2 1.3 3.6H22v-.5z"
                      opacity="0.82"
                    />
                    <circle cx="12" cy="7.5" r="3.2" />
                    <path d="M7.2 19c0-2.7 2.1-4.6 4.8-4.6s4.8 1.9 4.8 4.6v.5H7.2V19z" />
                  </svg>
                </span>
                <span className="submit-staff-option__body">
                  <span className="submit-staff-option__name">Any Available Support</span>
                  <span className="submit-staff-option__sub">Recommended · Fastest reply</span>
                </span>
                {assignedToId === '' && (
                  <span className="submit-staff-option__check" aria-hidden="true">
                    <Check size={14} />
                  </span>
                )}
              </button>

              {sortedSupportStaff.map((member) => {
                const isSelected = String(assignedToId) === String(member.id);
                const isOnline = Boolean(member.is_online);
                const displayName = member.full_name || member.username || 'SUPPORT STAFF';

                return (
                  <button
                    key={member.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`submit-staff-option ${
                      isOnline ? 'submit-staff-option--online' : 'submit-staff-option--offline'
                    } ${isSelected ? 'submit-staff-option--selected' : ''}`}
                    onClick={() => setAssignedToId(String(member.id))}
                    disabled={submitting}
                  >
                    <span className="submit-staff-option__avatar-wrap">
                      <span className="submit-staff-option__avatar" aria-hidden="true">
                        {getInitials(member.full_name, member.username)}
                      </span>
                      <span
                        className={`submit-staff-option__dot ${
                          isOnline
                            ? 'submit-staff-option__dot--online'
                            : 'submit-staff-option__dot--offline'
                        }`}
                        aria-hidden="true"
                      />
                    </span>

                    <span className="submit-staff-option__body">
                      <span className="submit-staff-option__name">{displayName}</span>
                      <span
                        className={`submit-staff-option__status ${
                          isOnline
                            ? 'submit-staff-option__status--online'
                            : 'submit-staff-option__status--offline'
                        }`}
                      >
                        {isOnline ? 'ONLINE NOW' : 'OFFLINE'}
                      </span>
                    </span>

                    {isSelected && (
                      <span className="submit-staff-option__check" aria-hidden="true">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="submit-form-footer">
              <label
                htmlFor="issue-urgent-toggle"
                className={`submit-urgent-card ${isUrgent ? 'submit-urgent-card--active' : ''}`}
              >
                <input
                  id="issue-urgent-toggle"
                  type="checkbox"
                  className="submit-urgent-card__checkbox"
                  checked={isUrgent}
                  onChange={(e) => setIsUrgent(e.target.checked)}
                  disabled={submitting}
                />
                <span className="submit-urgent-card__body">
                  <span className="submit-urgent-card__title">
                    <AlertTriangle
                      size={14}
                      className="submit-urgent-card__icon"
                      aria-hidden="true"
                    />
                    <span>Mark this concern as URGENT</span>
                  </span>
                  <span className="submit-urgent-card__helper">
                    Only check this if patient care, admission, pharmacy, or PhilHealth discharge is
                    completely blocked.
                  </span>
                </span>
              </label>

              <Button
                type="submit"
                form="submit-concern-form"
                variant="primary"
                size="lg"
                className="submit-form-footer__btn"
                loading={submitting}
              >
                <Send size={16} aria-hidden="true" />
                <span>{submitting && submitStatusText ? submitStatusText : 'Send Concern'}</span>
              </Button>
            </div>
          </section>

          <section className="submit-side-card submit-tips-card">
            <div className="submit-side-card__header">
              <div className="submit-side-card__title">
                <Lightbulb size={15} className="submit-tips-card__icon" aria-hidden="true" />
                <span>Helpful Tips</span>
              </div>
            </div>

            <ul className="submit-tips-list">
              <li>
                <UserCheck size={14} className="submit-tips-list__icon" aria-hidden="true" />
                <span>
                  Take a quick <strong>photo or screenshot</strong> of the error screen if possible.
                </span>
              </li>
              <li>
                <UserCheck size={14} className="submit-tips-list__icon" aria-hidden="true" />
                <span>
                  Mention which screen you were using (for example: <strong>Admission</strong>,{' '}
                  <strong>Pharmacy</strong>, or <strong>PhilHealth</strong>).
                </span>
              </li>
              <li>
                <UserCheck size={14} className="submit-tips-list__icon" aria-hidden="true" />
                <span>
                  You will receive live bell notifications as soon as support acknowledges or fixes
                  your concern.
                </span>
              </li>
            </ul>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title={isUrgent ? 'Send Urgent Concern?' : 'Send This Concern?'}
        confirmLabel={submitting && submitStatusText ? submitStatusText : 'Yes, Send Concern'}
        confirmVariant="primary"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSubmit}
      >
        {isUrgent && (
          <div className="submit-confirm-urgent-callout">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>
              Marked as <strong>URGENT</strong> — highlighted with an urgent badge for the support
              team.
            </span>
          </div>
        )}
        Send <strong>{title.trim()}</strong> for <strong>{facilityName.trim()}</strong> to{' '}
        <strong>
          {selectedStaff
            ? selectedStaff.full_name || selectedStaff.username
            : 'Any Available Support'}
        </strong>
        {attachments.length > 0
          ? ` with ${attachments.length} attachment${attachments.length > 1 ? 's' : ''}`
          : ''}
        ?
      </ConfirmDialog>
    </div>
  );
}
