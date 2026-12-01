# Kanso — One-Stop Personal Mind Sanctuary

> *Kanso* (簡素) is the Japanese principle of simplicity—eliminating clutter so only what matters remains.

**Kanso** is an offline-first personal operating system built to hold your whole mind in one calm, trustworthy place. Instead of scattering your life across a dozen disconnected apps, subscriptions, and browser tabs, Kanso unifies daily focus, chronological reflection, habits, rich notes, Kanban lists, offline reading, ambient soundscapes, and personal life tracking into a single private workspace you completely own.

---

## Philosophy: Why Kanso Changes How You Work and Feel

### Built for ADHD Brains
ADHD rarely struggles from a lack of ideas or effort—it struggles with **friction, context-switching, and out-of-sight-out-of-mind overwhelm**:
- **Zero-Friction Capture**: Capture tasks, logs, events, and time blocks from anywhere using natural language (`/task`, `/log`, `/event`, `/timeblock`, dates, and tags) before the thought evaporates.
- **Guardrails Against Overwhelm**: **Focus** caps your active sprint (`X Active`) alongside up to 3 Daily Anchors, helping you pick *what happens right now* instead of staring at an endless to-do list of 80 items.
- **Persistent Context & Dopamine-Safe Environment**: Keep **Pinned Scratchpads** in view for working memory, launch a built-in **Focus Spotlight Timer**, and pair deep work with custom multi-stream **YouTube Streamer** tabs or local **Audio**—all without ever leaving the app or opening distracting feeds.

### An Antidote to Perfectionism
Perfectionism often masks fear behind two traps: endless "system tweaking" instead of starting, and all-or-nothing guilt when a day doesn't go to plan.
- **Progress Over Polish**: Rough ideas belong on a **Scratchpad** or inside **Notes** (`Inbox` → `Draft` → `Active` → `Evergreen`) with zero pressure to make anything pristine on day one.
- **Gentle Carry-Over, Zero Punishment**: Unfinished items on **Timeline** aren't painted in angry red overdue badges—they wait calmly in a collapsible carry-over tray so you can reschedule, finish, or let them go on your terms.
- **Your Rules, Your Pace**: Sync manually with GitHub Gist only when *you* press Push/Pull, keep your data 100% local in your browser/device, and customize which of the 14 views appear in your navigation.

### One Trustworthy Home for Your Mind
When every note, task, book highlight, AI conversation, habit, expense, and playlist lives under one roof—backed by local storage, JSON backups, and manual GitHub Gist sync—your brain stops spending energy remembering *where* you saved something and starts trusting the space you think inside.

---

## Timeline & Achievements: Productivity Meets Gratitude

Most productivity apps trap you in an endless treadmill: finish ten tasks, and the app rewards you with an empty screen and tomorrow's list—making even highly productive days feel like "not enough." **Timeline** and **Achievements** are designed together to break that cycle.

### **Timeline** — Grounding Time Into Visible Flow
- **See Your Day Clearly**: Combines tasks, quick logs, calendar events, time blocks, and your top-bar daily habits in one chronological stream—switchable between **Day** view and **All Dates** history.
- **Structured Deep Work**: Time blocks visually group everything accomplished inside a session window, turning scattered minutes into clear chapters of effort.
- **Reflect Without Guessing**: Scroll back to any past date to see what you actually lived through, worked on, and learned—replacing vague anxiety ("What did I even do this week?") with clarity.

### **Achievements** — Building Confidence Through Small Wins
- **Automatic & Effortless**: Every completed item from **Lists**, plus any **Focus** task, **Timeline** time block, **Event**, or standalone `/log` marked with a **Trophy**, flows automatically into your chronological trophy room.
- **Big Milestones & Tiny Steps Matter Equally**: Did you ship a major project? Great. Did you reply to one dreaded email, take a walk, or rest when you needed to? Log it or check it off. Filtering by **Week**, **Month**, **Year**, or **All Time** gives you undeniable, dated evidence that you *are* moving forward.
- **Gratitude Over Guilt**: Reviewing your **Achievements** shifts your mindset from *"Look how much is still left"* to *"Look how much I showed up for today"*—quietly healing perfectionism, softening self-criticism, and compounding real confidence day by day.

