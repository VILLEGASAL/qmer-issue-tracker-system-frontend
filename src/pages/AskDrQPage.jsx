import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FilePlus2,
  RotateCcw,
  SendHorizontal,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import './AskDrQPage.css';

const QUICK_PROMPTS = [
  {
    label: 'Lab result or prescription won’t print',
    question: 'My lab result or prescription PDF is not printing. What should I check?',
  },
  {
    label: 'Cannot save a patient record',
    question: 'I cannot save a patient record during registration or admission. How do I fix it?',
  },
  {
    label: 'PhilHealth sync or discharge error',
    question: 'PhilHealth is timing out or will not let me discharge a patient. What should I do?',
  },
  {
    label: 'System is slow or shows Offline',
    question: 'QMeR is loading slowly or showing an offline screen. How can I troubleshoot it?',
  },
];

const SUBMITTER_ROLES = new Set(['focal_person', 'trainer', 'support', 'admin']);

/**
 * Safely renders simple inline markdown (**bold** and `code`) as React nodes
 * without using dangerouslySetInnerHTML (OWASP XSS protection).
 */
function renderInlineMarkdown(text) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return <strong key={idx}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code key={idx} className="drq-inline-code mono">
          {token.slice(1, -1)}
        </code>
      );
    }
    return token;
  });
}

/**
 * Safely parses simple block markdown (paragraphs, bullet lists, numbered lists)
 * into semantic React elements.
 */
