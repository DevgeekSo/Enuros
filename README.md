<div align="center">

# Enuros (Ai browser)

**An AI-native browser workspace engineered to bring intelligent web browsing, context-aware research, autonomous browser automation, multi-tool AI agents, and real-time team collaboration into one unified environment — across Desktop, Android, and Cloud.**

[![Ko-fi](https://img.shields.io/badge/Support%20on-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/sandeep54823)
[![Open Source](https://img.shields.io/badge/Open%20Source-Full--Stack-10B981?style=for-the-badge)](#)
[![Cross Platform](https://img.shields.io/badge/Desktop%20%7C%20Android%20%7C%20Cloud-3B82F6?style=for-the-badge)](#key-features)

[Why Enuros](#-why-enuros) • [Demo Video](#-demo-video) • [Features](#-key-features) • [Architecture](#-project-structure) • [Quick Start](#-setup) • [Work With Me](#-about-the-creator--open-to-opportunities) • [Support](#-support-the-project)

</div>

---

## 🌟 Why Enuros?

Modern work happens inside the browser—yet browsing, AI chat, research, workflow automation, and team collaboration still live in disconnected tabs and separate apps. **Enuros** brings them together into one cohesive AI-native workspace so you can research faster, delegate repetitive web tasks to autonomous agents, connect external tools, and collaborate live with teammates without ever switching environments.

---

## 🎬 Demo Video

- Watch the walkthrough: https://drive.google.com/file/d/1FDMtRKC6KCl3TkMEMxnDVhfjkI9NonHc/view?usp=sharing

---

## ✨ Key Features

### 💬 Always-on-Screen AI Assistant
Stay in flow with a dedicated floating AI chatbox that remains accessible alongside whatever you are working on. Ask questions, brainstorm ideas, summarize content, or dictate prompts hands-free with built-in **voice-to-text input** and flexible **cloud or local AI model** support—without switching tabs or losing context.

### 🧭 Prompt-to-Browse
Replace manual searching, clicking, and multi-tab navigation with natural-language intent. Simply describe what you want to find or accomplish, and Enuros interprets your prompt, navigates directly to relevant pages, and drives the browsing session for you.

### 🔎 Context-Aware Deep Research
Turn any open webpage into an interactive research assistant. Deep Research inspects the live page context and synthesizes structured, relevant answers around your topic—helping you digest documentation, articles, and complex web content in seconds rather than skimming dozens of sections manually.

### ⚡ Autonomous Browser Automation
Eliminate repetitive manual web interactions. Through intelligent visual page understanding and automated browser execution, Enuros identifies interactive elements on live pages and performs multi-step, prompt-driven workflows—clicking, typing, scrolling, and navigating—with real-time status updates and pause/resume control.

### 🤖 Custom AI Agents & 24/7 Scheduling
Design purpose-built AI agents tailored to your exact workflows—complete with custom personas, system prompts, model selection, and ordered workflow steps. Assign tasks manually or automate execution in the background via built-in scheduling (`interval`, `daily`, `weekly`, `cron`, or `once`), complete with execution logs and automatic local persistence fallback.

### 🔌 250+ External Tool Integrations
Extend your agents beyond the browser by connecting your everyday productivity, communication, and developer stack. With unified OAuth 2.0 app connectivity, Enuros supports **250+ external integrations**—including **Gmail, Slack, Discord, GitHub, X/Twitter, Notion, Google Calendar, Google Sheets, and YouTube**—enabling agents to read context and execute real actions across your apps.

### 👥 Inbuilt Community & Channels
Connect and collaborate without leaving your browser. Enuros includes an integrated community hub where users can interact, send direct messages, manage invitations, and create dedicated channels for topic- or team-based group conversations with instant real-time messaging.

### 🤝 Real-Time Collaborative Workspaces & Co-Browsing
Work side-by-side with teammates inside shared project workspaces. Launch live **co-browsing sessions** where participants view the same active browser session in real time and pass interactive control seamlessly between workspace leaders and members.

### 📱 Cross-Platform Desktop, Mobile & Cloud Sync
- **Desktop Workspace (`client/`)**: Multi-tab browsing workspace with drag-and-drop tab reordering, detachable tab windows, private browsing windows, customizable search engines, site permissions, and dark-mode injection.
- **Android Companion App (`mobile/`)**: Native mobile companion so you can browse, chat with AI, manage tabs and history, trigger agents, and access workspaces on the go.
- **Multi-User Cloud Sync**: Keeps bookmarks, browsing history, searches, tabs, messages, settings, and agents isolated and synchronized per user across devices.

---

## 📁 Project Structure

```text
├── client/                 # Desktop browser application & AI workspace UI
├── mobile/                 # Android mobile companion application
├── server/                 # Backend API, real-time messaging, automation & scheduler engine
│   └── integrations/       # OAuth 2.0 & external app integration connectors
├── supabase_schema.sql     # Multi-user database schema & row-level isolation policies
└── integrations_schema.sql # Standalone agents & integrations database schema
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

3. **Initialize Database**: Apply `supabase_schema.sql` in your cloud database SQL editor.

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

Hi, I'm a versatile builder with a **solopreneur mindset** who loves turning ideas into real working products and wearing multiple hats across the entire lifecycle.

I'm actively **open to work, founding-team roles, product/engineering opportunities, and freelance collaborations** where I can contribute across:
- 🔍 **Identifying Market Gaps & Market Research** — spotting underserved user pain points and validating opportunities
- 🧭 **Product Management & Strategic Planning** — defining roadmaps, prioritizing high-impact features, and aligning product with business goals
- 🛠️ **Full-Stack Product Development** — shipping end-to-end across Desktop, Mobile, Backend APIs, Databases, and AI Agents
- ⚙️ **Business Operations & Marketing Execution** — launching, positioning, growth experiments, and getting products into real users' hands

**Let's connect:**
- GitHub: [@DevgeekSo](https://github.com/DevgeekSo)
- LinkedIn: (https://www.linkedin.com/in/sandy-kumar-7060043b7/)
- Email: `your-email@example.com`

---

## 💖 Support the Project

If you find **Enuros** useful, star the repo ⭐ and consider supporting development:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/sandeep54823)

- Donate or tip via Ko-fi: **https://ko-fi.com/sandeep54823**
