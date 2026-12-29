import './AuthLayout.css';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  layout = 'single',
  size = 'md',
}) {
  if (layout === 'crest') {
    return (
      <div className="auth-layout auth-layout--crest">
        <div className={`auth-crest-card auth-crest-card--${size}`}>
          <div className="auth-crest-card__emblem-wrap">
            <img
              src="/qmer-system-support-logo.png"
              alt="Province of Leyte — QMeR System Support"
              className="auth-crest-card__logo"
            />
          </div>

          <div className="auth-card__body auth-crest-card__body">
            <div className="auth-crest-card__heading">
              <span className="auth-crest-card__brand-tag">QMeR · System Support</span>
              <h1 className="auth-card__title">{title}</h1>
              {subtitle && <p className="auth-card__subtitle">{subtitle}</p>}
            </div>

            {children}
          </div>

          {footer && <footer className="auth-card__footer">{footer}</footer>}
        </div>
      </div>
    );
  }

  if (layout === 'split') {
    return (
      <div className="auth-layout">
        <div className="auth-split-card">
          <aside className="auth-split-card__brand" aria-label="QMeR branding">
            <div className="auth-split-card__brand-center">
              <img
                src="/qmer-system-support-logo.png"
                alt="Province of Leyte — QMeR System Support"
                className="auth-split-card__logo"
              />
              <div className="auth-split-card__titles">
                <span className="auth-split-card__name">QMeR</span>
                <span className="auth-split-card__sub">System Support</span>
              </div>
            </div>
          </aside>

          <section className="auth-split-card__panel">
            <div className="auth-card__body">
              <div className="auth-card__heading">
                <h1 className="auth-card__title">{title}</h1>
                {subtitle && <p className="auth-card__subtitle">{subtitle}</p>}
              </div>

              {children}
            </div>

            {footer && <footer className="auth-card__footer">{footer}</footer>}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-layout">
      <div className="auth-card">
        <header className="auth-card__brand">
          <img
            src="/qmer-system-support-logo.png"
            alt="QMeR System Support logo"
            className="auth-card__brand-logo"
          />
          <div>
            <div className="auth-card__brand-title">QMeR EMR</div>
            <div className="auth-card__brand-sub">Quick Medical Record Issue Tracker</div>
          </div>
        </header>

        <div className="auth-card__body">
          <div className="auth-card__heading">
            <h1 className="auth-card__title">{title}</h1>
            {subtitle && <p className="auth-card__subtitle">{subtitle}</p>}
          </div>

          {children}
        </div>

        {footer && <footer className="auth-card__footer">{footer}</footer>}
      </div>
    </div>
  );
}
