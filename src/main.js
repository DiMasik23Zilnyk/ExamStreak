const tauriCore = window.__TAURI__?.core;
const STORAGE_KEY = "examstreak_fallback_data";

const MONTHS = {
  uk: [
    "січ.",
    "лют.",
    "бер.",
    "квіт.",
    "трав.",
    "черв.",
    "лип.",
    "серп.",
    "вер.",
    "жовт.",
    "лист.",
    "груд.",
  ],
  en: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
};

const WEEKDAYS = {
  uk: ["Нд", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

const DEFAULT_SETTINGS = {
  language: "uk",
  soundEnabled: true,
  notificationsEnabled: false,
  notificationIntervalMinutes: 120,
  theme: "dark",
  onboardingCompleted: false,
};

let state = {
  exams: [],
  dailyGoal: 1,
  dailyChecks: {},
  completedDates: [],
  settings: { ...DEFAULT_SETTINGS },
};

let currentTodayKey = getLocalDateKey(new Date());
let activeTab = "home";
let editingExamId = null;
let pendingUncheckExamId = null;
let saveQueue = Promise.resolve();
let toastTimer = null;
let midnightTimer = null;
let countdownTimer = null;
let notifTimer = null;
let audioCtx = null;
let confettiRaf = null;
let confettiParticles = [];
let pendingCardAnimation = null; // { id: string, cls: "is-wiggling" | "is-unchecking" }
let shouldCelebrateIgnition = false;
let tourActive = false;
let tourStepIndex = 0;

const els = {};

// ---------------------------------------------------------------------------
// Localization
// ---------------------------------------------------------------------------

function lang() {
  return state.settings.language === "en" ? "en" : "uk";
}

function pluralUk(n, one, few, many) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

const I18N = {
  uk: {
    addExamTitle: "Додати екзамен",
    myExams: "Мої екзамени",
    examListAria: "Список екзаменів",
    sidebarEmptyHtml: "Поки що немає екзаменів.<br />Натисніть <strong>+</strong>, щоб додати.",
    navHome: "Вогник",
    navSettings: "Налаштування",
    streakUnit: (n) => pluralUk(n, "день", "дні", "днів"),
    statusNoExams: "Додайте перший екзамен, щоб почати серію",
    statusDone: "Ціль на сьогодні виконано! Вогник горить.",
    statusRemaining: (n) =>
      `Ще ${n} ${pluralUk(n, "предмет", "предмети", "предметів")}, щоб запалити вогник сьогодні`,
    countdownLabel: "До кінця дня:",
    countdownFormat: (h, m) => `${h} год ${String(m).padStart(2, "0")} хв`,
    subjectsTitle: "Сьогоднішня підготовка",
    mainEmptyTitle: "Ще немає активних екзаменів",
    mainEmptyDesc:
      "Додайте предмети та дати екзаменів у боковій панелі, щоб щодня відмічати підготовку та підтримувати вогник.",
    mainEmptyBtn: "+ Додати екзамен",
    badgePast: "Минув",
    badgeToday: "Сьогодні",
    badgeTomorrow: "Завтра",
    badgeDays: (n) => `${n} дн.`,
    subToday: "Екзамен сьогодні",
    subTomorrow: "Екзамен завтра",
    subDays: (n) => `Залишилось ${n} ${pluralUk(n, "день", "дні", "днів")}`,
    itemEditHint: "Натисніть, щоб змінити або видалити",
    settingsTitle: "Налаштування",
    settingsSubtitle: "Персоналізуйте підготовку, звук, тему та нагадування.",
    goalTitle: "Щоденна ціль",
    goalDesc: "До скількох екзаменів ви хочете готуватися кожного дня.",
    goalNone: "Немає екзаменів",
    goalValue: (n) => {
      const abs = Math.abs(n) % 100;
      const last = abs % 10;
      const word = last === 1 && abs !== 11 ? "екзамену" : "екзаменів";
      return `До ${n} ${word} на день`;
    },
    themeTitle: "Тема оформлення",
    themeDesc: "Оберіть темну або світлу тему інтерфейсу.",
    themeDark: "Темна",
    themeLight: "Світла",
    langTitle: "Мова",
    langDesc: "Мова інтерфейсу та сповіщень на робочий стіл.",
    soundTitle: "Звукові ефекти",
    soundDesc: "Звуки натискання кнопок, відміток і запалення вогника.",
    notifTitle: "Сповіщення",
    notifDesc: "Нагадувати на робочий стіл готуватися до екзаменів, поки ціль не виконано.",
    notifTest: "Тест",
    notifFreqLabel: "Частота нагадувань",
    notifMin: "30 хв",
    notifMax: "12 год",
    notifInterval: (mins) => {
      if (mins < 60) return `Кожні ${mins} хв`;
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      if (m === 0) return `Кожні ${h} год`;
      return `Кожні ${h} год ${m} хв`;
    },
    notifReminderTitle: "ExamStreak — час готуватися!",
    notifReminderBody: (remaining, nextExam, diff) => {
      const remText = `Ще ${remaining} ${pluralUk(remaining, "предмет", "предмети", "предметів")} до запалення вогника сьогодні.`;
      if (!nextExam) return remText;
      const when =
        diff === 0
          ? "сьогодні"
          : diff === 1
          ? "завтра"
          : `через ${diff} ${pluralUk(diff, "день", "дні", "днів")}`;
      return `${remText} Найближчий екзамен: ${nextExam.name} (${when}).`;
    },
    notifTestTitle: "ExamStreak",
    notifTestBody: "Сповіщення на робочий стіл працюють!",
    notifSent: "Тестове сповіщення надіслано",
    notifError: "Не вдалося надіслати сповіщення",
    modalNewTitle: "Новий екзамен",
    modalEditTitle: "Редагувати екзамен",
    fieldName: "Назва предмета",
    fieldNamePlaceholder: "Наприклад, Математика",
    fieldDate: "Дата екзамену",
    btnDelete: "Видалити",
    btnCancel: "Скасувати",
    btnAdd: "Додати",
    btnSave: "Зберегти",
    errName: "Введіть назву предмета.",
    errDate: "Оберіть дату екзамену.",
    toastLoadErr: "Не вдалося завантажити збережені дані",
    toastSaveErr: "Помилка збереження даних",
    toastStreakReset: "Настав новий день — серію скинуто до 0",
    weekStripAria: "Активність за останні 7 днів",
    uncheckTitle: "Зняти відмітку?",
    uncheckMessage: (name) =>
      `Ви впевнені, що хочете прибрати «${name}» із виконаних на сьогодні?`,
    uncheckWarning: "Увага: це погасить вогник на сьогодні та зменшить серію.",
    uncheckKeep: "Залишити",
    uncheckConfirm: "Зняти відмітку",
    shareTitle: "Список екзаменів",
    shareDesc: "Поділіться розкладом екзаменів із одногрупниками (без особистої серії).",
    exportBtn: "Експорт",
    importBtn: "Імпорт",
    exportEmpty: "Немає екзаменів для експорту",
    exportSuccess: (n) =>
      `Експортовано ${n} ${pluralUk(n, "екзамен", "екзамени", "екзаменів")}`,
    exportError: "Не вдалося експортувати список",
    importSuccess: (added, skipped) => {
      if (added === 0) return "Усі екзамени з файлу вже є у списку";
      const base = `Імпортовано ${added} ${pluralUk(added, "екзамен", "екзамени", "екзаменів")}`;
      return skipped > 0 ? `${base} (пропущено дублікатів: ${skipped})` : base;
    },
    importInvalid: "Некоректний файл зі списком екзаменів",
    importEmpty: "У файлі немає коректних екзаменів",
    importError: "Не вдалося імпортувати файл",
    tourSettingTitle: "Туторіал",
    tourSettingDesc: "Коротка інтерактивна екскурсія по головних елементах програми.",
    tourReplayBtn: "Показати",
    tourSkip: "Пропустити",
    tourPrev: "Назад",
    tourNext: "Далі",
    tourDone: "Почати!",
    tourSteps: [
      {
        selector: "#add-exam-btn",
        placement: "right",
        padding: 8,
        title: "Додайте свої екзамени",
        desc: "Натисніть «+», щоб додати предмет і дату екзамену. У боковій панелі завжди видно, скільки днів залишилося.",
      },
      {
        selector: "#flame-stage",
        placement: "right",
        padding: 6,
        title: "Ваш вогник серії",
        desc: "Тут відображається кількість днів підготовки поспіль. Коли виконаєте ціль на день — вогник красиво спалахне з конфеті!",
      },
      {
        selector: "#day-progress-group",
        placement: "right",
        padding: 8,
        title: "Час до опівночі та тиждень",
        desc: "Таймер показує, скільки лишилося до 00:00, а кружечки — останні 7 днів. Якщо не закрити мінімум до півночі, серія скинеться до 0.",
      },
      {
        selector: ".subjects-section",
        placement: "top",
        padding: 10,
        title: "Відмічайте підготовку",
        desc: "Розв'язали завдання з предмета — відмічайте картку! Щоб випадково не зняти галочку, з'явиться вікно підтвердження.",
      },
      {
        selector: "#nav-settings-btn",
        placement: "top",
        padding: 6,
        title: "Налаштування та обмін",
        desc: "Тут можна змінити щоденну ціль, тему (темна/світла), мову, звуки, сповіщення на робочий стіл та експортувати список екзаменів для одногрупників.",
      },
    ],
  },
  en: {
    addExamTitle: "Add exam",
    myExams: "My exams",
    examListAria: "Exam list",
    sidebarEmptyHtml: "No exams yet.<br />Click <strong>+</strong> to add one.",
    navHome: "Streak",
    navSettings: "Settings",
    streakUnit: (n) => (n === 1 ? "day" : "days"),
    statusNoExams: "Add your first exam to start a streak",
    statusDone: "Daily goal complete! Your flame is lit.",
    statusRemaining: (n) =>
      `${n} more ${n === 1 ? "subject" : "subjects"} to light today's flame`,
    countdownLabel: "Time left today:",
    countdownFormat: (h, m) => `${h}h ${String(m).padStart(2, "0")}m`,
    subjectsTitle: "Today's preparation",
    mainEmptyTitle: "No active exams yet",
    mainEmptyDesc:
      "Add your subjects and exam dates in the sidebar to check off daily study and keep your streak alive.",
    mainEmptyBtn: "+ Add exam",
    badgePast: "Passed",
    badgeToday: "Today",
    badgeTomorrow: "Tomorrow",
    badgeDays: (n) => `${n}d`,
    subToday: "Exam is today",
    subTomorrow: "Exam is tomorrow",
    subDays: (n) => `${n} ${n === 1 ? "day" : "days"} left`,
    itemEditHint: "Click to edit or delete",
    settingsTitle: "Settings",
    settingsSubtitle: "Customize your daily goal, sound, theme, and reminders.",
    goalTitle: "Daily goal",
    goalDesc: "How many exams you want to study for each day.",
    goalNone: "No exams",
    goalValue: (n) => `Up to ${n} ${n === 1 ? "exam" : "exams"} / day`,
    themeTitle: "Appearance",
    themeDesc: "Switch between dark and light theme.",
    themeDark: "Dark",
    themeLight: "Light",
    langTitle: "Language",
    langDesc: "Interface and desktop notification language.",
    soundTitle: "Sound effects",
    soundDesc: "Audio feedback for clicks, checkmarks, and lighting the flame.",
    notifTitle: "Notifications",
    notifDesc: "Send desktop reminders while today's goal is still incomplete.",
    notifTest: "Test",
    notifFreqLabel: "Reminder frequency",
    notifMin: "30m",
    notifMax: "12h",
    notifInterval: (mins) => {
      if (mins < 60) return `Every ${mins}m`;
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      if (m === 0) return `Every ${h}h`;
      return `Every ${h}h ${m}m`;
    },
    notifReminderTitle: "ExamStreak — time to study!",
    notifReminderBody: (remaining, nextExam, diff) => {
      const remText = `${remaining} more ${remaining === 1 ? "subject" : "subjects"} to light today's flame.`;
      if (!nextExam) return remText;
      const when =
        diff === 0 ? "today" : diff === 1 ? "tomorrow" : `in ${diff} days`;
      return `${remText} Next exam: ${nextExam.name} (${when}).`;
    },
    notifTestTitle: "ExamStreak",
    notifTestBody: "Desktop notifications are working!",
    notifSent: "Test notification sent",
    notifError: "Failed to send notification",
    modalNewTitle: "New exam",
    modalEditTitle: "Edit exam",
    fieldName: "Subject name",
    fieldNamePlaceholder: "e.g., Mathematics",
    fieldDate: "Exam date",
    btnDelete: "Delete",
    btnCancel: "Cancel",
    btnAdd: "Add",
    btnSave: "Save",
    errName: "Please enter a subject name.",
    errDate: "Please pick an exam date.",
    toastLoadErr: "Failed to load saved data",
    toastSaveErr: "Failed to save data",
    toastStreakReset: "New day — streak reset to 0",
    weekStripAria: "Last 7 days activity",
    uncheckTitle: "Remove checkmark?",
    uncheckMessage: (name) =>
      `Are you sure you want to unmark "${name}" from today's progress?`,
    uncheckWarning: "Heads up: this will put out today's flame and lower your streak.",
    uncheckKeep: "Keep it",
    uncheckConfirm: "Unmark",
    shareTitle: "Exam list",
    shareDesc: "Share your exam schedule with classmates (without your personal streak).",
    exportBtn: "Export",
    importBtn: "Import",
    exportEmpty: "No exams to export",
    exportSuccess: (n) => `Exported ${n} ${n === 1 ? "exam" : "exams"}`,
    exportError: "Failed to export exam list",
    importSuccess: (added, skipped) => {
      if (added === 0) return "All exams from the file are already in your list";
      const base = `Imported ${added} ${added === 1 ? "exam" : "exams"}`;
      return skipped > 0 ? `${base} (${skipped} skipped)` : base;
    },
    importInvalid: "Invalid exam list file",
    importEmpty: "No valid exams found in the file",
    importError: "Failed to import file",
    tourSettingTitle: "Tutorial",
    tourSettingDesc: "A quick interactive walkthrough of the main controls.",
    tourReplayBtn: "Show",
    tourSkip: "Skip",
    tourPrev: "Back",
    tourNext: "Next",
    tourDone: "Let's go!",
    tourSteps: [
      {
        selector: "#add-exam-btn",
        placement: "right",
        padding: 8,
        title: "Add your exams",
        desc: "Click \"+\" to add a subject and exam date. The sidebar always shows how many days are left.",
      },
      {
        selector: "#flame-stage",
        placement: "right",
        padding: 6,
        title: "Your streak flame",
        desc: "Shows your consecutive study days. Reach your daily goal and the flame lights up with confetti!",
      },
      {
        selector: "#day-progress-group",
        placement: "right",
        padding: 8,
        title: "Daily countdown & week",
        desc: "The timer counts down to midnight, and the dots track your last 7 days. Miss the goal before 00:00 and the streak resets to 0.",
      },
      {
        selector: ".subjects-section",
        placement: "top",
        padding: 10,
        title: "Check off your progress",
        desc: "Finished studying a subject? Check its card! Unchecking always asks for confirmation so you never lose progress by accident.",
      },
      {
        selector: "#nav-settings-btn",
        placement: "top",
        padding: 6,
        title: "Settings & sharing",
        desc: "Adjust your daily goal, theme (dark/light), language, sounds, desktop reminders, and export/import your exam list for classmates.",
      },
    ],
  },
};

function t() {
  return I18N[lang()];
}

// ---------------------------------------------------------------------------
// Date Helpers
// ---------------------------------------------------------------------------

function getLocalDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return { y, m, d };
}

function toUtcDayNumber(dateKey) {
  const { y, m, d } = parseDateKey(dateKey);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function addDaysToKey(dateKey, delta) {
  const { y, m, d } = parseDateKey(dateKey);
  return getLocalDateKey(new Date(y, m - 1, d + delta));
}

function daysUntil(examDateKey, todayKey) {
  return toUtcDayNumber(examDateKey) - toUtcDayNumber(todayKey);
}

function getMsUntilMidnight(now = new Date()) {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

function formatDate(dateKey) {
  const { y, m, d } = parseDateKey(dateKey);
  const currentYear = parseDateKey(currentTodayKey).y;
  const base = `${d} ${MONTHS[lang()][m - 1]}`;
  return y === currentYear ? base : `${base} ${y}`;
}

function formatDaysBadge(diff) {
  const tr = t();
  if (diff < 0) return { text: tr.badgePast, cls: "past" };
  if (diff === 0) return { text: tr.badgeToday, cls: "urgent" };
  if (diff === 1) return { text: tr.badgeTomorrow, cls: "urgent" };
  return {
    text: tr.badgeDays(diff),
    cls: diff <= 3 ? "urgent" : diff <= 7 ? "soon" : "",
  };
}

function formatDaysSub(diff) {
  const tr = t();
  if (diff === 0) return tr.subToday;
  if (diff === 1) return tr.subTomorrow;
  return tr.subDays(diff);
}

function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `exam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Sound Effects (Web Audio API)
// ---------------------------------------------------------------------------

function ensureAudioContext() {
  if (!state.settings.soundEnabled) return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, { freq, endFreq, startOffset = 0, duration = 0.08, gain = 0.08, type = "sine" }) {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  }

  vol.gain.setValueAtTime(0.0001, start);
  vol.gain.linearRampToValueAtTime(gain, start + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playClick() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 520, endFreq: 380, duration: 0.055, gain: 0.06, type: "triangle" });
}

function playCheck(checked) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (checked) {
    playTone(ctx, { freq: 440, endFreq: 660, duration: 0.09, gain: 0.08, type: "triangle" });
    playTone(ctx, { freq: 660, startOffset: 0.055, duration: 0.14, gain: 0.07, type: "sine" });
  } else {
    playTone(ctx, { freq: 360, endFreq: 250, duration: 0.09, gain: 0.05, type: "sine" });
  }
}

function playFlameIgnite() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    playTone(ctx, {
      freq,
      startOffset: i * 0.065,
      duration: 0.36,
      gain: i === notes.length - 1 ? 0.09 : 0.065,
      type: "triangle",
    });
  });

  const bufferSize = Math.floor(ctx.sampleRate * 0.28);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(600, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2100, ctx.currentTime + 0.24);
  filter.Q.value = 1.4;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  noiseGain.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 0.05);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start();
}

function playSave() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 587.33, startOffset: 0, duration: 0.12, gain: 0.06, type: "sine" });
  playTone(ctx, { freq: 880, startOffset: 0.07, duration: 0.18, gain: 0.06, type: "sine" });
}

// ---------------------------------------------------------------------------
// Confetti & Ignition Effects
// ---------------------------------------------------------------------------

const CONFETTI_COLORS = [
  "#ff6b1a",
  "#ff9f2e",
  "#ffd166",
  "#ff4d4d",
  "#fff3b0",
  "#ff8fab",
  "#ffa62b",
  "#ffe5d9",
];

function launchConfetti(originEl) {
  const canvas = els.confettiCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let ox = w / 2;
  let oy = h * 0.28;
  if (originEl && activeTab === "home") {
    const rect = originEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      ox = rect.left + rect.width / 2;
      oy = rect.top + rect.height * 0.48;
    }
  }

  const count = 90;
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = 5.5 + Math.random() * 9.5;
    const shapeRoll = Math.random();
    confettiParticles.push({
      x: ox + (Math.random() - 0.5) * 32,
      y: oy + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 2.2,
      vy: Math.sin(angle) * speed - Math.random() * 2.4,
      size: 5 + Math.random() * 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.28,
      gravity: 0.22 + Math.random() * 0.1,
      drag: 0.985,
      alpha: 1,
      decay: 0.008 + Math.random() * 0.008,
      shape: shapeRoll < 0.58 ? "rect" : shapeRoll < 0.85 ? "circle" : "diamond",
      tilt: Math.random() * Math.PI * 2,
      tiltSpeed: 0.08 + Math.random() * 0.12,
    });
  }

  if (confettiRaf) return;

  const step = () => {
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    ctx.clearRect(0, 0, cw, ch);

    confettiParticles = confettiParticles.filter((p) => {
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vRot;
      p.tilt += p.tiltSpeed;
      p.alpha -= p.decay;

      if (p.alpha <= 0.02 || p.y > ch + 40) return false;

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      const scaleY = 0.45 + 0.55 * Math.abs(Math.cos(p.tilt));
      if (p.shape === "rect") {
        ctx.fillRect(-p.size / 2, (-p.size * scaleY) / 2, p.size, p.size * 0.62 * scaleY);
      } else if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = p.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
      return true;
    });

    if (confettiParticles.length > 0) {
      confettiRaf = requestAnimationFrame(step);
    } else {
      ctx.clearRect(0, 0, cw, ch);
      confettiRaf = null;
    }
  };

  confettiRaf = requestAnimationFrame(step);
}

function triggerFlameIgnition() {
  if (els.flameStage && activeTab === "home") {
    els.flameStage.classList.remove("is-igniting");
    void els.flameStage.offsetWidth;
    els.flameStage.classList.add("is-igniting");
    setTimeout(() => {
      els.flameStage.classList.remove("is-igniting");
    }, 900);
  }
  launchConfetti(els.flameStage);
}

function renderWeekStrip() {
  if (!els.weekStrip) return;
  const completedSet = new Set(state.completedDates);
  const days = WEEKDAYS[lang()];
  els.weekStrip.setAttribute("aria-label", t().weekStripAria);
  els.weekStrip.innerHTML = "";

  for (let offset = -6; offset <= 0; offset++) {
    const key = addDaysToKey(currentTodayKey, offset);
    const { y, m, d } = parseDateKey(key);
    const dt = new Date(y, m - 1, d);
    const isDone = completedSet.has(key);
    const isToday = offset === 0;

    const col = document.createElement("div");
    col.className = `week-day${isDone ? " is-done" : ""}${isToday ? " is-today" : ""}`;

    const dot = document.createElement("div");
    dot.className = "week-dot";
    if (isDone) {
      dot.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 2c.5 3.2-1.2 5-1.2 5 2-1.1 3-3 3.2-4.2C16.8 5.2 19 8.7 19 12.6A7 7 0 0 1 5 12.6c0-3.3 1.9-6.2 4.3-8.1-.1 1.6.5 3 1.5 3.7C10.5 6 11 3.7 12 2Z"/></svg>`;
    }

    const lbl = document.createElement("span");
    lbl.className = "week-label";
    lbl.textContent = days[dt.getDay()];

    col.append(dot, lbl);
    els.weekStrip.appendChild(col);
  }
}

