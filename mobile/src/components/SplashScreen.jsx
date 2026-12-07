function SplashScreen({ progress, statusText }) {
  return (
    <div className="splash-container">
      <div className="splash-logo-wrap">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      </div>

      <h1 className="splash-title">ENUROS BROWSER</h1>
      <p className="splash-subtitle">Intelligent Web Workspace</p>

      <div className="splash-progress-wrap">
        <div className="splash-progress-track">
          <div className="splash-progress-bar" style={{ width: `${progress}%` }} />
        </div>
        <div className="splash-status">{statusText}</div>
      </div>
    </div>
  );
}

export default SplashScreen;
