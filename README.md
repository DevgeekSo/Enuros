<div align="center">

# Enuros (AimyBrowser)

**An AI-native browser application designed to bring browsing, AI assistance, research, automation, and collaboration into one unified environment — across Desktop, Android, and Cloud.**

[![Ko-fi](https://img.shields.io/badge/Support%20on-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/sandeep54823)
[![Open Source](https://img.shields.io/badge/Open%20Source-Full--Stack-10B981?style=for-the-badge)](#)
[![Built With](https://img.shields.io/badge/Electron%20%7C%20React%20%7C%20Capacitor%20%7C%20Node.js-3B82F6?style=for-the-badge)](#tech-stack)

[Demo Video](#-demo-video) • [Features](#-key-features) • [Architecture](#-project-structure) • [Quick Start](#-setup) • [Work With Me](#-about-the-creator--open-to-opportunities) • [Support](#-support-the-project)

</div>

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

- **💬 Always-on-Screen AI Assistant**: A dedicated floating chatbox that stays accessible while you browse and work, supporting general-purpose AI conversations, voice-to-text input (Whisper), and local LLM (Ollama) support.
- **🧭 Prompt-to-Browse**: Browse the internet using natural-language prompts instead of manually clicking through websites and menus.
- **🔎 Deep Research**: Research topics in depth and generate context-aware answers grounded directly in the currently opened webpage.
- **⚡ Browser Automation**: Automate prompt-based browsing workflows with visual DOM tagging and Puppeteer execution, eliminating repetitive manual interactions.
- **🔌 100+ Tool Integrations**: Connect external apps and tools (Gmail, Slack, Discord, GitHub, X/Twitter, Notion, Google Calendar, Google Sheets, YouTube, and 250+ Composio/OAuth connectors) to extend what your agents can do.
- **🤖 AI Agents & Scheduling**: Create custom AI agents with dedicated system prompts and multi-step workflows, assign them tasks, and run them manually or on automated schedules (`interval`, `daily`, `weekly`, `cron`, `once`).
- **👥 Inbuilt Community**: Interact with other users, send direct messages, manage invitations, and create dedicated channels for group discussions right inside the browser.
- **🤝 Collaborative Workspaces**: Create shared project workspaces with teammates and browse collaboratively in real time using live co-browsing and transferable control.
- **📱 Cross-Platform & Cloud Sync**: Native desktop workspace (`Electron + React`), companion Android app (`Capacitor + React`), and multi-user Supabase sync protected by Row Level Security (RLS).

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
