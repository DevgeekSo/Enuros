import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * ContextMenu — Professional browser-grade right-click context menu.
 *
 * Props:
 *   visible        – boolean, show/hide
 *   x, y           – click coordinates (relative to browser-content)
 *   contextData    – object from injected webview script
 *   onClose        – fn to close the menu
 *   onAction       – fn(actionName, payload) to execute actions
 *   containerRef   – ref to the parent container for bounds calculation
 */
function ContextMenu({ visible, x, y, contextData, onClose, onAction, containerRef }) {
  const menuRef = useRef(null);
  const [adjustedPos, setAdjustedPos] = useState({ x: 0, y: 0 });
  const [activeSubmenu, setActiveSubmenu] = useState(null);
  const [focusIndex, setFocusIndex] = useState(-1);
  const [animClass, setAnimClass] = useState('');

  // Reposition to stay within bounds
  useEffect(() => {
    if (!visible || !menuRef.current) return;

    setAnimClass('ctx-menu-enter');

    const menu = menuRef.current;
    const rect = menu.getBoundingClientRect();
    const container = containerRef?.current;
    const bounds = container
      ? container.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight, left: 0, top: 0 };

    let ax = x;
    let ay = y;

    // Right edge
    if (ax + rect.width > bounds.width) {
      ax = Math.max(4, bounds.width - rect.width - 8);
    }
    // Bottom edge
    if (ay + rect.height > bounds.height) {
      ay = Math.max(4, bounds.height - rect.height - 8);
    }

    setAdjustedPos({ x: ax, y: ay });
    setFocusIndex(-1);
    setActiveSubmenu(null);
  }, [visible, x, y, contextData]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!visible) return;

    const handleClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose();
      }
    };

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleScroll = () => onClose();

    document.addEventListener('mousedown', handleClick, true);
    document.addEventListener('keydown', handleKey, true);
    document.addEventListener('wheel', handleScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClick, true);
      document.removeEventListener('keydown', handleKey, true);
      document.removeEventListener('wheel', handleScroll);
    };
  }, [visible, onClose]);

  if (!visible || !contextData) return null;

  const {
    tagName = '',
    href = '',
    linkText = '',
    src = '',
    alt = '',
    selectedText = '',
    isEditable = false,
    isImage = false,
    isVideo = false,
    isAudio = false,
    isLink = false,
    isMedia = false,
    pageUrl = '',
    pageTitle = '',
    canGoBack = false,
    canGoForward = false,
  } = contextData;

  const trimSelection = selectedText?.length > 28
    ? selectedText.slice(0, 28) + '…'
    : selectedText;

  const isSelectionUrl = selectedText && /^https?:\/\/|^www\./i.test(selectedText.trim());

  // ── Menu structure ──
  const sections = [];

  // 1. Link actions
  if (isLink && href) {
    sections.push({
      id: 'link',
      items: [
        { id: 'openLinkNewTab', label: 'Open Link in New Tab', icon: 'tab', shortcut: '' },
        { id: 'openLinkNewWindow', label: 'Open Link in New Window', icon: 'window', shortcut: '' },
        { id: 'separator' },
        { id: 'copyLinkAddress', label: 'Copy Link Address', icon: 'link', shortcut: '' },
        { id: 'copyLinkText', label: 'Copy Link Text', icon: 'copy', shortcut: '', disabled: !linkText },
        { id: 'bookmarkLink', label: 'Bookmark Link', icon: 'bookmark', shortcut: '' },
      ]
    });
  }

  // 2. Image actions
  if (isImage && src) {
    sections.push({
      id: 'image',
      items: [
        { id: 'openImageNewTab', label: 'Open Image in New Tab', icon: 'image', shortcut: '' },
        { id: 'saveImageAs', label: 'Save Image As…', icon: 'download', shortcut: '' },
        { id: 'copyImageAddress', label: 'Copy Image Address', icon: 'link', shortcut: '' },
        { id: 'copyImage', label: 'Copy Image', icon: 'copy', shortcut: '' },
        { id: 'searchGoogleImage', label: 'Search Google for Image', icon: 'search', shortcut: '' },
      ]
    });
  }

  // 3. Video / Audio actions
  if (isVideo || isAudio) {
    sections.push({
      id: 'media',
      items: [
        { id: 'openMediaNewTab', label: `Open ${isVideo ? 'Video' : 'Audio'} in New Tab`, icon: isVideo ? 'video' : 'audio', shortcut: '' },
        { id: 'saveMediaAs', label: `Save ${isVideo ? 'Video' : 'Audio'} As…`, icon: 'download', shortcut: '' },
        { id: 'copyMediaAddress', label: 'Copy Media Address', icon: 'link', shortcut: '' },
        ...(isVideo ? [
          { id: 'separator' },
          { id: 'toggleControls', label: 'Toggle Controls', icon: 'controls', shortcut: '' },
          { id: 'pictureInPicture', label: 'Picture-in-Picture', icon: 'pip', shortcut: '' },
        ] : []),
      ]
    });
  }

  // 4. Text selection actions
  if (selectedText) {
    sections.push({
      id: 'selection',
      items: [
        { id: 'copy', label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C' },
        ...(isEditable ? [
          { id: 'cut', label: 'Cut', icon: 'cut', shortcut: 'Ctrl+X' },
          { id: 'paste', label: 'Paste', icon: 'paste', shortcut: 'Ctrl+V' },
        ] : []),
        { id: 'separator' },
        { id: 'searchGoogle', label: `Search Google for "${trimSelection}"`, icon: 'search', shortcut: '' },
        ...(isSelectionUrl ? [
          { id: 'openSelectionNewTab', label: `Go to "${trimSelection}"`, icon: 'tab', shortcut: '' },
        ] : []),
        { id: 'separator' },
        { id: 'askAI', label: 'Ask AI About This', icon: 'ai', shortcut: '' },
        { id: 'summarizeSelection', label: 'Summarize Selection', icon: 'sparkle', shortcut: '' },
      ]
    });
  }

  // 5. Editable field actions (no selection)
  if (isEditable && !selectedText) {
    sections.push({
      id: 'editable',
      items: [
        { id: 'undo', label: 'Undo', icon: 'undo', shortcut: 'Ctrl+Z' },
        { id: 'redo', label: 'Redo', icon: 'redo', shortcut: 'Ctrl+Y' },
        { id: 'separator' },
        { id: 'cut', label: 'Cut', icon: 'cut', shortcut: 'Ctrl+X', disabled: true },
        { id: 'copy', label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C', disabled: true },
        { id: 'paste', label: 'Paste', icon: 'paste', shortcut: 'Ctrl+V' },
        { id: 'pasteAsPlainText', label: 'Paste as Plain Text', icon: 'paste', shortcut: 'Ctrl+Shift+V' },
        { id: 'separator' },
        { id: 'selectAll', label: 'Select All', icon: 'selectAll', shortcut: 'Ctrl+A' },
      ]
    });
  }

  // 6. General page actions (always shown)
  sections.push({
    id: 'page',
    items: [
      ...(!isLink && !isImage && !isVideo && !isAudio && !selectedText && !isEditable ? [
        { id: 'back', label: 'Back', icon: 'back', shortcut: 'Alt+←', disabled: !canGoBack },
        { id: 'forward', label: 'Forward', icon: 'forward', shortcut: 'Alt+→', disabled: !canGoForward },
        { id: 'reload', label: 'Reload', icon: 'reload', shortcut: 'Ctrl+R' },
        { id: 'separator' },
      ] : []),
      { id: 'bookmarkPage', label: 'Bookmark This Page', icon: 'bookmark', shortcut: 'Ctrl+D' },
      { id: 'pinPage', label: 'Pin to Homepage', icon: 'pin', shortcut: '' },
      { id: 'separator' },
      { id: 'savePageAs', label: 'Save Page As…', icon: 'save', shortcut: 'Ctrl+S' },
      { id: 'print', label: 'Print…', icon: 'print', shortcut: 'Ctrl+P' },
      { id: 'separator' },
      ...(!selectedText && !isEditable ? [
        { id: 'selectAll', label: 'Select All', icon: 'selectAll', shortcut: 'Ctrl+A' },
      ] : []),
      { id: 'viewPageSource', label: 'View Page Source', icon: 'code', shortcut: 'Ctrl+U' },
      { id: 'inspectElement', label: 'Inspect', icon: 'inspect', shortcut: 'Ctrl+Shift+I' },
    ]
  });

  // 7. AI section (if no selection shown above)
  if (!selectedText) {
    sections.push({
      id: 'ai',
      items: [
        { id: 'deepSearchPage', label: 'Deep Search This Page', icon: 'deepSearch', shortcut: '' },
        { id: 'askAIPage', label: 'Ask AI About This Page', icon: 'ai', shortcut: '' },
      ]
    });
  }

  // Flatten for keyboard navigation
  const allActionItems = sections.flatMap(s => s.items).filter(i => i.id !== 'separator' && !i.disabled);

  const handleItemClick = (item) => {
    if (item.disabled) return;
    onAction(item.id, contextData);
    onClose();
  };

  return (
    <div
      ref={menuRef}
      className={`ctx-menu ${animClass}`}
      style={{
        position: 'absolute',
        left: `${adjustedPos.x}px`,
        top: `${adjustedPos.y}px`,
        zIndex: 99999,
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {sections.map((section, si) => (
        <div key={section.id} className="ctx-menu-section">
          {si > 0 && <div className="ctx-menu-separator" />}
          {section.items.map((item, ii) => {
            if (item.id === 'separator') {
              return <div key={`sep-${si}-${ii}`} className="ctx-menu-separator" />;
            }
            return (
              <button
                key={item.id + '-' + si + '-' + ii}
                className={`ctx-menu-item ${item.disabled ? 'disabled' : ''}`}
                onClick={() => handleItemClick(item)}
                disabled={item.disabled}
              >
                <span className="ctx-menu-item-icon">
                  <ContextIcon name={item.icon} />
                </span>
                <span className="ctx-menu-item-label">{item.label}</span>
                {item.shortcut && (
                  <span className="ctx-menu-item-shortcut">{item.shortcut}</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ── SVG Icon Map ── */
function ContextIcon({ name }) {
  const s = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };

  switch (name) {
    case 'tab':
      return <svg {...s}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>;
    case 'window':
      return <svg {...s}><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>;
    case 'link':
      return <svg {...s}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>;
    case 'copy':
      return <svg {...s}><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>;
    case 'cut':
      return <svg {...s}><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>;
    case 'paste':
      return <svg {...s}><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>;
    case 'bookmark':
      return <svg {...s}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>;
    case 'image':
      return <svg {...s}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>;
    case 'download':
      return <svg {...s}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;
    case 'search':
      return <svg {...s}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>;
    case 'video':
      return <svg {...s}><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>;
    case 'audio':
      return <svg {...s}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>;
    case 'controls':
      return <svg {...s}><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>;
    case 'pip':
      return <svg {...s}><rect x="2" y="3" width="20" height="14" rx="2"/><rect x="12" y="10" width="8" height="6" rx="1" fill="currentColor" opacity="0.3"/></svg>;
    case 'back':
      return <svg {...s}><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>;
    case 'forward':
      return <svg {...s}><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>;
    case 'reload':
      return <svg {...s}><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>;
    case 'save':
      return <svg {...s}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>;
    case 'print':
      return <svg {...s}><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>;
    case 'code':
      return <svg {...s}><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>;
    case 'inspect':
      return <svg {...s}><circle cx="12" cy="12" r="1"/><path d="M20.24 12h1.5M2.26 12h1.5M12 2.26v1.5M12 20.24v1.5"/><path d="M17.66 6.34l1.05-1.05M5.29 18.71l1.05-1.05M17.66 17.66l1.05 1.05M5.29 5.29l1.05 1.05"/></svg>;
    case 'selectAll':
      return <svg {...s}><polyline points="8 2 2 2 2 8"/><polyline points="16 2 22 2 22 8"/><polyline points="8 22 2 22 2 16"/><polyline points="16 22 22 22 22 16"/><rect x="6" y="6" width="12" height="12" rx="1"/></svg>;
    case 'undo':
      return <svg {...s}><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>;
    case 'redo':
      return <svg {...s}><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>;
    case 'pin':
      return <svg {...s}><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.58A2 2 0 0 1 15 9.18V5a3 3 0 0 0-6 0v4.18a2 2 0 0 1-.78 1.24l-2.78 3.58a2 2 0 0 0-.44 1.24z"/></svg>;
    case 'ai':
      return <svg {...s}><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>;
    case 'sparkle':
      return <svg {...s}><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>;
    case 'deepSearch':
      return <svg {...s}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>;
    default:
      return <svg {...s}><circle cx="12" cy="12" r="1"/></svg>;
  }
}

export default ContextMenu;
