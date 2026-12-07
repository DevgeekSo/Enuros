import { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabaseClient';

const COMMUNITY_PROMPTS = [
  {
    id: 'p1',
    title: 'Executive Market Research Brief',
    category: 'Research',
    author: 'AimyOfficial',
    likes: 342,
    prompt: 'Conduct a competitive market analysis for [industry/product]. Identify top 3 market leaders, key features, pricing tiers, and opportunities.'
  },
  {
    id: 'p2',
    title: 'GitHub Repo & Tech Stack Deep Dive',
    category: 'Code',
    author: 'DevNinja',
    likes: 219,
    prompt: 'Browse this GitHub repository, analyze the README, package dependencies, architecture pattern, and summarize its strengths and limitations.'
  },
  {
    id: 'p3',
    title: 'Real Estate & Rent Comp Analyzer',
    category: 'Finance',
    author: 'InvestPro',
    likes: 185,
    prompt: 'Search real estate listings in [City/Neighborhood] for 2-bedroom apartments, calculate median rent, and highlight high-value options.'
  },
  {
    id: 'p4',
    title: 'Scientific Paper Key Takeaways',
    category: 'Academics',
    author: 'ScholarAI',
    likes: 410,
    prompt: 'Read this academic research paper and extract: 1. Core Hypothesis, 2. Methodology, 3. Key Findings, 4. Limitations and Future Work.'
  }
];

function MobileCommunityTab({ user, onUsePrompt, onRunAgent }) {
  const [activeTab, setActiveTab] = useState('prompts'); // 'prompts' | 'channels'
  const [messages, setMessages] = useState([
    { id: 1, user_name: 'Alex M.', text: 'Has anyone tried the new Llama 3.2 Vision on live browser tasks? It works crazy fast!', created_at: '10m ago' },
    { id: 2, user_name: 'Priya K.', text: 'The autonomous shopping agent saved me $45 on flight tickets today 🙌', created_at: '5m ago' },
    { id: 3, user_name: 'David W.', text: 'Tip: enable Reader Mode before asking AI to summarize long articles for cleaner output!', created_at: 'Just now' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const chatScrollRef = useRef(null);

  // Supabase real-time channel message listener if table exists
  useEffect(() => {
    try {
      const channel = supabase
        .channel('public:community_feed')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_messages' }, (payload) => {
          if (payload.new) {
            setMessages(prev => [...prev, payload.new]);
          }
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    } catch {}
  }, []);

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const newMsg = {
      id: Date.now(),
      user_name: user?.email ? user.email.split('@')[0] : 'Guest User',
      text: chatInput.trim(),
      created_at: 'Just now'
    };

    setMessages(prev => [...prev, newMsg]);
    setChatInput('');

    setTimeout(() => {
      chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const filteredPrompts = COMMUNITY_PROMPTS.filter(p =>
    p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.prompt.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="mobile-community-view">
      {/* Header */}
      <div className="mobile-panel-header">
        <div className="mobile-panel-title-wrap">
          <div className="mobile-panel-icon community-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </div>
          <div>
            <h2>Community Hub</h2>
            <span className="mobile-panel-sub">Prompts, Workflows & Live Discussion</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mobile-tab-pills-row">
        <button
          className={`mobile-tab-pill ${activeTab === 'prompts' ? 'active' : ''}`}
          onClick={() => setActiveTab('prompts')}
        >
          Trending Prompts
        </button>
        <button
          className={`mobile-tab-pill ${activeTab === 'channels' ? 'active' : ''}`}
          onClick={() => setActiveTab('channels')}
        >
          Live Community Chat
        </button>
      </div>

      {activeTab === 'prompts' ? (
        <div className="community-prompts-area">
          {/* Search */}
          <div className="mobile-search-bar-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/>
              <line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input
              type="text"
              placeholder="Search community workflows..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="mobile-clear-btn" onClick={() => setSearchQuery('')}>✕</button>
            )}
          </div>

          <div className="community-prompts-list">
            {filteredPrompts.map((item) => (
              <div key={item.id} className="community-prompt-card">
                <div className="prompt-card-top">
                  <span className="prompt-category-badge">{item.category}</span>
                  <span className="prompt-likes">❤️ {item.likes}</span>
                </div>
                <h4>{item.title}</h4>
                <p className="prompt-content-text">"{item.prompt}"</p>
                <div className="prompt-card-bottom">
                  <span className="prompt-author">By @{item.author}</span>
                  <button
                    className="mobile-btn-use-prompt"
                    onClick={() => onUsePrompt && onUsePrompt(item.prompt)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polygon points="5 3 19 12 5 21 5 3"/>
                    </svg>
                    Use in AI
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="community-chat-area">
          <div className="community-chat-messages">
            {messages.map((m) => (
              <div key={m.id} className="community-msg-bubble">
                <div className="community-msg-header">
                  <span className="community-msg-author">{m.user_name}</span>
                  <span className="community-msg-time">{m.created_at}</span>
                </div>
                <div className="community-msg-text">{m.text}</div>
              </div>
            ))}
            <div ref={chatScrollRef} />
          </div>

          <form onSubmit={handleSendMessage} className="community-chat-input-bar">
            <input
              type="text"
              placeholder="Share with the Aimy community..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button type="submit" disabled={!chatInput.trim()} className="community-send-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default MobileCommunityTab;