// ---------------------------------------------------------------------------
// Toast & Notifications
// ---------------------------------------------------------------------------

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2800);
}

async function dispatchDesktopNotification(title, body) {
  if (tauriCore?.invoke) {
    await tauriCore.invoke("send_notification", { title, body });
    return;
  }
  if (typeof Notification !== "undefined") {
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
    if (Notification.permission === "granted") {
      new Notification(title, { body });
      return;
    }
  }
  throw new Error("Notification API unavailable");
}

function restartNotificationScheduler() {
  clearTimeout(notifTimer);
  notifTimer = null;

  if (!state.settings.notificationsEnabled) return;

  const intervalMin = Math.max(
    30,
    Math.min(720, Number(state.settings.notificationIntervalMinutes) || 120)
  );
  const intervalMs = intervalMin * 60_000;

  notifTimer = setTimeout(async () => {
    await maybeSendScheduledReminder();
    restartNotificationScheduler();
  }, intervalMs);
}

async function maybeSendScheduledReminder() {
  if (!state.settings.notificationsEnabled) return;

  const todayKey = getLocalDateKey(new Date());
  const { activeExams, goal, checkedIds, isDoneToday } =
    syncTodayCompletion(todayKey);

  if (activeExams.length === 0 || isDoneToday) return;

  const remaining = Math.max(1, goal - checkedIds.length);
  const nextExam = activeExams[0];
  const diff = daysUntil(nextExam.date, todayKey);
  const tr = t();

  try {
    await dispatchDesktopNotification(
      tr.notifReminderTitle,
      tr.notifReminderBody(remaining, nextExam, diff)
    );
  } catch (err) {
    console.error("Scheduled notification failed:", err);
  }
}