---

## Workspace Highlights (14 Integrated Views)

- **Focus**: Daily Anchors, capped `X Active` task board, Focus Spotlight Pomodoro timer, custom focus tabs, and a Pinned Scratchpad quick-peek rail.
- **Timeline & Habits**: Chronological daily log & time-blocking with carry-over awareness, paired with daily/weekly habit streak tracking.
- **Achievements**: Living gratitude & milestone wall aggregating wins from Lists, Focus, Timeline, Events, and direct logs with split-pane inspection.
- **Notes & Lists**: TipTap rich-text workspace (tables, code blocks, checklists, nested notebooks, multi-tab editing) plus folder-organized Lists with List & Kanban Board modes.
- **Library & Audio**: Offline **EPUB / PDF / MOBI** ebook reader with a centralized **Highlights Hub**, plus a local music & audiobook player with playlists.
- **Streamer & Vault**: Multi-tab YouTube ambient/subliminal mixer with nested playlist folders, unified Vault search, per-tab layouts, background tab playback, and GitHub Gist sync.
- **Life & Learning**: **Events**, **AI Vault** (archive & search AI conversations), **Finance** (accounts, budgets & transactions), **Contacts** (relationship circles & follow-ups), and **Languages** (pattern breakdown + SM-2 spaced repetition drills).
- **10 Palettes & Full Ownership**: 5 themes × Light/Dark (**Paper**, **Neon**, **Cyberpunk**, **Nordic**, **Emerald**), offline-first local/IndexedDB persistence, JSON export/import, and manual GitHub Gist sync.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide Icons
- **Editors & Media**: TipTap 3 (rich notes), `pdfjs-dist` & `jszip` (EPUB/PDF/MOBI reader), `react-day-picker`
- **Storage & Sync**: Offline-first `localStorage` + IndexedDB (`bodyStore`), JSON export/import, manual GitHub Gist API sync
- **Mobile Runtime**: Capacitor 8 (`com.kanso.workspace`) with custom Android WebView & StatusBar configuration

---

## Installation & Usage Guide

### Desktop (Web App)

**Prerequisites:** Node.js 20+ and npm.

```bash
npm install
npm run dev       # Start local app at http://localhost:3000
npm run build     # Production build -> dist/
npm run lint      # TypeScript check (tsc --noEmit)
```

**Desktop Tips:**
- Open `http://localhost:3000` in Chrome, Edge, Arc, or Brave—use **Install / Create Shortcut** in your browser menu to run Kanso in its own distraction-free window.
- Open **Settings (gear icon)** to pick your theme, customize visible views, export a full JSON backup, or connect a GitHub Personal Access Token (`gist` scope) for manual **Push / Pull** sync across devices.

---

### Android (Capacitor + Android Studio)

**Prerequisites:** Node.js 20+, **Android Studio** (with Android SDK & JDK 17/21), and an Android device with **Developer Options → USB Debugging** enabled (or an emulator).

**1. First-Time Setup:**
```bash
npm install
npm run cap:sync           # Builds dist/ and syncs to android/
npm run cap:open           # Opens the project in Android Studio
```
*(The `android/` project and native WebView/SAF/media plugins are already included; if `android/` is ever missing, run `npm run cap:add:android` first.)*

**2. Install on Your Phone:**
- Wait for Gradle Sync to finish in Android Studio, select your USB-connected phone (or emulator), and press **Run ▶**.
- To export a standalone APK: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (output in `android/app/build/outputs/apk/debug/`).

**3. Everyday Update Workflow:**
Whenever you update the web code and want it on your phone:
```bash
npm run cap:sync           # Rebuilds dist/ and syncs to android/
```
Then press **Run ▶** in Android Studio.

**Android Tips:**
- **Background Audio (Streamer & Audio)**: Set **Settings → Apps → Kanso → Battery → Unrestricted** so your phone's battery saver doesn't pause streams when the screen turns off.
- **Cross-Device Gist Sync**: Kanso runs under `https://localhost` on Android, so your GitHub Gist Push/Pull works identically between Desktop and Android.
