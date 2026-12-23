import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Send } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { OnlineStaffBar } from '../components/live/OnlineStaffBar.jsx';
import { MediaUploader } from '../components/issues/MediaUploader.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import './SubmitIssuePage.css';

export function SubmitIssuePage() {
  const { user } = useAuth();
  const { supportStaff } = useLiveStream();

  // Official facilities dropdown
  const [facilities, setFacilities] = useState([]);
  const [facilitiesLoading, setFacilitiesLoading] = useState(true);
  const [facilitiesError, setFacilitiesError] = useState('');

  // Form state
  const [senderName, setSenderName] = useState(() => user?.full_name || user?.username || '');
  const [facilityName, setFacilityName] = useState(() => user?.facility_name || '');
  const [assignedToId, setAssignedToId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatusText, setSubmitStatusText] = useState('');
  const [feedback, setFeedback] = useState(null); // { variant, title, message }

  useEffect(() => {
    if (user?.full_name && !senderName) {
      setSenderName(user.full_name);
    }
    if (user?.facility_name && !facilityName) {
      setFacilityName(user.facility_name);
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
      errors.description = 'Please describe the concern in detail (at least 5 characters).';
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
    setSubmitStatusText('Submitting concern...');

    try {
      const createdIssue = await api.post('/api/v1/issues', {
        sender_name: senderName.trim().toUpperCase(),
        facility_name: facilityName.trim().toUpperCase(),
        assigned_to_id: assignedToId || null,
        title: title.trim().toUpperCase(),
        description: description.trim().toUpperCase(),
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
            'Issue was submitted, but one or more attachments failed to upload.';
        }
      }

      setTitle('');
      setDescription('');
      setAssignedToId('');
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
          title: `${createdIssue.issue_code} submitted`,
          message:
            'Your concern has been broadcast live to QMeR support. You can track it in My Submissions.',
        });
      }
    } catch (err) {
      setConfirmOpen(false);
      setFeedback({
        variant: 'error',
        title: 'Submission failed',
        message: err.message || 'Could not submit your concern. Please try again.',
      });
    } finally {
      setSubmitting(false);
      setSubmitStatusText('');
    }
  }

  const selectedStaff = supportStaff.find((member) => String(member.id) === String(assignedToId));
  const isFocalWithAssignedFacility =
    user?.role === 'focal_person' && Boolean(user?.facility_name);

  return (
    <div className="submit-page">
      <OnlineStaffBar />

      {feedback && (
        <Alert
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </Alert>
      )}

      <section className="submit-card submit-card--centered" aria-label="Submit EMR concern">
        <header className="submit-card__header submit-card__header--row">
          <div>
            <h2 className="submit-card__title">Report EMR Issue / Concern</h2>
            <p className="submit-card__subtitle">
              Submitted concerns appear immediately on the live QMeR Support Dashboard.
            </p>
          </div>
          <Link to="/my-issues" style={{ textDecoration: 'none' }}>
            <Button variant="secondary" size="sm">
              <ClipboardList size={14} aria-hidden="true" />
              <span>My Submissions</span>
            </Button>
          </Link>
        </header>

        {facilitiesError && (
          <Alert variant="error" title="Facilities unavailable">
            <div className="submit-inline-retry">
              <span>{facilitiesError}</span>
              <Button variant="secondary" size="sm" onClick={() => loadFacilities()}>
                Retry
              </Button>
            </div>
          </Alert>
        )}

        <form className="form-stack" onSubmit={handleFormSubmit} noValidate>
          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="issue-sender" className="form-label">
                Reporter Name <span className="form-label__required">*</span>
              </label>
              <input
                id="issue-sender"
                type="text"
                maxLength={150}
                className={`form-input ${fieldErrors.senderName ? 'form-input--error' : ''}`}
                placeholder="Your full name"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                disabled
              />
              {fieldErrors.senderName && (
                <span className="form-error">{fieldErrors.senderName}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="issue-facility" className="form-label">
                Hospital / RHU <span className="form-label__required">*</span>
              </label>
              <select
                id="issue-facility"
                className={`form-select ${fieldErrors.facilityName ? 'form-select--error' : ''}`}
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
                disabled={submitting || facilitiesLoading || isFocalWithAssignedFacility}
              >
                <option value="">
                  {facilitiesLoading ? 'Loading facilities...' : 'Select hospital or RHU'}
                </option>
                {isFocalWithAssignedFacility &&
                  !facilities.some((f) => f.facility_name === user.facility_name) && (
                    <option value={user.facility_name}>{user.facility_name}</option>
                  )}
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
          </div>

          <div className="form-field">
            <label htmlFor="issue-assignee" className="form-label">
              Assign Support Staff <span className="form-hint">(Optional)</span>
            </label>
            <select
              id="issue-assignee"
              className="form-select"
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
              disabled={submitting}
            >
              <option value="">Any Available (Unassigned)</option>
              {supportStaff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.is_online ? '● Online — ' : '○ Offline — '}
                  {member.full_name || member.username}
                </option>
              ))}
            </select>
            <span className="form-hint">
              Select a specific online support staff member or leave as Any Available.
            </span>
          </div>

          <div className="form-field">
            <label htmlFor="issue-title" className="form-label">
              Issue Summary <span className="form-label__required">*</span>
            </label>
            <input
              id="issue-title"
              type="text"
              maxLength={255}
              className={`form-input ${fieldErrors.title ? 'form-input--error' : ''}`}
              placeholder="e.g., PHILHEALTH CLAIM SUBMISSION ERROR ON PATIENT DISCHARGE"
              value={title}
              onChange={(e) => setTitle(e.target.value.toUpperCase())}
              disabled={submitting}
            />
            {fieldErrors.title && <span className="form-error">{fieldErrors.title}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="issue-description" className="form-label">
              Detailed Description <span className="form-label__required">*</span>
            </label>
            <textarea
              id="issue-description"
              rows={5}
              maxLength={5000}
              className={`form-input submit-textarea ${
                fieldErrors.description ? 'form-input--error' : ''
              }`}
              placeholder="INCLUDE THE EMR MODULE, EXACT ERROR MESSAGE, AND STEPS THAT TRIGGERED THE ISSUE..."
              value={description}
              onChange={(e) => setDescription(e.target.value.toUpperCase())}
              disabled={submitting}
            />
            {fieldErrors.description && (
              <span className="form-error">{fieldErrors.description}</span>
            )}
          </div>

          <div className="form-field">
            <span className="form-label">
              Screenshots / Screen Recordings <span className="form-hint">(Optional)</span>
            </span>
            <MediaUploader files={attachments} onChange={setAttachments} disabled={submitting} />
          </div>

          <div className="submit-form-footer">
            <Button type="submit" variant="primary" loading={submitting}>
              <Send size={15} aria-hidden="true" />
              <span>{submitting && submitStatusText ? submitStatusText : 'Submit Concern'}</span>
            </Button>
          </div>
        </form>
      </section>

      <ConfirmDialog
        isOpen={confirmOpen}
        title="Confirm Concern Submission"
        confirmLabel={submitting && submitStatusText ? submitStatusText : 'Submit Concern'}
        confirmVariant="primary"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSubmit}
      >
        Submit <strong>{title.trim()}</strong> for <strong>{facilityName.trim()}</strong> assigned
        to{' '}
        <strong>
          {selectedStaff ? selectedStaff.full_name || selectedStaff.username : 'Any Available'}
        </strong>
        {attachments.length > 0
          ? ` with ${attachments.length} attachment${attachments.length > 1 ? 's' : ''}`
          : ''}
        ?
      </ConfirmDialog>
    </div>
  );
}
