import React from 'react';

/**
 * ToolIcon — Real, authentic brand SVG icons for connected tools and integrations.
 */
export function ToolIcon({ name, id, logo, size = 20, className = '' }) {
  const [imgError, setImgError] = React.useState(false);
  const key = (id || name || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');

  if (logo && !imgError) {
    return (
      <img
        src={logo}
        alt={name || id || 'tool'}
        width={size}
        height={size}
        className={`tool-icon-img ${className}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          objectFit: 'contain',
          borderRadius: '4px',
          display: 'inline-block',
          verticalAlign: 'middle',
          flexShrink: 0
        }}
        onError={() => setImgError(true)}
      />
    );
  }

  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    className: `tool-icon ${className}`,
    style: { display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }
  };

  switch (key) {
    // ── Media & Content ──
    case 'youtube':
      return (
        <svg {...props}>
          <path fill="#FF0000" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"/>
          <polygon fill="#FFFFFF" points="9.545 15.568 15.818 12 9.545 8.432"/>
        </svg>
      );

    case 'spotify':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#1DB954"/>
          <path fill="#000" d="M16.5 15.3c-.2.3-.6.4-.9.2-2.5-1.5-5.6-1.9-9.3-1-.4.1-.7-.1-.8-.5-.1-.4.1-.7.5-.8 4.1-1 7.6-.5 10.3 1.1.4.3.4.7.2 1zm1.2-2.7c-.3.4-.8.5-1.2.3-2.9-1.8-7.3-2.3-10.7-1.3-.5.1-1-.1-1.1-.6-.1-.5.1-1 .6-1.1 4-1.2 8.9-.6 12.2 1.4.4.3.5.8.2 1.3zm.1-2.9c-3.5-2.1-9.2-2.3-12.5-1.3-.6.2-1.2-.1-1.4-.7-.2-.6.1-1.2.7-1.4 3.9-1.2 10.2-.9 14.2 1.5.5.3.7 1 .4 1.5-.3.6-1 .7-1.4.4z"/>
        </svg>
      );

    case 'reddit':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#FF4500"/>
          <path fill="#FFF" d="M19 12.5a1.5 1.5 0 0 0-2.5-1.1 7.2 7.2 0 0 0-4.1-1.2l.9-4.1 2.9.6a1.2 1.2 0 1 0 1.2-1.2 1.2 1.2 0 0 0-1.1.7l-3.3-.7a.3.3 0 0 0-.4.2l-1 4.7a7.2 7.2 0 0 0-4.1 1.2 1.5 1.5 0 1 0-1.6 2.5 3.3 3.3 0 0 0 0 .9c0 2.5 2.9 4.5 6.5 4.5s6.5-2 6.5-4.5c0-.3 0-.6-.1-.9a1.5 1.5 0 0 0-.9-.9zm-9.5.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5 3.2c-.8.8-2.2.8-2.5.8s-1.7 0-2.5-.8a.3.3 0 0 1 .4-.4c.6.6 1.7.6 2.1.6.4 0 1.5 0 2.1-.6a.3.3 0 0 1 .4.4zm-.5-2.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/>
        </svg>
      );

    case 'hackernews':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="3" fill="#FF6600"/>
          <path fill="#FFF" d="M7 6h2l3 6 3-6h2l-4.2 8.1V18h-2v-3.9z"/>
        </svg>
      );

    case 'wikipedia':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#202124"/>
          <path fill="#FFF" d="M12 4.5c-4.1 0-7.5 3.4-7.5 7.5s3.4 7.5 7.5 7.5 7.5-3.4 7.5-7.5-3.4-7.5-7.5-7.5zm3.8 11.2l-.9-2.8h-1.6l-.9 2.8H11l1.8-5.7h1.4l1.8 5.7h-1.2zm-4.7 0l-.9-2.8H8.6l-.9 2.8H6.5l1.8-5.7h1.4l1.8 5.7h-1.4z"/>
        </svg>
      );

    case 'medium':
      return (
        <svg {...props}>
          <ellipse cx="6.5" cy="12" rx="4.5" ry="6" fill="#FFF"/>
          <ellipse cx="14.5" cy="12" rx="2.5" ry="5.8" fill="#FFF"/>
          <ellipse cx="19.5" cy="12" rx="1.2" ry="5.5" fill="#FFF"/>
        </svg>
      );

    case 'weather':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="4" fill="#FDB813"/>
          <path fill="none" stroke="#FDB813" strokeWidth="2" strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/>
        </svg>
      );

    // ── Google & Productivity ──
    case 'gmail':
      return (
        <svg {...props}>
          <path fill="#4285F4" d="M22 6.5V18a2 2 0 0 1-2 2h-3V11.5L12 15.25 7 11.5V20H4a2 2 0 0 1-2-2V6.5l10 7.5L22 6.5z"/>
          <path fill="#34A853" d="M2 18V6.5l3.5 2.625V20H4a2 2 0 0 1-2-2z"/>
          <path fill="#EA4335" d="M20 4H4a2 2 0 0 0-1.6.8L12 11.8l9.6-7A2 2 0 0 0 20 4z"/>
          <path fill="#FBBC05" d="M22 6.5V18a2 2 0 0 1-2 2h-1.5V9.125L22 6.5z"/>
        </svg>
      );

    case 'googlecalendar':
    case 'calendar':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#4285F4"/>
          <path fill="#FFF" d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14v11z"/>
          <rect x="7" y="11" width="3" height="3" fill="#4285F4" rx="0.5"/>
          <rect x="11" y="11" width="3" height="3" fill="#4285F4" rx="0.5"/>
          <rect x="15" y="11" width="3" height="3" fill="#4285F4" rx="0.5"/>
          <rect x="7" y="15" width="3" height="3" fill="#4285F4" rx="0.5"/>
          <rect x="11" y="15" width="3" height="3" fill="#4285F4" rx="0.5"/>
          <rect x="15" y="15" width="3" height="3" fill="#EA4335" rx="0.5"/>
        </svg>
      );

    case 'googlesheets':
    case 'sheets':
      return (
        <svg {...props}>
          <path fill="#0F9D58" d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/>
          <path fill="#FFF" d="M6 7h12v10H6z"/>
          <path fill="#0F9D58" d="M7 8h4v3H7zm5 0h5v3h-5zm-5 4h4v3H7zm5 0h5v3h-5z"/>
        </svg>
      );

    case 'googledocs':
    case 'docs':
      return (
        <svg {...props}>
          <path fill="#4285F4" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/>
          <path fill="#A1C2FA" d="M14 2v6h6L14 2z"/>
          <path fill="#FFF" d="M8 12h8v1.5H8zm0 3h8v1.5H8zm0 3h5v1.5H8z"/>
        </svg>
      );

    case 'googledrive':
    case 'drive':
      return (
        <svg {...props} viewBox="0 0 87.3 78">
          <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/>
          <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44c-.8 1.4-1.2 2.95-1.2 4.5h27.5z" fill="#00ac47"/>
          <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335"/>
          <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/>
          <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/>
          <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/>
        </svg>
      );

    case 'notion':
      return (
        <svg {...props}>
          <path fill="#FFFFFF" d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.98-.7-2.054-.607L3.013 2.387c-.466.046-.56.28-.373.466zm.793 3.359v13.67c0 .793.373 1.073 1.213 1.026l14.288-.84c.84-.047.933-.513.933-1.12V6.68c0-.606-.233-.886-.793-.84l-14.848.886c-.56.047-.793.327-.793.84zm13.355.84c.093.42 0 .84-.42.887l-.747.14v10.124c-.466.28-.98.42-1.446.42-.7 0-.933-.233-1.493-.933l-5.46-8.586v8.492l1.633.373c.047.42-.326.84-.746.84h-4.2c-.093-.42 0-.84.42-.887l.98-.233V9.293l-1.4-.14c-.093-.42.187-.84.607-.84h4.433l5.6 8.727V9.06l-1.353-.187c-.093-.42.233-.84.653-.84z"/>
        </svg>
      );

    case 'airtable':
      return (
        <svg {...props}>
          <path fill="#FCB400" d="M11.5 3.5l-8 4v8l8-4z"/>
          <path fill="#18BFFF" d="M12.5 3.5l8 4v8l-8-4z"/>
          <path fill="#F82B60" d="M12 12.5l-8 4 8 4 8-4z"/>
        </svg>
      );

    case 'coda':
      return (
        <svg {...props}>
          <path fill="#ED553B" d="M12 3a9 9 0 0 0-9 9 9 9 0 0 0 9 9h9V3h-9zm5 14H12a5 5 0 0 1-5-5 5 5 0 0 1 5-5h5v10z"/>
        </svg>
      );

    case 'dropbox':
      return (
        <svg {...props}>
          <path fill="#0061FF" d="M6 3.5L1 7.2l5 3.8 5-3.8zM18 3.5l-5 3.7 5 3.8 5-3.8zM1 14.8l5 3.8 5-3.8-5-3.7zM18 11.1l-5 3.7 5 3.8 5-3.8zM6 19.8l6 4.2 6-4.2-6-3.8z"/>
        </svg>
      );

    case 'onedrive':
      return (
        <svg {...props}>
          <path fill="#0078D4" d="M19.5 11.5a5.5 5.5 0 0 0-10.4-1.8A4.5 4.5 0 0 0 4.5 14c0 2.5 2 4.5 4.5 4.5h10.5c2.2 0 4-1.8 4-4 0-1.8-1.2-3.3-2.9-3.8"/>
          <path fill="#1490DF" d="M14 8a5 5 0 0 0-9.2 2A4 4 0 0 0 2 13.5C2 15.4 3.6 17 5.5 17h8a4.5 4.5 0 0 0 4.5-4.5c0-2.3-1.8-4.2-4-4.5"/>
        </svg>
      );

    case 'outlook':
      return (
        <svg {...props}>
          <rect width="18" height="15" x="3" y="4.5" rx="2" fill="#0078D4"/>
          <path fill="#FFF" d="M3 6.5l9 6 9-6"/>
        </svg>
      );

    case 'onenote':
      return (
        <svg {...props}>
          <rect width="18" height="18" x="3" y="3" rx="3" fill="#7719AA"/>
          <path fill="#FFF" d="M8 7h2.2l3.6 6.8V7H16v10h-2.2l-3.6-6.8V17H8z"/>
        </svg>
      );

    case 'evernote':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#00A82D"/>
          <path fill="#FFF" d="M16 6c-2 0-3.5 1.5-3.5 3.5V11h-2a2 2 0 0 0-2 2v4h4v-3h2c2 0 3.5-1.5 3.5-3.5V6h-2z"/>
        </svg>
      );

    // ── Developer & Engineering ──
    case 'github':
      return (
        <svg {...props} fill="currentColor">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
        </svg>
      );

    case 'gitlab':
      return (
        <svg {...props}>
          <path fill="#E24329" d="m12 21.05 4.1-12.63H7.9z"/>
          <path fill="#FC6D26" d="M12 21.05 7.9 8.42H1.66z"/>
          <path fill="#FCA326" d="M1.66 8.42.34 12.48a.78.78 0 0 0 .28.87l11.38 7.7z"/>
          <path fill="#E24329" d="M1.66 8.42h6.24L5.3 2.22a.41.41 0 0 0-.78 0z"/>
          <path fill="#FC6D26" d="m12 21.05 4.1-12.63h6.24z"/>
          <path fill="#FCA326" d="m22.34 8.42 1.32 4.06a.78.78 0 0 1-.28.87l-11.38 7.7z"/>
          <path fill="#E24329" d="M22.34 8.42h-6.24l2.6-6.2a.41.41 0 0 1 .78 0z"/>
        </svg>
      );

    case 'linear':
      return (
        <svg {...props}>
          <path fill="#5E6AD2" d="M3.24 3.24a1.5 1.5 0 0 1 2.12 0l15.4 15.4a1.5 1.5 0 0 1-2.12 2.12L3.24 5.36a1.5 1.5 0 0 1 0-2.12zm1.06 6.36 9.54 9.54a1.5 1.5 0 0 1-2.12 2.12L2.18 11.72a1.5 1.5 0 0 1 2.12-2.12zM12.24 2.18l9.54 9.54a1.5 1.5 0 0 1-2.12 2.12L10.12 4.3a1.5 1.5 0 0 1 2.12-2.12z"/>
        </svg>
      );

    case 'jira':
      return (
        <svg {...props}>
          <path fill="#0052CC" d="M11.53 2c0 5.26 4.27 9.53 9.53 9.53V2h-9.53zm-5.76 5.76c0 5.26 4.27 9.53 9.53 9.53V7.76H5.77zM0 13.53C0 18.79 4.27 23.06 9.53 23.06V13.53H0z"/>
        </svg>
      );

    case 'bitbucket':
      return (
        <svg {...props}>
          <path fill="#0052CC" d="M2.5 3.5h19l-2.6 15.2a2 2 0 0 1-2 1.7H7.1a2 2 0 0 1-2-1.7L2.5 3.5zm9.5 12a1 1 0 0 0 1-1V9a1 1 0 0 0-2 0v5.5a1 1 0 0 0 1 1z"/>
        </svg>
      );

    case 'sentry':
      return (
        <svg {...props}>
          <path fill="#362D59" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 14.5h-2v-2h2zm0-4h-2V7h2z"/>
          <circle cx="12" cy="12" r="8" fill="none" stroke="#FF2929" strokeWidth="2.5" strokeDasharray="16 4"/>
        </svg>
      );

    case 'vercel':
      return (
        <svg {...props}>
          <polygon fill="#FFFFFF" points="12 3 22 21 2 21"/>
        </svg>
      );

    case 'supabase':
      return (
        <svg {...props}>
          <path fill="#3ECF8E" d="M13.2 2.5a1.2 1.2 0 0 0-2.1.8v8.2H3.5a1.2 1.2 0 0 0-.9 2l9.3 9a1.2 1.2 0 0 0 2.1-.8v-8.2h7.6a1.2 1.2 0 0 0 .9-2l-9.3-9z"/>
        </svg>
      );

    case 'postman':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#FF6C37"/>
          <path fill="#FFF" d="M12 5.5l5 8-5-2-5 2 5-8zm0 7.5v4.5"/>
        </svg>
      );

    case 'datadog':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#632CA6"/>
          <path fill="#FFF" d="M8 8a3 3 0 0 1 6 0v2h1a2 2 0 0 1 2 2v4h-2v-3h-6v3H7v-4a2 2 0 0 1 2-2h1V8h-2z"/>
        </svg>
      );

    // ── Communication & Collaboration ──
    case 'slack':
      return (
        <svg {...props}>
          <path fill="#E01E5A" d="M5.04 14.5a2.04 2.04 0 1 1-2.04-2.04h2.04zm1.02 0a2.04 2.04 0 0 1 4.08 0v5.1a2.04 2.04 0 0 1-4.08 0z"/>
          <path fill="#36C5F0" d="M9.5 5.04a2.04 2.04 0 1 1-2.04-2.04v2.04zm0 1.02a2.04 2.04 0 0 1 0 4.08H4.4a2.04 2.04 0 0 1 0-4.08z"/>
          <path fill="#2EB67D" d="M18.96 9.5a2.04 2.04 0 1 1 2.04 2.04h-2.04zm-1.02 0a2.04 2.04 0 0 1-4.08 0V4.4a2.04 2.04 0 0 1 4.08 0z"/>
          <path fill="#ECB22E" d="M14.5 18.96a2.04 2.04 0 1 1 2.04 2.04v-2.04zm0-1.02a2.04 2.04 0 0 1 0-4.08h5.1a2.04 2.04 0 0 1 0 4.08z"/>
        </svg>
      );

    case 'discord':
      return (
        <svg {...props}>
          <path fill="#5865F2" d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
        </svg>
      );

    case 'twitter':
    case 'x':
      return (
        <svg {...props} fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
      );

    case 'telegram':
      return (
        <svg {...props}>
          <path fill="#229ED9" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/>
        </svg>
      );

    case 'whatsapp':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#25D366"/>
          <path fill="#FFF" d="M16.5 14.5c-.3.8-1.5 1.5-2.1 1.5-.5 0-1.2-.2-2.5-.7-1.7-.7-2.9-2.4-3-2.5-.1-.1-.8-1.1-.8-2.1 0-1 .5-1.5.7-1.7.2-.2.4-.3.6-.3h.5c.2 0 .4 0 .5.3.2.5.7 1.7.7 1.8 0 .1.1.2 0 .3-.1.2-.2.3-.3.4l-.3.3c-.1.1-.2.2-.1.4.2.4.6 1.1 1.2 1.6.7.6 1.4.8 1.6.9.2.1.3 0 .4-.1l.5-.6c.1-.2.3-.2.5-.1l1.5.7c.3.1.5.2.5.4 0 .2 0 .5-.3.8z"/>
        </svg>
      );

    case 'linkedin':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#0A66C2"/>
          <path fill="#FFF" d="M6.5 9h2.5v8H6.5zM7.7 5.5A1.5 1.5 0 1 0 7.7 8.5 1.5 1.5 0 0 0 7.7 5.5zM11.5 9H14v1.1h.1c.4-.7 1.3-1.3 2.5-1.3 2.6 0 3.1 1.7 3.1 4V17h-2.5v-3.7c0-.9 0-2-1.3-2s-1.4 1-1.4 2V17h-2.5z"/>
        </svg>
      );

    case 'zoom':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#2D8CFF"/>
          <rect width="8" height="6" x="6" y="9" rx="1.5" fill="#FFF"/>
          <polygon points="14.5 10.5 18 8.5 18 15.5 14.5 13.5" fill="#FFF"/>
        </svg>
      );

    case 'microsoftteams':
    case 'msteams':
    case 'teams':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#6264A7"/>
          <path fill="#FFF" d="M12 7h4v2h-4zm0 3h4v2h-4zm-4-3h3v8H8zm0-2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>
        </svg>
      );

    // ── Task, Project Management & CRM ──
    case 'trello':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#0079BF"/>
          <rect width="4.5" height="11" x="5.5" y="5.5" rx="1" fill="#FFF"/>
          <rect width="4.5" height="7" x="14" y="5.5" rx="1" fill="#FFF"/>
        </svg>
      );

    case 'clickup':
      return (
        <svg {...props}>
          <path fill="#7B68EE" d="M3.5 17.5l2.4-1.8c1.6 2.1 3.7 3.3 6.1 3.3s4.5-1.2 6.1-3.3l2.4 1.8c-2.2 2.8-5.2 4.5-8.5 4.5s-6.3-1.7-8.5-4.5z"/>
          <path fill="#FF005A" d="M12 7.8L6.4 12.6l-1.9-2.3L12 4.2l7.5 6.1-1.9 2.3z"/>
        </svg>
      );

    case 'asana':
      return (
        <svg {...props}>
          <circle cx="12" cy="7.2" r="4.2" fill="#F06A6A"/>
          <circle cx="6.2" cy="16.8" r="4.2" fill="#F06A6A"/>
          <circle cx="17.8" cy="16.8" r="4.2" fill="#F06A6A"/>
        </svg>
      );

    case 'monday':
      return (
        <svg {...props}>
          <circle cx="6.5" cy="12" r="3" fill="#F62B54"/>
          <circle cx="12" cy="12" r="3" fill="#FFCC00"/>
          <circle cx="17.5" cy="12" r="3" fill="#00CA72"/>
        </svg>
      );

    case 'basecamp':
      return (
        <svg {...props}>
          <path fill="#249A44" d="M12 4a8 8 0 0 0-8 8c0 3.8 2.7 7 6.3 7.8v-3.2A4.8 4.8 0 0 1 8 12a4 4 0 0 1 7.2-2.4l2.4-2.4A7.9 7.9 0 0 0 12 4z"/>
        </svg>
      );

    case 'hubspot':
      return (
        <svg {...props}>
          <path fill="#FF7A59" d="M18.8 8.4V5.7a1.9 1.9 0 0 0 1.1-1.7 1.9 1.9 0 0 0-3.8 0c0 .7.4 1.3 1.1 1.7v2.7a5.7 5.7 0 0 0-2.8 1.4L8.1 6.5a1.8 1.8 0 0 0 .1-.6 1.8 1.8 0 1 0-1.8 1.8c.4 0 .8-.1 1.1-.3l6.2 3.3a5.7 5.7 0 0 0-.2 1.6 5.7 5.7 0 0 0 .2 1.6l-6.2 3.3a1.8 1.8 0 0 0-1.1-.3 1.8 1.8 0 1 0 1.8 1.8c0-.2 0-.4-.1-.6l6.3-3.3a5.7 5.7 0 0 0 2.8 1.4v2.7a1.9 1.9 0 0 0-1.1 1.7 1.9 1.9 0 0 0 3.8 0c0-.7-.4-1.3-1.1-1.7v-2.7a5.7 5.7 0 0 0 3.4-5.2 5.7 5.7 0 0 0-3.4-5.2zm-1.6 7.4a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4z"/>
        </svg>
      );

    case 'salesforce':
      return (
        <svg {...props}>
          <path fill="#00A1E0" d="M19.5 11.5a5.5 5.5 0 0 0-10.4-1.8A4.5 4.5 0 0 0 4.5 14c0 2.5 2 4.5 4.5 4.5h10.5c2.2 0 4-1.8 4-4 0-1.8-1.2-3.3-2.9-3.8"/>
        </svg>
      );

    case 'zendesk':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#03363D"/>
          <path fill="#FFF" d="M7 8h6l-6 8h6"/>
        </svg>
      );

    case 'intercom':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="5" fill="#1F8CEB"/>
          <path fill="#FFF" d="M7 8v5c0 2 2 3 5 3s5-1 5-3V8m-7 0v2m2-2v2m2-2v2m2-2v2"/>
        </svg>
      );

    // ── Search & Web Intelligence ──
    case 'tavily':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#0D1B2A"/>
          <path fill="#00E599" d="M12 4l2.5 5 5.5.8-4 3.9 1 5.3-5-2.6-5 2.6 1-5.3-4-3.9 5.5-.8z"/>
        </svg>
      );

    case 'serpapi':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#4285F4"/>
          <circle cx="11" cy="11" r="5" fill="none" stroke="#FFF" strokeWidth="2"/>
          <path stroke="#FFF" strokeWidth="2" strokeLinecap="round" d="M15 15l4 4"/>
        </svg>
      );

    case 'firecrawl':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#FF5722"/>
          <path fill="#FFF" d="M12 4c.5 3-1 4.5-2.5 6s-2 3.5-1 5.5c1 2 3.5 2.5 5 1.5 2.5-1.5 3-4.5 1-7-1 3-2 3.5-1 1.5.5-1 1.5-3 0-5.5-.5-1-1-1.5-1.5-2z"/>
        </svg>
      );

    case 'exa':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#7C3AED"/>
          <path fill="#FFF" d="M12 5l1.8 4.2L18 11l-4.2 1.8L12 17l-1.8-4.2L6 11l4.2-1.8z"/>
        </svg>
      );

    case 'huggingface':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#FFD21E"/>
          <path fill="#333" d="M9 10a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zm9 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zm-9 4c1 1.5 4 1.5 6 0"/>
        </svg>
      );

    // ── Finance & E-Commerce ──
    case 'stripe':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#635BFF"/>
          <path fill="#FFF" d="M13.5 10.8c0-.7-.6-1.1-1.6-1.1-1.3 0-2.8.4-3.8 1l-.6-2.3c1.3-.7 3-1 4.7-1 3.5 0 5.4 1.7 5.4 4.5 0 4.2-5.7 3.6-5.7 5.4 0 .8.7 1.2 1.8 1.2 1.5 0 3.2-.5 4.2-1.2l.6 2.4c-1.4.8-3.3 1.2-5.1 1.2-3.6 0-5.6-1.8-5.6-4.6 0-4.4 5.7-3.8 5.7-5.5z"/>
        </svg>
      );

    case 'shopify':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#96BF48"/>
          <path fill="#FFF" d="M15 8h-2c0-1.7-1.3-3-3-3S7 6.3 7 8H5l1.5 10.5a2 2 0 0 0 2 1.5h7a2 2 0 0 0 2-1.5L19 8h-4zm-4-1.5c.8 0 1.5.7 1.5 1.5h-3c0-.8.7-1.5 1.5-1.5z"/>
        </svg>
      );

    case 'paypal':
      return (
        <svg {...props}>
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#003087"/>
          <path fill="#0079C1" d="M7 6h5c2.5 0 4 1.2 3.5 3.5-.6 2.8-2.5 4-5 4H9l-1 5H6l2-12.5z"/>
          <path fill="#00457C" d="M9 9h5c2 0 3.2 1 2.8 3-.5 2.3-2 3.2-4.2 3.2H11l-.8 4.2H8.5L9.7 9z"/>
        </svg>
      );

    case 'quickbooks':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" fill="#2CA01C"/>
          <path fill="#FFF" d="M8 8a4 4 0 0 1 4 4v4H8a4 4 0 0 1 0-8zm8 8a4 4 0 0 1-4-4V8h4a4 4 0 0 1 0 8z"/>
        </svg>
      );

    default:
      // Generic clean tool plug icon
      return (
        <svg {...props} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
        </svg>
      );
  }
}

export default ToolIcon;