async function handleTestNotification() {
  playClick();
  const tr = t();
  try {
    await dispatchDesktopNotification(tr.notifTestTitle, tr.notifTestBody);
    showToast(tr.notifSent);
  } catch (err) {
    console.error("Test notification failed:", err);
    showToast(tr.notifError);
  }
}

// ---------------------------------------------------------------------------
// Export / Import Exam List
// ---------------------------------------------------------------------------

function isValidDateKey(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const { y, m, d } = parseDateKey(dateStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(y, m - 1, d);
  return (
    check.getFullYear() === y &&
    check.getMonth() === m - 1 &&
    check.getDate() === d
  );
}

function buildExportPayload() {
  return {
    app: "ExamStreak",
    version: 1,
    exportedAt: new Date().toISOString(),
    exams: getSortedExams(currentTodayKey).map((e) => ({
      name: e.name,
      date: e.date,
    })),
  };
}

function parseImportedExams(rawText) {
  const parsed = JSON.parse(rawText);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.exams)
    ? parsed.exams
    : null;

  if (!rawList) {
    throw new Error("INVALID_FORMAT");
  }

  const valid = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 60) : "";
    const date = typeof item.date === "string" ? item.date.trim() : "";
    if (!name || !isValidDateKey(date)) continue;
    valid.push({ name, date });
  }
  return valid;
}

