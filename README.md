<div align="center">

# Enuros (AimyBrowser)

**An AI-native browser workspace engineered to bring intelligent web browsing, context-aware research, autonomous browser automation, multi-tool AI agents, and real-time team collaboration into one unified environment — across Desktop, Android, and Cloud.**

[![Ko-fi](https://img.shields.io/badge/Support%20on-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/sandeep54823)
[![Open Source](https://img.shields.io/badge/Open%20Source-Full--Stack-10B981?style=for-the-badge)](#)
[![Built With](https://img.shields.io/badge/Electron%20%7C%20React%20%7C%20Capacitor%20%7C%20Node.js-3B82F6?style=for-the-badge)](#tech-stack)

[Why Enuros](#-why-enuros) • [Demo Video](#-demo-video) • [Features](#-key-features) • [Architecture](#-project-structure) • [Quick Start](#-setup) • [Work With Me](#-about-the-creator--open-to-opportunities) • [Support](#-support-the-project)

</div>

---

## 🌟 Why Enuros?

Modern work happens inside the browser—yet browsing, AI chat, research, workflow automation, and team collaboration still live in disconnected tabs and separate apps. **Enuros** brings them together into one cohesive AI-native workspace so you can research faster, delegate repetitive web tasks to autonomous agents, connect external tools, and collaborate live with teammates without ever switching environments.

---

## 🎬 Demo Video

<!--
HOW TO ADD YOUR VIDEO ON GITHUB:
1. Open README.md on GitHub and click the Edit (pencil) icon.
2. Drag and drop your .mp4 / .mov demo file right below this comment.
3. GitHub will upload it and generate a playable video link automatically.
4. Remove this comment block and commit!
-->

> **Demo Video Coming Here:** Upload/drag-and-drop your `.mp4` walkthrough into GitHub's README editor (or paste your YouTube/Loom link) so visitors see Enuros in action within 5 seconds.

---

## ✨ Key Features

### 💬 Always-on-Screen AI Assistant
Stay in flow with a dedicated floating AI chatbox that remains accessible alongside whatever you are working on. Ask questions, brainstorm ideas, summarize content, or dictate prompts hands-free using **Whisper (`whisper-large-v3`) voice-to-text**—powered by high-speed **Groq** inference or your own local **Ollama** models without switching tabs or losing context.

### 🧭 Prompt-to-Browse
Replace manual searching, clicking, and multi-tab navigation with natural-language intent. Simply describe what you want to find or accomplish, and Enuros interprets your prompt, navigates directly to relevant pages, and drives the browsing session for you.

### 🔎 Context-Aware Deep Research
Turn any open webpage into an interactive research assistant. Deep Research inspects the live page context and synthesizes structured, relevant answers around your topic—helping you digest documentation, articles, and complex web content in seconds rather than skimming dozens of sections manually.

### ⚡ Autonomous Browser Automation
Eliminate repetitive manual web interactions. Using visual DOM element tagging (`server/tagger.js`) paired with Puppeteer execution (`server/agent.js`), Enuros identifies interactive elements on live pages and executes multi-step, prompt-driven browsing workflows (clicking, typing, scrolling, and navigating) with live status updates and pause/resume control.

### 🤖 Custom AI Agents & 24/7 Scheduling
Design purpose-built AI agents tailored to your exact workflows—complete with custom personas, system prompts, model selection, and ordered workflow steps. Assign tasks manually or automate execution in the background via built-in scheduling (`interval`, `daily`, `weekly`, `cron`, or `once`), backed by execution logs and resilient local JSON fallback (`server/localAgentStore.js`).

### 🔌 100+ External Tool Integrations
Extend your agents beyond the browser by connecting your everyday productivity, communication, and developer stack. Powered by **Composio (`@composio/core`)** and native OAuth 2.0 connectors, Enuros supports **100+ external integrations (250+ Composio toolkits)**—including **Gmail, Slack, Discord, GitHub, X/Twitter, Notion, Google Calendar, Google Sheets, and YouTube**—enabling agents to read context and execute actions across your apps.

### 👥 Inbuilt Community & Channels
Connect and collaborate without leaving your browser. Enuros includes a built-in community hub where users can interact, send direct messages, manage invitations, and create dedicated channels for topic- or team-based group conversations powered by **Supabase Realtime**.

### 🤝 Real-Time Collaborative Workspaces & Co-Browsing
Work side-by-side with teammates inside shared project workspaces. Launch live WebSocket-streamed **co-browsing sessions** (`server/cobrowse.js`) where participants view the same live browser session in real time and pass interactive control seamlessly between workspace leaders and members.

### 📱 Cross-Platform Desktop, Mobile & Cloud Sync
- **Desktop Workspace (`client/`)**: Built with Electron and React, featuring drag-and-drop tab reordering, detachable tab windows, private browsing windows, customizable search engines, site permissions, and dark-mode injection.
- **Android Companion App (`mobile/`)**: Built with Capacitor and React so you can browse, chat with AI, manage tabs/history, trigger agents, and access workspaces on the go.
- **Multi-User Cloud Sync (`supabase_schema.sql`)**: Keeps bookmarks, browsing history, searches, tabs, messages, settings, and agents isolated and synchronized per user via **Supabase Row Level Security (RLS)**.

---

## 🧱 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Desktop** | Electron, React 19, Vite, `@dnd-kit` |
| **Mobile** | Capacitor 7 (Android), React 19, Vite |
| **Backend** | Node.js, Express, WebSockets (`ws`), Puppeteer, `node-cron` |
| **AI & Voice** | Groq API, Whisper (`whisper-large-v3`), Local LLM (Ollama) |
| **Integrations** | `@composio/core`, OAuth 2.0 connectors |
| **Database & Auth** | Supabase (PostgreSQL, Auth, Realtime, RLS) |

---

## 📁 Project Structure

```text
├── client/                 # Electron + Vite + React desktop browser
├── mobile/                 # Capacitor + Vite + React Android app
├── server/                 # Express + WebSocket server, Puppeteer agent & scheduler
│   └── integrations/       # Composio manager + native OAuth2 connectors
├── supabase_schema.sql     # Complete multi-user Supabase schema & RLS policies
└── integrations_schema.sql # Standalone agents & integrations schema
```

---

## 🚀 Setup

1. **Install dependencies** across root, server, client, and mobile:
   ```bash
   npm run setup
   ```

2. **Configure environment variables** by copying each `.env.example` to `.env`:
   - `server/.env` (from `server/.env.example`)
   - `client/.env` (from `client/.env.example`)
   - `mobile/.env` (from `mobile/.env.example`)

3. **Initialize Supabase**: Run `supabase_schema.sql` in your Supabase SQL Editor.

---

## ▶️ Running

- **Desktop app + backend**:
  ```bash
  npm start
  ```
- **Backend only**:
  ```bash
  npm run server
  ```
- **Client dev only**:
  ```bash
  npm run client
  ```
- **Desktop Windows installer (`.exe`)**:
  ```bash
  npm run build:exe
  ```
- **Mobile dev / build / Android APK**:
  ```bash
  npm run mobile:dev
  npm run mobile:build
  npm run mobile:apk
  ```

---

## 💼 About the Creator & Open to Opportunities

Hi, I'm a versatile builder with a **solopreneur mindset** who loves turning idea into real working model and wearing multiple hats across the entire lifecycle.

I'm actively **open to work, founding-team roles, product/engineering opportunities, and freelance collaborations** where I can contribute across:
- 🔍 **Identifying Market Gaps & Market Research** — spotting underserved user pain points and validating opportunities
- 🧭 **Product Management & Strategic Planning** — defining roadmaps, prioritizing high-impact features, and aligning product with business goals
- 🛠️ **Full-Stack Product Development** — shipping end-to-end across Desktop (Electron), Mobile (Capacitor/Android), Backend (Node.js/APIs), Databases (Supabase/PostgreSQL), and AI Agents
- ⚙️ **Business Operations & Marketing Execution** — launching, positioning, growth experiments, and getting products into real users' hands

**Let's connect:**
- GitHub: [@DevgeekSo](https://github.com/DevgeekSo)
- LinkedIn: `https://linkedin.com/in/your-profile`
- Email: `your-email@example.com`

---

## 💖 Support the Project

If you find **Enuros** useful, star the repo ⭐ and consider supporting development:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/sandeep54823)

- Donate or tip via Ko-fi: **https://ko-fi.com/sandeep54823**
