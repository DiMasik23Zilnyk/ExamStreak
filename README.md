<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="ExamStreak icon" width="112" height="112" />
</p>

<h1 align="center">ExamStreak</h1>

<p align="center">
  A lightweight, cozy desktop app that helps students build a daily study streak for upcoming exams.
  <br />
  Built with <strong>Tauri v2</strong>, <strong>Rust</strong>, and vanilla HTML/CSS/JavaScript.
</p>

---

## Overview

**ExamStreak** turns exam preparation into a simple daily habit. Add your exams with their dates, pick how many subjects you want to study each day, check them off as you go, and keep your streak flame burning until exam day.

## Features

- **Exam countdown sidebar** — Add, edit, and delete exams via the `+` button. Subjects are automatically sorted by the nearest date with color-coded countdown badges (`Today`, `Tomorrow`, `Xd`, or `Passed`).
- **Interactive streak flame** — A central animated SVG flame shows your consecutive study days across three states: cold (`0` days), waiting (active streak, today pending), and lit (daily goal completed).
- **Celebration effects & animations** — Completing your daily goal triggers a smooth flame ignition sequence with a shockwave, rising embers, and a warm canvas confetti burst. Checking off a subject card gives a playful wiggle and animated checkmark.
- **Midnight rollover & countdown timer** — A live hours-and-minutes timer counts down to `00:00` local time. At midnight, the app automatically refreshes the day and resets the streak to `0` if the previous day's goal was missed.
- **7-day activity strip** — Compact weekly dots right below the countdown show your recent consistency at a glance.
- **Accidental uncheck protection** — Unchecking a completed subject opens a confirmation dialog and warns you if removing the checkmark would put out today's flame and lower your streak.
- **Dedicated Settings tab**:
  - **Daily goal slider** — Choose from `1` up to the number of active (upcoming/today) exams.
  - **Dark & Light themes** — Switch seamlessly between a warm dark theme and a clean light theme.
  - **Bilingual interface** — Full **English** and **Ukrainian** (`Українська`) localization for UI, dates, countdowns, dialogs, and desktop notifications.
  - **Procedural sound effects** — Toggle offline Web Audio API feedback for clicks, checkmarks, saves, and flame ignition (no external audio files required).
  - **Desktop reminders** — Native OS notifications via `tauri-plugin-notification` with a configurable frequency slider from **30 minutes to 12 hours** and a **Test** button. Reminders only fire while active exams remain and today's goal is incomplete.
- **Export & Import for classmates** — Share your exam schedule as a clean JSON file (`name` and `date` only — your personal streak, checks, and settings are never exported). Importing validates dates and safely merges new exams while skipping duplicates.
- **First-launch spotlight tutorial** — A 5-step guided tour introduces the main controls on first open and can be replayed anytime from **Settings → Tutorial**.

## Tech Stack

- **Desktop shell:** [Tauri v2](https://v2.tauri.app/)
- **Backend:** Rust (`edition = "2024"`) with `serde` & `serde_json` for atomic local JSON persistence
- **Tauri plugins:**
  - `tauri-plugin-notification` — native desktop notifications
  - `tauri-plugin-dialog` — native Save/Open file dialogs
  - `tauri-plugin-opener` — standard opener support
- **Frontend:** Vanilla HTML, CSS, and JavaScript (no bundler or npm runtime required)
- **Audio & effects:** Web Audio API + HTML5 `<canvas>` confetti

## Project Structure

```text
ExamStreak/
├── src/                      # Frontend served directly by Tauri
│   ├── index.html            # Main layout, settings view, modals, tutorial overlay
│   ├── styles.css            # Dark/light themes, flame & card animations, UI styles
│   └── main.js               # Streak logic, i18n, sounds, confetti, timers, tour
└── src-tauri/                # Rust backend & Tauri configuration
    ├── src/
    │   ├── main.rs           # Entry point
    │   └── lib.rs            # Commands: load/save data, notifications, file dialogs + tests
    ├── capabilities/
    │   └── default.json      # Tauri v2 permissions
    ├── icons/                # Cross-platform app icons (.ico, .icns, PNGs)
    ├── Cargo.toml            # Rust dependencies & release optimization profile
    └── tauri.conf.json       # Window, metadata, and bundle configuration
```

## Exam List Export Format

Exported files contain only exam titles and dates (`YYYY-MM-DD`):

```json
{
  "app": "ExamStreak",
  "version": 1,
  "exportedAt": "2026-12-27T12:21:00.000Z",
  "exams": [
    { "name": "Mathematics", "date": "2027-01-15" },
    { "name": "Physics", "date": "2027-01-20" }
  ]
}
```

When importing, a plain JSON array (`[{ "name": "...", "date": "YYYY-MM-DD" }]`) is also accepted.

## Data Storage

All progress and settings are stored locally on your machine in `examstreak_data.json` inside the OS app data directory (`app_data_dir()`):

- **Windows:** `%APPDATA%\com.logis.examstreak\examstreak_data.json`
- **macOS:** `~/Library/Application Support/com.logis.examstreak/examstreak_data.json`
- **Linux:** `~/.local/share/com.logis.examstreak/examstreak_data.json`

## Getting Started

### Prerequisites

- [Rust](https://www.rust-lang.org/tools/install) (stable)
- Tauri CLI:
  ```bash
  cargo install tauri-cli --version "^2"
  ```
- Platform prerequisites from the [Tauri v2 guide](https://v2.tauri.app/start/prerequisites/):
  - **Windows:** Microsoft C++ Build Tools & WebView2 (pre-installed on Windows 10/11)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)

### Run in Development

```bash
cargo tauri dev
```

### Run Backend Tests

```bash
cd src-tauri
cargo test
```

### Build Release Bundles

```bash
cargo tauri build
```

Release artifacts are generated under `src-tauri/target/release/bundle/`:
- **Windows:** NSIS installer (`*-setup.exe`), MSI installer (`*.msi`), and standalone `examstreak.exe`
- **macOS:** App bundle (`*.app`) and disk image (`*.dmg`) *(must be built on macOS)*

> **Note on unsigned builds:** Because release builds are not code-signed, Windows SmartScreen or macOS Gatekeeper may show a warning on first launch. On Windows, choose **More info → Run anyway**. On macOS, open **System Settings → Privacy & Security → Open Anyway**.
