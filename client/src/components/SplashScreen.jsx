import './SplashAndAuth.css';

function SplashScreen({ progress, statusText }) {
  return (
    <div className="splash-container">
      <div className="splash-loader-wrapper">
        <div className="splash-ring"></div>
        <div className="splash-ring-inner"></div>
        <div className="splash-core">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="2" y1="12" x2="22" y2="12"></line>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
          </svg>
        </div>
      </div>
      
      <h1 className="splash-title">ENUROS BROWSER</h1>
      <p className="splash-subtitle">Intelligent Web Workspace</p>
      
      <div className="splash-progress-container">
        <div className="splash-progress-track">
          <div 
            className="splash-progress-bar" 
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        <div className="splash-status-text">{statusText}</div>
      </div>
    </div>
  );
}

export default SplashScreen;
