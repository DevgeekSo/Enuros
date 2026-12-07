function tagPage() {
  const interactableSelectors = [
    'a', 'button', 'input', 'textarea', 'select',
    '[role="button"]', '[role="link"]', '[role="tab"]',
    '[role="menuitem"]', '[role="checkbox"]', '[role="option"]',
    '[role="switch"]', '[role="slider"]',
    '[tabindex]', '[contenteditable]',
    'summary', 'label[for]'
  ].join(', ');

  const elements = Array.from(document.querySelectorAll(interactableSelectors));
  const visibleElements = [];
  let idCounter = 1;

  // Track tagged elements to skip nested duplicates
  const taggedEls = new Set();

  for (const el of elements) {
    // Skip if a parent is already tagged (dedup nested interactive elements)
    let skipNested = false;
    let parent = el.parentElement;
    while (parent) {
      if (taggedEls.has(parent)) {
        skipNested = true;
        break;
      }
      parent = parent.parentElement;
    }
    if (skipNested) continue;

    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const inViewport = x >= 0 && x <= (window.innerWidth || document.documentElement.clientWidth) && y >= 0 && y <= (window.innerHeight || document.documentElement.clientHeight);
    
    if (rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && parseFloat(style.opacity) > 0 && inViewport) {
      const id = idCounter++;
      taggedEls.add(el);
      
      // Create a visual tag
      const tag = document.createElement('div');
      tag.className = 'ai-agent-tagger-badge';
      tag.textContent = id;
      tag.style.position = 'absolute';
      tag.style.top = (window.scrollY + rect.top) + 'px';
      tag.style.left = (window.scrollX + rect.left) + 'px';
      tag.style.backgroundColor = 'rgba(255, 0, 0, 0.8)';
      tag.style.color = 'white';
      tag.style.padding = '2px 4px';
      tag.style.fontSize = '12px';
      tag.style.fontWeight = 'bold';
      tag.style.zIndex = '999999';
      tag.style.pointerEvents = 'none';
      tag.style.borderRadius = '3px';
      document.body.appendChild(tag);

      // Extract text content (prefer aria-label, then innerText/value)
      const ariaLabel = el.getAttribute('aria-label') || el.getAttribute('title') || '';
      const text = (el.innerText || el.value || el.textContent || '').substring(0, 100).trim();
      
      // Extract href for links
      let href = '';
      if (el.tagName.toLowerCase() === 'a' && el.href) {
        try {
          const url = new URL(el.href);
          href = url.pathname + url.search; // Relative path to save tokens
          if (href.length > 80) href = href.substring(0, 80) + '...';
        } catch (e) {
          href = el.href.substring(0, 80);
        }
      }

      visibleElements.push({
        id,
        tagName: el.tagName.toLowerCase(),
        type: el.type || '',
        placeholder: el.placeholder || '',
        ariaLabel,
        href,
        text,
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
      });
    }
  }
  return visibleElements;
}

function removeTags() {
  const tags = document.querySelectorAll('.ai-agent-tagger-badge');
  tags.forEach(t => t.remove());
}