function FormattedAnswer({ content }) {
  const lines = String(content || '').split(/\r?\n/);
  const blocks = [];
  let listType = null; // 'ul' | 'ol'
  let listItems = [];

  function flushList() {
    if (listItems.length > 0) {
      blocks.push({ type: listType, items: listItems });
      listType = null;
      listItems = [];
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);

    if (bulletMatch) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(orderedMatch[1]);
    } else {
      flushList();
      blocks.push({ type: 'p', text: line });
    }
  }
  flushList();

  return (
    <div className="drq-prose">
      {blocks.map((block, index) => {
        if (block.type === 'ul') {
          return (
            <ul key={index} className="drq-prose__list">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineMarkdown(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={index} className="drq-prose__list drq-prose__list--ordered">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineMarkdown(item)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={index} className="drq-prose__p">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}

export function AskDrQPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const threadEndRef = useRef(null);
  const textareaRef = useRef(null);
  const canSubmitTicket = Boolean(user && SUBMITTER_ROLES.has(user.role));

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  // Auto-resize composer textarea up to 140px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  async function sendQuestion(rawText) {
    const trimmed = rawText.trim();
    if (trimmed.length < 3 || sending) {
      if (trimmed.length > 0 && trimmed.length < 3) {
        setError('Please type at least 3 characters so Dr. Q can understand your question.');
      }
      return;
    }

    setError('');
    setInput('');
    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const historyPayload = messages.slice(-8).map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    setMessages((prev) => [...prev, userMessage]);
    setSending(true);

    try {
      const data = await api.post('/api/v1/ai/troubleshoot', {
        question: trimmed,
        history: historyPayload,
      });

      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data?.answer || 'I could not find an answer for that right now.',
        sources: Array.isArray(data?.sources) ? data.sources : [],
        suggestTicket: Boolean(data?.suggest_ticket),
        originalQuestion: trimmed,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      setError(
        err.message ||
          'Dr. Q is temporarily unavailable. Please try again or submit a support concern.'
      );
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    sendQuestion(input);
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendQuestion(input);
    }
  }

  function handleEscalateToTicket(questionText) {
    navigate('/submit', {
      state: {
        prefillTitle: (questionText || '').slice(0, 140),
      },
    });
  }

  function handleConfirmClear() {
    setMessages([]);
    setError('');
    setConfirmClearOpen(false);
    textareaRef.current?.focus();
  }

  const hasMessages = messages.length > 0;

  return (
    <div className="drq-page">
      {hasMessages && (
        <div className="drq-topbar">
          <div className="drq-topbar__identity">
            <img
              src="/qmer-mascot.png"
              alt="Dr. Q"
              className="drq-topbar__avatar"
            />
            <div className="drq-topbar__meta">
              <span className="drq-topbar__name">Dr. Q</span>
              <span className="drq-topbar__sub">QMeR Basic Troubleshooting Guide</span>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmClearOpen(true)}
            disabled={sending}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>New Chat</span>
          </Button>
        </div>
      )}

      <div className="drq-scroll" role="log" aria-live="polite" aria-label="Conversation with Dr. Q">
        <div className="drq-column">
          {!hasMessages ? (
            <section className="drq-welcome" aria-label="Welcome to Ask Dr. Q">
              <img
                src="/qmer-mascot.png"
                alt="Dr. Q — QMeR Troubleshooting Assistant"
                className="drq-welcome__mascot"
              />
              <h2 className="drq-welcome__title">How can Dr. Q help today?</h2>
              <p className="drq-welcome__subtitle">
                Ask basic troubleshooting questions about QMeR EMR — login, patient records,
                printing, PhilHealth, or connection issues.
              </p>

              <div className="drq-starters" role="list" aria-label="Common troubleshooting questions">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="drq-starter-btn"
                    onClick={() => sendQuestion(item.question)}
                    disabled={sending}
                  >
                    <span className="drq-starter-btn__text">{item.label}</span>
                    <ArrowRight size={14} className="drq-starter-btn__arrow" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <div className="drq-messages">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="drq-turn drq-turn--user">
                      <div className="drq-user-bubble">{msg.content}</div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="drq-turn drq-turn--assistant">
                    <div className="drq-assistant-avatar" aria-hidden="true">
                      <img src="/qmer-mascot.png" alt="" />
                    </div>
                    <div className="drq-assistant-body">
                      <div className="drq-assistant-name">Dr. Q</div>
                      <FormattedAnswer content={msg.content} />

                      {msg.sources?.length > 0 && (
                        <div className="drq-sources" aria-label="Reference sections">
                          {msg.sources.map((src) => (
                            <span key={src} className="drq-source-pill">
                              <BookOpen size={11} aria-hidden="true" />
                              <span>{src}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {msg.suggestTicket && canSubmitTicket && (
                        <div className="drq-escalation">
                          <span className="drq-escalation__text">
                            Need hands-on assistance from the support team?
                          </span>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleEscalateToTicket(msg.originalQuestion)}
                          >
                            <FilePlus2 size={14} aria-hidden="true" />
                            <span>Submit Concern to Support</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="drq-turn drq-turn--assistant" aria-label="Dr. Q is typing">
                  <div className="drq-assistant-avatar" aria-hidden="true">
                    <img src="/qmer-mascot.png" alt="" />
                  </div>
                  <div className="drq-assistant-body">
                    <div className="drq-assistant-name">Dr. Q</div>
                    <div className="drq-thinking">
                      <span className="drq-thinking__dot" />
                      <span className="drq-thinking__dot" />
                      <span className="drq-thinking__dot" />
                      <span className="drq-thinking__label">Checking the QMeR guide...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={threadEndRef} />
            </div>
          )}

          {error && (
            <div className="drq-error-wrap">
              <Alert variant="error" title="Could not reach Dr. Q" onDismiss={() => setError('')}>
                {error}
              </Alert>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Composer */}
      <div className="drq-composer-wrap">
        <div className="drq-column">
          <form className="drq-composer" onSubmit={handleFormSubmit} noValidate>
            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={1000}
              className="drq-composer__input"
              placeholder="Ask Dr. Q a QMeR troubleshooting question..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={sending}
              aria-label="Ask Dr. Q a question"
            />
            <button
              type="submit"
              className="drq-composer__send"
              disabled={sending || input.trim().length < 3}
              aria-label="Send message"
              title="Send (Enter)"
            >
              <SendHorizontal size={17} aria-hidden="true" />
            </button>
          </form>

          <p className="drq-privacy-note">
            <ShieldAlert size={12} aria-hidden="true" />
            <span>
              For patient privacy, do not enter patient names, PhilHealth IDs, or medical records.
            </span>
          </p>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmClearOpen}
        title="Start a New Chat?"
        confirmLabel="Clear Conversation"
        confirmVariant="primary"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={handleConfirmClear}
      >
        This will clear your current troubleshooting conversation with <strong>Dr. Q</strong>.
      </ConfirmDialog>
    </div>
  );
}