function mergeImportedExams(incoming) {
  const existingKeys = new Set(
    state.exams.map((e) => `${e.name.trim().toLowerCase()}|${e.date}`)
  );

  let added = 0;
  let skipped = 0;

  for (const item of incoming) {
    const key = `${item.name.toLowerCase()}|${item.date}`;
    if (existingKeys.has(key)) {
      skipped += 1;
      continue;
    }
    existingKeys.add(key);
    state.exams.push({ id: generateId(), name: item.name, date: item.date });
    added += 1;
  }

  return { added, skipped };
}

function downloadJsonFallback(filename, content) {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pickJsonFallback() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => resolve(null);
      reader.readAsText(file, "utf-8");
    });
    input.click();
  });
}

async function handleExportExams() {
  playClick();
  const tr = t();

  if (state.exams.length === 0) {
    showToast(tr.exportEmpty);
    return;
  }

  const payload = buildExportPayload();
  const content = JSON.stringify(payload, null, 2);
  const defaultName = `examstreak-exams-${currentTodayKey}.json`;

  try {
    let saved = true;
    if (tauriCore?.invoke) {
      saved = await tauriCore.invoke("export_text_file", {
        defaultName,
        content,
      });
    } else {
      downloadJsonFallback(defaultName, content);
    }

    if (saved) {
      playSave();
      showToast(tr.exportSuccess(payload.exams.length));
    }
  } catch (err) {
    console.error("Export failed:", err);
    showToast(tr.exportError);
  }
}

async function handleImportExams() {
  playClick();
  const tr = t();

  let rawText = null;
  try {
    if (tauriCore?.invoke) {
      rawText = await tauriCore.invoke("import_text_file");
    } else {
      rawText = await pickJsonFallback();
    }
  } catch (err) {
    console.error("Import read failed:", err);
    showToast(tr.importError);
    return;
  }

  if (rawText === null) return;

  let incoming;
  try {
    incoming = parseImportedExams(rawText);
  } catch {
    showToast(tr.importInvalid);
    return;
  }

  if (incoming.length === 0) {
    showToast(tr.importEmpty);
    return;
  }

  const { added, skipped } = mergeImportedExams(incoming);

  if (added > 0) {
    const activeCount = getActiveExams(currentTodayKey).length;
    if (activeCount > 0) {
      state.dailyGoal = Math.max(1, Math.min(state.dailyGoal, activeCount));
    }
    syncTodayCompletion(currentTodayKey);
    persistState();
    playSave();
    render();
  }

  showToast(tr.importSuccess(added, skipped));
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function normalizeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const interval = Number(src.notificationIntervalMinutes);
  return {
    language: src.language === "en" ? "en" : "uk",
    soundEnabled:
      typeof src.soundEnabled === "boolean"
        ? src.soundEnabled
        : DEFAULT_SETTINGS.soundEnabled,
    notificationsEnabled:
      typeof src.notificationsEnabled === "boolean"
        ? src.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
    notificationIntervalMinutes:
      Number.isFinite(interval) && interval >= 30 && interval <= 720
        ? Math.round(interval / 30) * 30
        : DEFAULT_SETTINGS.notificationIntervalMinutes,
    theme: src.theme === "light" ? "light" : "dark",
    onboardingCompleted: Boolean(src.onboardingCompleted),
  };
}

async function loadState() {
  try {
    let loaded = null;
    if (tauriCore?.invoke) {
      loaded = await tauriCore.invoke("load_app_data");
    } else {
      const raw = localStorage.getItem(STORAGE_KEY);
      loaded = raw ? JSON.parse(raw) : null;
    }

    if (loaded && typeof loaded === "object") {
      state = {
        exams: Array.isArray(loaded.exams) ? loaded.exams : [],
        dailyGoal:
          Number.isInteger(loaded.dailyGoal) && loaded.dailyGoal >= 1
            ? loaded.dailyGoal
            : 1,
        dailyChecks:
          loaded.dailyChecks && typeof loaded.dailyChecks === "object"
            ? loaded.dailyChecks
            : {},
        completedDates: Array.isArray(loaded.completedDates)
          ? [...new Set(loaded.completedDates)]
          : [],
        settings: normalizeSettings(loaded.settings),
      };
    }
  } catch (err) {
    console.error("Load failed:", err);
    showToast(t().toastLoadErr);
  }
}

function persistState() {
  const snapshot = JSON.parse(JSON.stringify(state));
  saveQueue = saveQueue
    .then(async () => {
      if (tauriCore?.invoke) {
        await tauriCore.invoke("save_app_data", { data: snapshot });
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      }
    })
    .catch((err) => {
      console.error("Save failed:", err);
      showToast(t().toastSaveErr);
    });
}

// ---------------------------------------------------------------------------
// Interactive Spotlight Tutorial
// ---------------------------------------------------------------------------

function startTour(autoStart = false) {
  if (!autoStart) playClick();
  activeTab = "home";
  renderTabs();

  tourActive = true;
  tourStepIndex = 0;
  els.tourOverlay.classList.remove("hidden");
  renderTourStep();
}

function finishTour(silent = false) {
  if (!tourActive) return;
  if (!silent) playSave();
  tourActive = false;
  els.tourOverlay.classList.add("hidden");

  if (!state.settings.onboardingCompleted) {
    state.settings.onboardingCompleted = true;
    persistState();
  }
}

function skipTour() {
  playClick();
  finishTour(true);
}

function nextTourStep() {
  const steps = t().tourSteps;
  if (tourStepIndex >= steps.length - 1) {
    finishTour(false);
    return;
  }
  playClick();
  tourStepIndex += 1;
  renderTourStep();
}

function prevTourStep() {
  if (tourStepIndex <= 0) return;
  playClick();
  tourStepIndex -= 1;
  renderTourStep();
}

function positionTourElements(targetEl, step) {
  const pad = step.padding ?? 8;
  const rawRect = targetEl.getBoundingClientRect();
  const rect = {
    top: Math.max(6, rawRect.top - pad),
    left: Math.max(6, rawRect.left - pad),
    width: Math.min(window.innerWidth - 12, rawRect.width + pad * 2),
    height: Math.min(window.innerHeight - 12, rawRect.height + pad * 2),
  };
  rect.right = rect.left + rect.width;
  rect.bottom = rect.top + rect.height;

  els.tourSpotlight.style.top = `${rect.top}px`;
  els.tourSpotlight.style.left = `${rect.left}px`;
  els.tourSpotlight.style.width = `${rect.width}px`;
  els.tourSpotlight.style.height = `${rect.height}px`;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 14;
  const gap = 16;
  const tw = els.tourTooltip.offsetWidth || 316;
  const th = els.tourTooltip.offsetHeight || 176;

  let top = 0;
  let left = 0;

  const fitsRight = rect.right + gap + tw <= vw - margin;
  const fitsLeft = rect.left - gap - tw >= margin;
  const fitsBottom = rect.bottom + gap + th <= vh - margin;
  const fitsTop = rect.top - gap - th >= margin;

  let placement = step.placement || "bottom";
  if (placement === "right" && !fitsRight) {
    placement = fitsBottom ? "bottom" : fitsTop ? "top" : fitsLeft ? "left" : "bottom";
  } else if (placement === "top" && !fitsTop) {
    placement = fitsBottom ? "bottom" : fitsRight ? "right" : "left";
  } else if (placement === "bottom" && !fitsBottom) {
    placement = fitsTop ? "top" : fitsRight ? "right" : "left";
  }

  if (placement === "right") {
    left = rect.right + gap;
    top = rect.top + rect.height / 2 - th / 2;
  } else if (placement === "left") {
    left = rect.left - gap - tw;
    top = rect.top + rect.height / 2 - th / 2;
  } else if (placement === "top") {
    left = rect.left + rect.width / 2 - tw / 2;
    top = rect.top - gap - th;
  } else {
    left = rect.left + rect.width / 2 - tw / 2;
    top = rect.bottom + gap;
  }

  left = Math.max(margin, Math.min(vw - tw - margin, left));
  top = Math.max(margin, Math.min(vh - th - margin, top));

  els.tourTooltip.style.left = `${left}px`;
  els.tourTooltip.style.top = `${top}px`;
}

function renderTourStep() {
  if (!tourActive) return;
  const tr = t();
  const steps = tr.tourSteps;
  const step = steps[tourStepIndex];
  if (!step) {
    finishTour(true);
    return;
  }

  const targetEl = document.querySelector(step.selector);
  if (!targetEl) {
    nextTourStep();
    return;
  }

  targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

  els.tourStepBadge.textContent = `${tourStepIndex + 1} / ${steps.length}`;
  els.tourSkipBtn.textContent = tr.tourSkip;
  els.tourTitle.textContent = step.title;
  els.tourDesc.textContent = step.desc;
  els.tourPrevBtn.textContent = tr.tourPrev;
  els.tourPrevBtn.classList.toggle("hidden", tourStepIndex === 0);
  els.tourNextBtn.textContent =
    tourStepIndex === steps.length - 1 ? tr.tourDone : tr.tourNext;

  els.tourDots.innerHTML = "";
  steps.forEach((_, idx) => {
    const dot = document.createElement("span");
    dot.className = `tour-dot${idx === tourStepIndex ? " is-active" : ""}`;
    els.tourDots.appendChild(dot);
  });

  // Measure after text updates so tooltip height is exact
  requestAnimationFrame(() => positionTourElements(targetEl, step));
}

function handleTourResize() {
  if (!tourActive) return;
  const step = t().tourSteps[tourStepIndex];
  if (!step) return;
  const targetEl = document.querySelector(step.selector);
  if (targetEl) positionTourElements(targetEl, step);
}

// ---------------------------------------------------------------------------
// Domain Logic
// ---------------------------------------------------------------------------

function getSortedExams(todayKey) {
  const locale = lang() === "en" ? "en" : "uk";
  return [...state.exams].sort((a, b) => {
    const da = daysUntil(a.date, todayKey);
    const db = daysUntil(b.date, todayKey);
    const aPast = da < 0;
    const bPast = db < 0;
    if (aPast !== bPast) return aPast ? 1 : -1;
    if (!aPast) {
      if (da !== db) return da - db;
    } else {
      if (da !== db) return db - da;
    }
    return a.name.localeCompare(b.name, locale);
  });
}

function getActiveExams(todayKey) {
  return getSortedExams(todayKey).filter((e) => daysUntil(e.date, todayKey) >= 0);
}

function getEffectiveGoal(activeCount) {
  if (activeCount === 0) return 0;
  return Math.max(1, Math.min(state.dailyGoal, activeCount));
}

function getCheckedActiveIds(todayKey, activeExams) {
  const activeSet = new Set(activeExams.map((e) => e.id));
  const raw = Array.isArray(state.dailyChecks[todayKey])
    ? state.dailyChecks[todayKey]
    : [];
  return [...new Set(raw.filter((id) => activeSet.has(id)))];
}

function syncTodayCompletion(todayKey) {
  const activeExams = getActiveExams(todayKey);
  const goal = getEffectiveGoal(activeExams.length);
  const checkedIds = getCheckedActiveIds(todayKey, activeExams);

  const completedSet = new Set(state.completedDates);
  const isDoneToday = activeExams.length > 0 && checkedIds.length >= goal;

  if (isDoneToday) {
    completedSet.add(todayKey);
  } else {
    completedSet.delete(todayKey);
  }

  state.completedDates = [...completedSet].sort();
  return { activeExams, goal, checkedIds, isDoneToday };
}

function calculateStreak(completedDates, todayKey) {
  const set = new Set(completedDates);
  let cursor = set.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
  let count = 0;
  while (set.has(cursor)) {
    count += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  return count;
}

function updateSliderFill(slider, min, max, value, disabled) {
  if (disabled) {
    slider.style.background = "var(--track-bg)";
    return;
  }
  const pct = max === min ? 100 : ((value - min) / (max - min)) * 100;
  slider.style.background = `linear-gradient(to right, #ff7b1c 0%, #ffa62b ${pct}%, var(--track-bg) ${pct}%, var(--track-bg) 100%)`;
}

// ---------------------------------------------------------------------------
// Countdown & Exact Midnight Rollover
// ---------------------------------------------------------------------------

function updateCountdown() {
  const now = new Date();
  const newKey = getLocalDateKey(now);
  if (newKey !== currentTodayKey) {
    handleDayChange(newKey);
    return;
  }

  const msLeft = getMsUntilMidnight(now);
  const totalMinutes = Math.min(1440, Math.ceil(msLeft / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  els.countdownLabel.textContent = t().countdownLabel;
  els.countdownValue.textContent = t().countdownFormat(hours, minutes);
  els.countdownPill.classList.toggle("is-urgent", hours === 0);
}

function handleDayChange(newKey) {
  const prevStreak = calculateStreak(state.completedDates, currentTodayKey);
  currentTodayKey = newKey;
  syncTodayCompletion(currentTodayKey);
  const nextStreak = calculateStreak(state.completedDates, currentTodayKey);

  if (prevStreak > 0 && nextStreak === 0) {
    showToast(t().toastStreakReset);
  }

  render();
  scheduleMidnightRollover();
}

function scheduleMidnightRollover() {
  clearTimeout(midnightTimer);
  const ms = getMsUntilMidnight(new Date()) + 120;
  midnightTimer = setTimeout(() => {
    const newKey = getLocalDateKey(new Date());
    if (newKey !== currentTodayKey) {
      handleDayChange(newKey);
    } else {
      scheduleMidnightRollover();
    }
  }, ms);
}

function startClockTimers() {
  clearInterval(countdownTimer);
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 10_000);
  scheduleMidnightRollover();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function applyThemeAndLang() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.lang = lang();
}

function renderStaticText() {
  const tr = t();

  els.addExamBtn.title = tr.addExamTitle;
  els.addExamBtn.setAttribute("aria-label", tr.addExamTitle);
  els.sidebarLabel.textContent = tr.myExams;
  els.examList.setAttribute("aria-label", tr.examListAria);
  els.sidebarEmpty.innerHTML = tr.sidebarEmptyHtml;
  els.navHomeLabel.textContent = tr.navHome;
  els.navSettingsLabel.textContent = tr.navSettings;

  els.subjectsTitle.textContent = tr.subjectsTitle;
  els.mainEmptyTitle.textContent = tr.mainEmptyTitle;
  els.mainEmptyDesc.textContent = tr.mainEmptyDesc;
  els.emptyAddBtn.textContent = tr.mainEmptyBtn;

  els.settingsTitle.textContent = tr.settingsTitle;
  els.settingsSubtitle.textContent = tr.settingsSubtitle;
  els.settingGoalTitle.textContent = tr.goalTitle;
  els.settingGoalDesc.textContent = tr.goalDesc;
  els.settingThemeTitle.textContent = tr.themeTitle;
  els.settingThemeDesc.textContent = tr.themeDesc;
  els.themeDarkBtn.textContent = tr.themeDark;
  els.themeLightBtn.textContent = tr.themeLight;
  els.settingLangTitle.textContent = tr.langTitle;
  els.settingLangDesc.textContent = tr.langDesc;
  els.settingSoundTitle.textContent = tr.soundTitle;
  els.settingSoundDesc.textContent = tr.soundDesc;
  els.settingNotifTitle.textContent = tr.notifTitle;
  els.settingNotifDesc.textContent = tr.notifDesc;
  els.testNotifBtn.textContent = tr.notifTest;
  els.settingFreqLabel.textContent = tr.notifFreqLabel;
  els.notifMinLabel.textContent = tr.notifMin;
  els.notifMaxLabel.textContent = tr.notifMax;

  els.settingShareTitle.textContent = tr.shareTitle;
  els.settingShareDesc.textContent = tr.shareDesc;
  els.exportExamsLabel.textContent = tr.exportBtn;
  els.importExamsLabel.textContent = tr.importBtn;

  els.settingTourTitle.textContent = tr.tourSettingTitle;
  els.settingTourDesc.textContent = tr.tourSettingDesc;
  els.replayTourBtn.textContent = tr.tourReplayBtn;

  els.fieldNameLabel.textContent = tr.fieldName;
  els.examNameInput.placeholder = tr.fieldNamePlaceholder;
  els.fieldDateLabel.textContent = tr.fieldDate;
  els.deleteExamBtn.textContent = tr.btnDelete;
  els.cancelExamBtn.textContent = tr.btnCancel;
}

function renderTabs() {
  const isHome = activeTab === "home";
  els.homeView.classList.toggle("hidden", !isHome);
  els.settingsView.classList.toggle("hidden", isHome);
  els.navHomeBtn.classList.toggle("is-active", isHome);
  els.navSettingsBtn.classList.toggle("is-active", !isHome);
}

function render() {
  applyThemeAndLang();
  renderStaticText();
  renderTabs();

  const tr = t();
  currentTodayKey = getLocalDateKey(new Date());
  const { activeExams, goal, checkedIds, isDoneToday } =
    syncTodayCompletion(currentTodayKey);
  const streak = calculateStreak(state.completedDates, currentTodayKey);
  const checkedSet = new Set(checkedIds);

  // Flame & counter
  els.streakCount.textContent = String(streak);
  els.streakUnit.textContent = tr.streakUnit(streak);

  els.flameStage.classList.remove("state-cold", "state-waiting", "state-active");
  if (isDoneToday) {
    els.flameStage.classList.add("state-active");
  } else if (streak > 0) {
    els.flameStage.classList.add("state-waiting");
  } else {
    els.flameStage.classList.add("state-cold");
  }

  // Status text
  els.statusText.classList.toggle("is-done", isDoneToday);
  if (activeExams.length === 0) {
    els.statusText.textContent = tr.statusNoExams;
  } else if (isDoneToday) {
    els.statusText.textContent = tr.statusDone;
  } else {
    els.statusText.textContent = tr.statusRemaining(goal - checkedIds.length);
  }

  // Countdown & 7-day strip
  updateCountdown();
  renderWeekStrip();

  // Progress pill
  els.progressPill.textContent = `${checkedIds.length} / ${goal}`;
  els.progressPill.classList.toggle("is-done", isDoneToday);

  // Sidebar exams list
  const sortedExams = getSortedExams(currentTodayKey);
  els.examList.innerHTML = "";
  els.sidebarEmpty.classList.toggle("hidden", sortedExams.length > 0);

  for (const exam of sortedExams) {
    const diff = daysUntil(exam.date, currentTodayKey);
    const badge = formatDaysBadge(diff);

    const li = document.createElement("li");
    li.className = `exam-item${diff < 0 ? " is-past" : ""}`;
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    li.title = tr.itemEditHint;

    const info = document.createElement("div");
    info.className = "exam-item-info";

    const name = document.createElement("div");
    name.className = "exam-item-name";
    name.textContent = exam.name;

    const date = document.createElement("div");
    date.className = "exam-item-date";
    date.textContent = formatDate(exam.date);

    info.append(name, date);

    const badgeEl = document.createElement("span");
    badgeEl.className = `exam-item-badge${badge.cls ? ` ${badge.cls}` : ""}`;
    badgeEl.textContent = badge.text;

    li.append(info, badgeEl);
    li.addEventListener("click", () => {
      playClick();
      openModal(exam);
    });
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        playClick();
        openModal(exam);
      }
    });

    els.examList.appendChild(li);
  }

  // Subject cards grid
  els.subjectsGrid.innerHTML = "";
  els.mainEmpty.classList.toggle("hidden", activeExams.length > 0);
  els.subjectsGrid.classList.toggle("hidden", activeExams.length === 0);

  for (const exam of activeExams) {
    const isChecked = checkedSet.has(exam.id);
    const diff = daysUntil(exam.date, currentTodayKey);

    const label = document.createElement("label");
    label.className = `subject-card${isChecked ? " is-checked" : ""}`;
    label.dataset.examId = exam.id;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "subject-checkbox";
    checkbox.checked = isChecked;
    checkbox.addEventListener("change", () =>
      handleSubjectToggleRequest(exam, checkbox)
    );

    const boxVisual = document.createElement("span");
    boxVisual.className = "checkbox-visual";
    boxVisual.setAttribute("aria-hidden", "true");
    boxVisual.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>`;

    const meta = document.createElement("div");
    meta.className = "subject-meta";

    const name = document.createElement("div");
    name.className = "subject-name";
    name.textContent = exam.name;

    const sub = document.createElement("div");
    sub.className = "subject-sub";
    sub.textContent = formatDaysSub(diff);

    meta.append(name, sub);
    label.append(checkbox, boxVisual, meta);
    els.subjectsGrid.appendChild(label);
  }

  // Settings: Daily goal slider
  const maxGoal = activeExams.length;
  if (maxGoal === 0) {
    els.goalSection.classList.add("is-disabled");
    els.goalSlider.disabled = true;
    els.goalSlider.min = "1";
    els.goalSlider.max = "1";
    els.goalSlider.value = "1";
    els.sliderMin.textContent = "1";
    els.sliderMax.textContent = "1";
    els.goalValueText.textContent = tr.goalNone;
    updateSliderFill(els.goalSlider, 1, 1, 1, true);
  } else {
    els.goalSection.classList.remove("is-disabled");
    els.goalSlider.disabled = maxGoal === 1;
    els.goalSlider.min = "1";
    els.goalSlider.max = String(maxGoal);
    els.goalSlider.value = String(goal);
    els.sliderMin.textContent = "1";
    els.sliderMax.textContent = String(maxGoal);
    els.goalValueText.textContent = tr.goalValue(goal);
    updateSliderFill(els.goalSlider, 1, maxGoal, goal, false);
  }

  // Settings: Theme & Language segmented buttons
  els.themeDarkBtn.classList.toggle("is-active", state.settings.theme === "dark");
  els.themeLightBtn.classList.toggle("is-active", state.settings.theme === "light");
  els.langUkBtn.classList.toggle("is-active", lang() === "uk");
  els.langEnBtn.classList.toggle("is-active", lang() === "en");

  // Settings: Sounds
  els.soundToggle.checked = state.settings.soundEnabled;

  // Settings: Notifications
  const notifOn = state.settings.notificationsEnabled;
  const intervalMin = state.settings.notificationIntervalMinutes;
  els.notifToggle.checked = notifOn;
  els.notifFreqBlock.classList.toggle("is-disabled", !notifOn);
  els.notifIntervalSlider.disabled = !notifOn;
  els.notifIntervalSlider.value = String(intervalMin);
  els.notifFreqValue.textContent = tr.notifInterval(intervalMin);
  updateSliderFill(els.notifIntervalSlider, 30, 720, intervalMin, !notifOn);

  // Settings: Export button state
  els.exportExamsBtn.disabled = state.exams.length === 0;

  // Trigger queued micro-animations after DOM update
  if (pendingCardAnimation) {
    const { id, cls } = pendingCardAnimation;
    pendingCardAnimation = null;
    const card = [...els.subjectsGrid.children].find(
      (node) => node.dataset.examId === id
    );
    if (card) {
      card.classList.remove("is-wiggling", "is-unchecking");
      void card.offsetWidth;
      card.classList.add(cls);
      card.addEventListener(
        "animationend",
        () => card.classList.remove(cls),
        { once: true }
      );
    }
  }

  if (shouldCelebrateIgnition) {
    shouldCelebrateIgnition = false;
    requestAnimationFrame(() => triggerFlameIgnition());
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function setActiveTab(tab) {
  if (activeTab === tab) return;
  playClick();
  activeTab = tab;
  renderTabs();
}

function handleSubjectToggleRequest(exam, checkbox) {
  if (checkbox.checked) {
    applySubjectCheck(exam.id, true);
    return;
  }

  // Keep checked visually until user confirms removal
  checkbox.checked = true;
  playClick();
  openUncheckModal(exam);
}

function applySubjectCheck(examId, checked) {
  const wasDone = state.completedDates.includes(currentTodayKey);
  const existing = new Set(
    Array.isArray(state.dailyChecks[currentTodayKey])
      ? state.dailyChecks[currentTodayKey]
      : []
  );

  if (checked) {
    existing.add(examId);
  } else {
    existing.delete(examId);
  }

  state.dailyChecks[currentTodayKey] = [...existing];
  const { isDoneToday } = syncTodayCompletion(currentTodayKey);

  pendingCardAnimation = {
    id: examId,
    cls: checked ? "is-wiggling" : "is-unchecking",
  };

  if (!wasDone && isDoneToday) {
    shouldCelebrateIgnition = true;
    playFlameIgnite();
  } else {
    playCheck(checked);
  }

  persistState();
  render();
}

function openUncheckModal(exam) {
  const tr = t();
  pendingUncheckExamId = exam.id;

  const { goal, checkedIds, isDoneToday } = syncTodayCompletion(currentTodayKey);
  const wouldExtinguish = isDoneToday && checkedIds.length - 1 < goal;

  els.uncheckTitle.textContent = tr.uncheckTitle;
  els.uncheckMessage.textContent = tr.uncheckMessage(exam.name);
  els.uncheckCancelBtn.textContent = tr.uncheckKeep;
  els.uncheckConfirmBtn.textContent = tr.uncheckConfirm;

  els.uncheckWarning.textContent = tr.uncheckWarning;
  els.uncheckWarning.classList.toggle("hidden", !wouldExtinguish);

  els.uncheckModal.classList.remove("hidden");
  requestAnimationFrame(() => els.uncheckCancelBtn.focus());
}

function closeUncheckModal(silent = false) {
  if (!silent) playClick();
  els.uncheckModal.classList.add("hidden");
  pendingUncheckExamId = null;
}

function confirmUncheck() {
  if (!pendingUncheckExamId) return;
  const targetId = pendingUncheckExamId;
  closeUncheckModal(true);
  applySubjectCheck(targetId, false);
}

function handleGoalChange(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return;

  const wasDone = state.completedDates.includes(currentTodayKey);
  state.dailyGoal = parsed;
  const { isDoneToday } = syncTodayCompletion(currentTodayKey);

  if (!wasDone && isDoneToday) {
    shouldCelebrateIgnition = true;
    playFlameIgnite();
  }

  persistState();
  render();
}

function handleThemeChange(theme) {
  if (state.settings.theme === theme) return;
  state.settings.theme = theme;
  playClick();
  persistState();
  render();
}

function handleLanguageChange(newLang) {
  if (state.settings.language === newLang) return;
  state.settings.language = newLang;
  playClick();
  persistState();
  render();
}

function handleSoundToggle(enabled) {
  state.settings.soundEnabled = enabled;
  if (enabled) {
    playClick();
  }
  persistState();
}

function handleNotifToggle(enabled) {
  state.settings.notificationsEnabled = enabled;
  playClick();
  restartNotificationScheduler();
  persistState();
  render();
}

function handleNotifIntervalChange(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return;
  state.settings.notificationIntervalMinutes = Math.max(
    30,
    Math.min(720, Math.round(parsed / 30) * 30)
  );
  restartNotificationScheduler();
  persistState();
  render();
}

function openModal(exam = null) {
  const tr = t();
  editingExamId = exam ? exam.id : null;
  els.formError.classList.add("hidden");
  els.formError.textContent = "";

  if (exam) {
    els.modalTitle.textContent = tr.modalEditTitle;
    els.examNameInput.value = exam.name;
    els.examDateInput.value = exam.date;
    els.saveExamBtn.textContent = tr.btnSave;
    els.deleteExamBtn.classList.remove("hidden");
  } else {
    els.modalTitle.textContent = tr.modalNewTitle;
    els.examNameInput.value = "";
    els.examDateInput.value = addDaysToKey(currentTodayKey, 14);
    els.saveExamBtn.textContent = tr.btnAdd;
    els.deleteExamBtn.classList.add("hidden");
  }

  els.examModal.classList.remove("hidden");
  requestAnimationFrame(() => els.examNameInput.focus());
}

function closeModal(silent = false) {
  if (!silent) playClick();
  els.examModal.classList.add("hidden");
  editingExamId = null;
}

function handleFormSubmit(e) {
  e.preventDefault();
  const tr = t();
  const name = els.examNameInput.value.trim();
  const date = els.examDateInput.value.trim();

  if (!name) {
    els.formError.textContent = tr.errName;
    els.formError.classList.remove("hidden");
    els.examNameInput.focus();
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    els.formError.textContent = tr.errDate;
    els.formError.classList.remove("hidden");
    els.examDateInput.focus();
    return;
  }

  if (editingExamId) {
    const idx = state.exams.findIndex((item) => item.id === editingExamId);
    if (idx !== -1) {
      state.exams[idx] = { ...state.exams[idx], name, date };
    }
  } else {
    state.exams.push({ id: generateId(), name, date });
  }

  const activeCount = getActiveExams(currentTodayKey).length;
  if (activeCount > 0) {
    state.dailyGoal = Math.max(1, Math.min(state.dailyGoal, activeCount));
  }

  playSave();
  syncTodayCompletion(currentTodayKey);
  persistState();
  closeModal(true);
  render();
}

function handleDeleteExam() {
  if (!editingExamId) return;
  const targetId = editingExamId;

  state.exams = state.exams.filter((item) => item.id !== targetId);
  for (const key of Object.keys(state.dailyChecks)) {
    state.dailyChecks[key] = state.dailyChecks[key].filter(
      (id) => id !== targetId
    );
  }

  const activeCount = getActiveExams(currentTodayKey).length;
  state.dailyGoal =
    activeCount > 0 ? Math.max(1, Math.min(state.dailyGoal, activeCount)) : 1;

  playClick();
  syncTodayCompletion(currentTodayKey);
  persistState();
  closeModal(true);
  render();
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

async function init() {
  els.addExamBtn = document.getElementById("add-exam-btn");
  els.sidebarLabel = document.getElementById("sidebar-label");
  els.examList = document.getElementById("exam-list");
  els.sidebarEmpty = document.getElementById("sidebar-empty");
  els.navHomeBtn = document.getElementById("nav-home-btn");
  els.navHomeLabel = document.getElementById("nav-home-label");
  els.navSettingsBtn = document.getElementById("nav-settings-btn");
  els.navSettingsLabel = document.getElementById("nav-settings-label");

  els.homeView = document.getElementById("home-view");
  els.settingsView = document.getElementById("settings-view");

  els.flameStage = document.getElementById("flame-stage");
  els.confettiCanvas = document.getElementById("confetti-canvas");
  els.streakCount = document.getElementById("streak-count");
  els.streakUnit = document.getElementById("streak-unit");
  els.statusText = document.getElementById("status-text");
  els.countdownPill = document.getElementById("countdown-pill");
  els.countdownLabel = document.getElementById("countdown-label");
  els.countdownValue = document.getElementById("countdown-value");
  els.weekStrip = document.getElementById("week-strip");

  els.subjectsTitle = document.getElementById("subjects-title");
  els.progressPill = document.getElementById("progress-pill");
  els.subjectsGrid = document.getElementById("subjects-grid");
  els.mainEmpty = document.getElementById("main-empty");
  els.mainEmptyTitle = document.getElementById("main-empty-title");
  els.mainEmptyDesc = document.getElementById("main-empty-desc");
  els.emptyAddBtn = document.getElementById("empty-add-btn");

  els.settingsTitle = document.getElementById("settings-title");
  els.settingsSubtitle = document.getElementById("settings-subtitle");
  els.goalSection = document.getElementById("goal-section");
  els.settingGoalTitle = document.getElementById("setting-goal-title");
  els.settingGoalDesc = document.getElementById("setting-goal-desc");
  els.goalSlider = document.getElementById("goal-slider");
  els.goalValueText = document.getElementById("goal-value-text");
  els.sliderMin = document.getElementById("slider-min");
  els.sliderMax = document.getElementById("slider-max");

  els.settingThemeTitle = document.getElementById("setting-theme-title");
  els.settingThemeDesc = document.getElementById("setting-theme-desc");
  els.themeDarkBtn = document.getElementById("theme-dark-btn");
  els.themeLightBtn = document.getElementById("theme-light-btn");

  els.settingLangTitle = document.getElementById("setting-lang-title");
  els.settingLangDesc = document.getElementById("setting-lang-desc");
  els.langUkBtn = document.getElementById("lang-uk-btn");
  els.langEnBtn = document.getElementById("lang-en-btn");

  els.settingSoundTitle = document.getElementById("setting-sound-title");
  els.settingSoundDesc = document.getElementById("setting-sound-desc");
  els.soundToggle = document.getElementById("sound-toggle");

  els.settingNotifTitle = document.getElementById("setting-notif-title");
  els.settingNotifDesc = document.getElementById("setting-notif-desc");
  els.testNotifBtn = document.getElementById("test-notif-btn");
  els.notifToggle = document.getElementById("notif-toggle");
  els.notifFreqBlock = document.getElementById("notif-freq-block");
  els.settingFreqLabel = document.getElementById("setting-freq-label");
  els.notifFreqValue = document.getElementById("notif-freq-value");
  els.notifIntervalSlider = document.getElementById("notif-interval-slider");
  els.notifMinLabel = document.getElementById("notif-min-label");
  els.notifMaxLabel = document.getElementById("notif-max-label");

  els.settingShareTitle = document.getElementById("setting-share-title");
  els.settingShareDesc = document.getElementById("setting-share-desc");
  els.exportExamsBtn = document.getElementById("export-exams-btn");
  els.exportExamsLabel = document.getElementById("export-exams-label");
  els.importExamsBtn = document.getElementById("import-exams-btn");
  els.importExamsLabel = document.getElementById("import-exams-label");

  els.settingTourTitle = document.getElementById("setting-tour-title");
  els.settingTourDesc = document.getElementById("setting-tour-desc");
  els.replayTourBtn = document.getElementById("replay-tour-btn");

  els.tourOverlay = document.getElementById("tour-overlay");
  els.tourSpotlight = document.getElementById("tour-spotlight");
  els.tourTooltip = document.getElementById("tour-tooltip");
  els.tourStepBadge = document.getElementById("tour-step-badge");
  els.tourSkipBtn = document.getElementById("tour-skip-btn");
  els.tourTitle = document.getElementById("tour-title");
  els.tourDesc = document.getElementById("tour-desc");
  els.tourDots = document.getElementById("tour-dots");
  els.tourPrevBtn = document.getElementById("tour-prev-btn");
  els.tourNextBtn = document.getElementById("tour-next-btn");

  els.examModal = document.getElementById("exam-modal");
  els.modalTitle = document.getElementById("modal-title");
  els.modalCloseBtn = document.getElementById("modal-close-btn");
  els.examForm = document.getElementById("exam-form");
  els.fieldNameLabel = document.getElementById("field-name-label");
  els.fieldDateLabel = document.getElementById("field-date-label");
  els.examNameInput = document.getElementById("exam-name-input");
  els.examDateInput = document.getElementById("exam-date-input");
  els.formError = document.getElementById("form-error");
  els.deleteExamBtn = document.getElementById("delete-exam-btn");
  els.cancelExamBtn = document.getElementById("cancel-exam-btn");
  els.saveExamBtn = document.getElementById("save-exam-btn");

  els.uncheckModal = document.getElementById("uncheck-modal");
  els.uncheckTitle = document.getElementById("uncheck-title");
  els.uncheckCloseBtn = document.getElementById("uncheck-close-btn");
  els.uncheckMessage = document.getElementById("uncheck-message");
  els.uncheckWarning = document.getElementById("uncheck-warning");
  els.uncheckCancelBtn = document.getElementById("uncheck-cancel-btn");
  els.uncheckConfirmBtn = document.getElementById("uncheck-confirm-btn");

  els.toast = document.getElementById("toast");

  // Bind events
  els.addExamBtn.addEventListener("click", () => {
    playClick();
    openModal(null);
  });
  els.emptyAddBtn.addEventListener("click", () => {
    playClick();
    openModal(null);
  });

  els.navHomeBtn.addEventListener("click", () => setActiveTab("home"));
  els.navSettingsBtn.addEventListener("click", () => setActiveTab("settings"));

  els.goalSlider.addEventListener("input", (e) =>
    handleGoalChange(e.target.value)
  );
  els.themeDarkBtn.addEventListener("click", () => handleThemeChange("dark"));
  els.themeLightBtn.addEventListener("click", () => handleThemeChange("light"));
  els.langUkBtn.addEventListener("click", () => handleLanguageChange("uk"));
  els.langEnBtn.addEventListener("click", () => handleLanguageChange("en"));
  els.soundToggle.addEventListener("change", (e) =>
    handleSoundToggle(e.target.checked)
  );
  els.notifToggle.addEventListener("change", (e) =>
    handleNotifToggle(e.target.checked)
  );
  els.notifIntervalSlider.addEventListener("input", (e) =>
    handleNotifIntervalChange(e.target.value)
  );
  els.testNotifBtn.addEventListener("click", handleTestNotification);
  els.exportExamsBtn.addEventListener("click", handleExportExams);
  els.importExamsBtn.addEventListener("click", handleImportExams);
  els.replayTourBtn.addEventListener("click", () => startTour(false));

  els.tourSkipBtn.addEventListener("click", skipTour);
  els.tourPrevBtn.addEventListener("click", prevTourStep);
  els.tourNextBtn.addEventListener("click", nextTourStep);

  els.modalCloseBtn.addEventListener("click", () => closeModal(false));
  els.cancelExamBtn.addEventListener("click", () => closeModal(false));
  els.deleteExamBtn.addEventListener("click", handleDeleteExam);
  els.examForm.addEventListener("submit", handleFormSubmit);

  els.examModal.addEventListener("click", (e) => {
    if (e.target === els.examModal) closeModal(false);
  });

  els.uncheckCloseBtn.addEventListener("click", () => closeUncheckModal(false));
  els.uncheckCancelBtn.addEventListener("click", () => closeUncheckModal(false));
  els.uncheckConfirmBtn.addEventListener("click", confirmUncheck);
  els.uncheckModal.addEventListener("click", (e) => {
    if (e.target === els.uncheckModal) closeUncheckModal(false);
  });

  window.addEventListener("keydown", (e) => {
    if (tourActive) {
      if (e.key === "Escape") {
        skipTour();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nextTourStep();
      } else if (e.key === "Enter" && e.target.tagName !== "BUTTON") {
        e.preventDefault();
        nextTourStep();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevTourStep();
      }
      return;
    }

    if (e.key === "Escape") {
      if (!els.uncheckModal.classList.contains("hidden")) {
        closeUncheckModal(false);
      } else if (!els.examModal.classList.contains("hidden")) {
        closeModal(false);
      }
    }
  });

  window.addEventListener("resize", handleTourResize);
  window.addEventListener("focus", updateCountdown);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateCountdown();
  });

  await loadState();
  render();
  startClockTimers();
  restartNotificationScheduler();

  if (!state.settings.onboardingCompleted) {
    setTimeout(() => startTour(true), 380);
  }
}

window.addEventListener("DOMContentLoaded", init);
