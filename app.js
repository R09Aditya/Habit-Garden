
"use strict";

const STORAGE_KEYS = {
  HABITS: "habitGarden:habits",
  META: "habitGarden:meta",
};

const MAX_STAGE = 4;
const MAX_LOG_ITEMS = 80;
const STAGE_LABELS = ["Seeded", "Sprouting", "Leafing", "Thriving", "Blooming"];
const CARE_LOG_COPY = [
  "Gentle care was offered.",
  "Another calm check-in was recorded.",
  "The plant was tended with focus.",
  "A mindful tap helped it grow.",
  "The routine stayed steady and kind.",
];
const GENTLE_MESSAGES = [
  "Some plants grow quietly.",
  "This garden doesn't rush.",
  "Returning is enough.",
];

const PLANT_TYPES = {
  bloom: { label: "Bloom" },
  fern: { label: "Fern" },
  succulent: { label: "Succulent" },
  bonsai: { label: "Bonsai" },
};

const state = {
  habits: [],
  growingHabitId: null,
  restingHabitId: null,
  selectedHabitId: null,
  searchQuery: "",
  filterType: "all",
  drag: null,
};

let messageTimer = null;
let themeTimer = null;

const formEl = document.querySelector("#habit-form");
const addHabitBtnEl = document.querySelector("#add-habit-btn");
const nameInputEl = document.querySelector("#habit-name");
const typeSelectEl = document.querySelector("#habit-type");
const gardenGridEl = document.querySelector("#garden-grid");
const emptyStateEl = document.querySelector("#empty-state");
const emptyStateTextEl = emptyStateEl ? emptyStateEl.querySelector("p") : null;
const messageEl = document.querySelector("#app-message");
const resetGardenEl = document.querySelector("#reset-garden");
const shuffleGardenEl = document.querySelector("#shuffle-garden");
const snapshotGardenEl = document.querySelector("#snapshot-garden");
const exportBackupEl = document.querySelector("#export-backup");
const importBackupEl = document.querySelector("#import-backup");
const searchInputEl = document.querySelector("#habit-search");
const typeFilterEl = document.querySelector("#type-filter");

const detailEmptyEl = document.querySelector("#detail-empty");
const detailContentEl = document.querySelector("#detail-content");
const detailNameEl = document.querySelector("#detail-name");
const detailFormEl = document.querySelector("#detail-form");
const detailIdInputEl = document.querySelector("#detail-id");
const detailHabitNameEl = document.querySelector("#detail-habit-name");
const detailHabitTypeEl = document.querySelector("#detail-habit-type");
const detailHabitNoteEl = document.querySelector("#detail-habit-note");
const clearLogEl = document.querySelector("#clear-log");
const careLogListEl = document.querySelector("#care-log-list");

function init() {
  if (!hasRequiredDom()) {
    return;
  }

  loadHabitsFromStorage();
  attachEventListeners();
  applyTemporalTheme();
  scheduleTemporalThemeRefresh();
  trackOpenSessionAndMaybeShowGentleMessage();
  renderAll();
}

function hasRequiredDom() {
  const required = [
    formEl,
    addHabitBtnEl,
    nameInputEl,
    typeSelectEl,
    gardenGridEl,
    emptyStateEl,
    emptyStateTextEl,
    messageEl,
    resetGardenEl,
    shuffleGardenEl,
    snapshotGardenEl,
    exportBackupEl,
    importBackupEl,
    searchInputEl,
    typeFilterEl,
    detailEmptyEl,
    detailContentEl,
    detailNameEl,
    detailFormEl,
    detailIdInputEl,
    detailHabitNameEl,
    detailHabitTypeEl,
    detailHabitNoteEl,
    clearLogEl,
    careLogListEl,
  ];

  if (required.some((node) => !node)) {
    console.error("Habit Garden: required elements are missing.");
    return false;
  }

  return true;
}

function attachEventListeners() {
  formEl.addEventListener("submit", onHabitSubmit);
  gardenGridEl.addEventListener("click", onGardenClick);
  gardenGridEl.addEventListener("pointerdown", onGardenPointerDown);
  resetGardenEl.addEventListener("click", onResetGarden);
  shuffleGardenEl.addEventListener("click", onShuffleGarden);
  snapshotGardenEl.addEventListener("click", onSnapshotGarden);
  exportBackupEl.addEventListener("click", onExportBackup);
  importBackupEl.addEventListener("change", onImportBackup);
  searchInputEl.addEventListener("input", onSearchInput);
  typeFilterEl.addEventListener("change", onTypeFilterChange);
  detailFormEl.addEventListener("submit", onDetailFormSubmit);
  clearLogEl.addEventListener("click", onClearHabitLog);
}

function loadHabitsFromStorage() {
  const rawHabits = localStorage.getItem(STORAGE_KEYS.HABITS);

  if (!rawHabits) {
    state.habits = [];
    return;
  }

  try {
    const parsed = JSON.parse(rawHabits);
    state.habits = Array.isArray(parsed)
      ? parsed.map(sanitizeHabit).filter(Boolean)
      : [];
  } catch (error) {
    state.habits = [];
  }
}

function persistHabits() {
  localStorage.setItem(STORAGE_KEYS.HABITS, JSON.stringify(state.habits));
  writeMeta({ lastSavedDay: getTodayKey() });
}

function writeMeta(patch) {
  const current = readMeta();
  const next = {
    app: "Habit Garden",
    version: 3,
    ...current,
    ...patch,
  };

  localStorage.setItem(STORAGE_KEYS.META, JSON.stringify(next));
}

function readMeta() {
  const rawMeta = localStorage.getItem(STORAGE_KEYS.META);

  if (!rawMeta) {
    return {};
  }

  try {
    const parsed = JSON.parse(rawMeta);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    return {};
  }
}

function sanitizeHabit(rawHabit) {
  if (!rawHabit || typeof rawHabit !== "object") {
    return null;
  }

  const cleanName =
    typeof rawHabit.name === "string"
      ? rawHabit.name.trim().replace(/\s+/g, " ")
      : "";

  if (!cleanName) {
    return null;
  }

  const cleanType = PLANT_TYPES[rawHabit.type] ? rawHabit.type : "bloom";
  const cleanStage = clampStage(rawHabit.stage);
  const cleanId =
    typeof rawHabit.id === "string" && rawHabit.id
      ? rawHabit.id
      : createHabitId();
  const cleanLastGrowthDay =
    typeof rawHabit.lastGrowthDay === "string" ? rawHabit.lastGrowthDay : "";
  const cleanNote =
    typeof rawHabit.note === "string"
      ? rawHabit.note.trim().replace(/\s+/g, " ").slice(0, 140)
      : "";

  const cleanLogs = Array.isArray(rawHabit.logs)
    ? rawHabit.logs.map(sanitizeLogEntry).filter(Boolean).slice(0, MAX_LOG_ITEMS)
    : [];

  return {
    id: cleanId,
    name: cleanName,
    type: cleanType,
    stage: cleanStage,
    lastGrowthDay: cleanLastGrowthDay,
    note: cleanNote,
    pinned: Boolean(rawHabit.pinned),
    logs: cleanLogs,
  };
}

function sanitizeLogEntry(rawLog) {
  if (!rawLog || typeof rawLog !== "object") {
    return null;
  }

  const dayKey = typeof rawLog.dayKey === "string" ? rawLog.dayKey : "";

  if (!dayKey) {
    return null;
  }

  const text =
    typeof rawLog.text === "string" && rawLog.text.trim()
      ? rawLog.text.trim()
      : "Care was recorded.";

  return {
    id:
      typeof rawLog.id === "string" && rawLog.id
        ? rawLog.id
        : createLogId(),
    dayKey,
    text,
    createdAt: Number.isFinite(rawLog.createdAt) ? rawLog.createdAt : Date.now(),
  };
}

function clampStage(value) {
  const normalized = Number.isFinite(value) ? Math.floor(value) : 0;
  return Math.max(0, Math.min(MAX_STAGE, normalized));
}

function createHabitId() {
  return `habit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createLogId() {
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toFiniteNumber(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function randomGentleInterval() {
  return 3 + Math.floor(Math.random() * 2);
}

function trackOpenSessionAndMaybeShowGentleMessage() {
  const meta = readMeta();
  const openCount = toFiniteNumber(meta.openCount, 0) + 1;
  let nextGentleOpen = toFiniteNumber(meta.nextGentleOpen, 0);

  if (nextGentleOpen < openCount) {
    nextGentleOpen = openCount + randomGentleInterval();
  }

  const shouldShowGentleMessage = openCount >= nextGentleOpen;

  if (shouldShowGentleMessage) {
    nextGentleOpen = openCount + randomGentleInterval();
  }

  writeMeta({
    openCount,
    nextGentleOpen,
    lastOpenedDay: getTodayKey(),
  });

  if (shouldShowGentleMessage) {
    window.setTimeout(() => {
      if (!messageEl.textContent.trim()) {
        const randomMessage = GENTLE_MESSAGES[Math.floor(Math.random() * GENTLE_MESSAGES.length)];
        showMessage(randomMessage, 3600);
      }
    }, 600);
  }
}

function applyTemporalTheme() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const hour = now.getHours();

  document.body.dataset.season = getSeasonByMonth(month);
  document.body.dataset.daypart = getDayPartByHour(hour);

  document.body.classList.remove("weather-rain", "weather-mist");

  if (month === 7 || month === 8) {
    document.body.classList.add("weather-rain");
  } else if (month === 11 || month === 12 || month === 1 || month === 2) {
    document.body.classList.add("weather-mist");
  }
}

function getSeasonByMonth(month) {
  if (month >= 3 && month <= 5) {
    return "spring";
  }

  if (month === 7 || month === 8) {
    return "monsoon";
  }

  if (month === 11 || month === 12 || month === 1 || month === 2) {
    return "winter";
  }

  return "spring";
}

function getDayPartByHour(hour) {
  if (hour >= 5 && hour <= 11) {
    return "morning";
  }

  if (hour >= 17 && hour <= 21) {
    return "evening";
  }

  return "day";
}

function scheduleTemporalThemeRefresh() {
  if (themeTimer) {
    window.clearInterval(themeTimer);
  }

  themeTimer = window.setInterval(applyTemporalTheme, 15 * 60 * 1000);
}
function onHabitSubmit(event) {
  event.preventDefault();

  const name = nameInputEl.value.trim().replace(/\s+/g, " ");
  const type = PLANT_TYPES[typeSelectEl.value] ? typeSelectEl.value : "bloom";

  if (!name) {
    showMessage("Name the habit first.");
    nameInputEl.focus();
    return;
  }

  const newHabit = {
    id: createHabitId(),
    name,
    type,
    stage: 0,
    lastGrowthDay: "",
    note: "",
    pinned: false,
    logs: [],
  };

  state.habits.unshift(newHabit);
  state.selectedHabitId = newHabit.id;

  clearFiltersAndSearch();

  persistHabits();
  renderAll();

  formEl.reset();
  typeSelectEl.value = "bloom";
  nameInputEl.focus();
  showMessage(`${newHabit.name} planted.`);
}

function clearFiltersAndSearch() {
  state.searchQuery = "";
  state.filterType = "all";
  searchInputEl.value = "";
  typeFilterEl.value = "all";
}

function onGardenClick(event) {
  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  const action = button.dataset.action;
  const habitId = button.dataset.id;

  if (action === "grow") {
    growHabit(habitId);
    return;
  }

  if (action === "remove") {
    removeHabit(habitId);
    return;
  }

  if (action === "select") {
    selectHabit(habitId);
    return;
  }

  if (action === "pin") {
    togglePin(habitId);
  }
}

function growHabit(habitId) {
  const habit = getHabitById(habitId);

  if (!habit) {
    return;
  }

  const todayKey = getTodayKey();

  if (habit.lastGrowthDay === todayKey) {
    state.restingHabitId = habit.id;
    state.selectedHabitId = habit.id;
    renderAll();
    showMessage(`${habit.name} is already cared for today.`);

    window.setTimeout(() => {
      if (state.restingHabitId === habit.id) {
        state.restingHabitId = null;
        renderGarden();
      }
    }, 360);

    return;
  }

  habit.lastGrowthDay = todayKey;
  habit.stage = Math.min(MAX_STAGE, habit.stage + 1);
  addCareLogForHabit(habit, todayKey);

  state.growingHabitId = habit.id;
  state.selectedHabitId = habit.id;

  persistHabits();
  renderAll();

  showMessage(habit.stage >= MAX_STAGE ? `${habit.name} is fully grown.` : `${habit.name} grew.`);

  window.setTimeout(() => {
    if (state.growingHabitId === habit.id) {
      state.growingHabitId = null;
      renderGarden();
    }
  }, 700);
}

function addCareLogForHabit(habit, dayKey) {
  const stageCopy = STAGE_LABELS[habit.stage] || "Growth";
  const randomCopy = CARE_LOG_COPY[Math.floor(Math.random() * CARE_LOG_COPY.length)];

  habit.logs.unshift({
    id: createLogId(),
    dayKey,
    text: `${stageCopy} stage reached. ${randomCopy}`,
    createdAt: Date.now(),
  });

  if (habit.logs.length > MAX_LOG_ITEMS) {
    habit.logs.length = MAX_LOG_ITEMS;
  }
}

function removeHabit(habitId) {
  const index = state.habits.findIndex((entry) => entry.id === habitId);

  if (index < 0) {
    return;
  }

  const [removed] = state.habits.splice(index, 1);

  if (state.selectedHabitId === removed.id) {
    state.selectedHabitId = null;
  }

  persistHabits();
  renderAll();
  showMessage(`${removed.name} removed.`);
}

function selectHabit(habitId) {
  const habit = getHabitById(habitId);

  if (!habit) {
    return;
  }

  const changed = state.selectedHabitId !== habitId;
  state.selectedHabitId = habitId;
  renderAll();

  if (changed) {
    showMessage(`${habit.name} journal opened.`);
  }
}

function togglePin(habitId) {
  const habit = getHabitById(habitId);

  if (!habit) {
    return;
  }

  habit.pinned = !habit.pinned;
  persistHabits();
  renderGarden();
  showMessage(habit.pinned ? `${habit.name} starred.` : `${habit.name} unstarred.`);
}

function onSearchInput(event) {
  state.searchQuery = event.target.value.trim().toLowerCase();
  renderGarden();
}

function onTypeFilterChange(event) {
  state.filterType = event.target.value;
  renderGarden();
}

function onShuffleGarden() {
  if (state.habits.length < 2) {
    showMessage("Add more plants to shuffle the garden.");
    return;
  }

  shuffleInPlace(state.habits);

  persistHabits();
  renderGarden();
  showMessage("Garden layout shuffled.");
}

function shuffleInPlace(list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

async function onSnapshotGarden() {
  const captureTarget = document.querySelector(".garden-panel");

  if (!captureTarget) {
    showMessage("Snapshot area not found.");
    return;
  }

  if (typeof window.html2canvas !== "function") {
    showMessage("Snapshot tool unavailable.");
    return;
  }

  snapshotGardenEl.disabled = true;

  try {
    const canvas = await window.html2canvas(captureTarget, {
      backgroundColor: null,
      scale: 2,
      useCORS: true,
      logging: false,
    });

    const link = document.createElement("a");
    link.download = `habit-garden-${getTodayKey().replace(/-/g, "")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();

    showMessage("Garden snapshot downloaded.");
  } catch (error) {
    showMessage("Could not generate snapshot.");
  } finally {
    snapshotGardenEl.disabled = false;
  }
}

function onExportBackup() {
  const payload = {
    app: "Habit Garden",
    version: 3,
    exportedAt: new Date().toISOString(),
    habits: state.habits,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `habit-garden-backup-${getTodayKey().replace(/-/g, "")}.json`;
  link.click();
  URL.revokeObjectURL(url);

  showMessage("Backup exported.");
}

async function onImportBackup(event) {
  const file = event.target.files && event.target.files[0];

  if (!file) {
    return;
  }

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const sourceHabits = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.habits)
      ? parsed.habits
      : null;

    if (!sourceHabits) {
      throw new Error("Invalid backup shape");
    }

    const importedHabits = sourceHabits
      .map(sanitizeHabit)
      .filter(Boolean);

    state.habits = importedHabits;
    state.selectedHabitId = importedHabits.length > 0 ? importedHabits[0].id : null;
    state.growingHabitId = null;
    state.restingHabitId = null;
    clearFiltersAndSearch();

    persistHabits();
    writeMeta({ lastImportedDay: getTodayKey() });
    renderAll();
    showMessage("Backup restored.");
  } catch (error) {
    showMessage("Could not restore backup file.");
  } finally {
    importBackupEl.value = "";
  }
}
function onDetailFormSubmit(event) {
  event.preventDefault();

  const selectedHabit = getHabitById(detailIdInputEl.value);

  if (!selectedHabit) {
    showMessage("Pick a habit before saving details.");
    return;
  }

  const nextName = detailHabitNameEl.value.trim().replace(/\s+/g, " ");
  const nextType = PLANT_TYPES[detailHabitTypeEl.value] ? detailHabitTypeEl.value : selectedHabit.type;
  const nextNote = detailHabitNoteEl.value.trim().replace(/\s+/g, " ").slice(0, 140);

  if (!nextName) {
    showMessage("Habit name cannot be empty.");
    detailHabitNameEl.focus();
    return;
  }

  selectedHabit.name = nextName;
  selectedHabit.type = nextType;
  selectedHabit.note = nextNote;

  persistHabits();
  renderAll();
  showMessage(`${selectedHabit.name} details updated.`);
}

function onClearHabitLog() {
  const habit = getSelectedHabit();

  if (!habit) {
    showMessage("Pick a habit first.");
    return;
  }

  if (habit.logs.length === 0) {
    showMessage("This habit log is already empty.");
    return;
  }

  const confirmed = window.confirm(`Clear care log for ${habit.name}?`);

  if (!confirmed) {
    return;
  }

  habit.logs = [];
  persistHabits();
  renderDetailPanel();
  showMessage(`${habit.name} log cleared.`);
}

function onResetGarden() {
  if (state.habits.length === 0) {
    showMessage("Garden is already empty.");
    return;
  }

  const confirmed = window.confirm("Remove all habits from this garden?");

  if (!confirmed) {
    return;
  }

  state.habits = [];
  state.growingHabitId = null;
  state.restingHabitId = null;
  state.selectedHabitId = null;
  state.drag = null;
  clearFiltersAndSearch();

  localStorage.removeItem(STORAGE_KEYS.HABITS);
  localStorage.removeItem(STORAGE_KEYS.META);

  renderAll();
  showMessage("Garden reset.");
}

function renderAll() {
  renderGarden();
  renderDetailPanel();
}

function renderGarden() {
  gardenGridEl.innerHTML = "";

  if (state.habits.length === 0) {
    emptyStateEl.hidden = false;
    emptyStateTextEl.textContent = "Plant your first habit to begin the garden.";
    return;
  }

  const visibleHabits = getVisibleHabits();

  if (visibleHabits.length === 0) {
    emptyStateEl.hidden = false;
    emptyStateTextEl.textContent = "No plants match this view yet.";
    return;
  }

  emptyStateEl.hidden = true;

  for (const habit of visibleHabits) {
    gardenGridEl.appendChild(createHabitCard(habit));
  }
}

function getVisibleHabits() {
  let list = [...state.habits];

  if (state.filterType !== "all") {
    list = list.filter((habit) => habit.type === state.filterType);
  }

  if (state.searchQuery) {
    const query = state.searchQuery;
    list = list.filter((habit) => {
      const nameMatch = habit.name.toLowerCase().includes(query);
      const noteMatch = habit.note.toLowerCase().includes(query);
      return nameMatch || noteMatch;
    });
  }

  return list;
}

function createHabitCard(habit) {
  const card = document.createElement("article");
  card.className = "habit-card";
  card.dataset.id = habit.id;
  card.dataset.draggable = canReorderCards() ? "true" : "false";

  if (state.growingHabitId === habit.id) {
    card.classList.add("is-growing");
  }

  if (state.restingHabitId === habit.id) {
    card.classList.add("is-resting");
  }

  if (state.selectedHabitId === habit.id) {
    card.classList.add("is-selected");
  }

  if (habit.pinned) {
    card.classList.add("is-pinned");
  }

  const header = document.createElement("div");
  header.className = "card-header";

  const titleWrap = document.createElement("div");
  titleWrap.className = "card-title-wrap";

  const title = document.createElement("h3");
  title.className = "card-title";
  title.textContent = habit.name;

  const typeChip = document.createElement("span");
  typeChip.className = "type-chip";
  typeChip.textContent = PLANT_TYPES[habit.type].label;

  const miniActions = document.createElement("div");
  miniActions.className = "mini-actions";

  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = "icon-button pin-button";
  if (habit.pinned) {
    pinBtn.classList.add("is-active");
  }
  pinBtn.textContent = habit.pinned ? "★" : "☆";
  pinBtn.dataset.action = "pin";
  pinBtn.dataset.id = habit.id;
  pinBtn.setAttribute("aria-label", habit.pinned ? `Unstar ${habit.name}` : `Star ${habit.name}`);

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "icon-button remove-button";
  removeBtn.textContent = "×";
  removeBtn.dataset.action = "remove";
  removeBtn.dataset.id = habit.id;
  removeBtn.setAttribute("aria-label", `Remove ${habit.name}`);

  miniActions.appendChild(pinBtn);
  miniActions.appendChild(removeBtn);

  titleWrap.appendChild(title);
  titleWrap.appendChild(typeChip);
  header.appendChild(titleWrap);
  header.appendChild(miniActions);

  const growBtn = document.createElement("button");
  growBtn.type = "button";
  growBtn.className = "plant-button";
  growBtn.dataset.action = "grow";
  growBtn.dataset.id = habit.id;
  growBtn.setAttribute("aria-label", `Care for ${habit.name}`);

  const visual = document.createElement("span");
  visual.className = "plant-visual";
  visual.innerHTML = buildPlantSvg(habit.type, habit.stage);

  const stageLabel = document.createElement("span");
  stageLabel.className = "stage-label";
  stageLabel.textContent = STAGE_LABELS[habit.stage] || STAGE_LABELS[0];

  growBtn.appendChild(visual);
  growBtn.appendChild(stageLabel);

  card.appendChild(header);
  card.appendChild(growBtn);

  if (habit.note) {
    const note = document.createElement("p");
    note.className = "card-note";
    note.textContent = habit.note;
    card.appendChild(note);
  }

  const actionRow = document.createElement("div");
  actionRow.className = "card-actions";

  const openJournalBtn = document.createElement("button");
  openJournalBtn.type = "button";
  openJournalBtn.className = "card-button";
  openJournalBtn.dataset.action = "select";
  openJournalBtn.dataset.id = habit.id;
  openJournalBtn.textContent = state.selectedHabitId === habit.id ? "Journal Open" : "Open Journal";

  actionRow.appendChild(openJournalBtn);
  card.appendChild(actionRow);

  return card;
}

function renderDetailPanel() {
  const selectedHabit = getSelectedHabit();

  if (!selectedHabit) {
    detailEmptyEl.hidden = false;
    detailContentEl.hidden = true;
    return;
  }

  detailEmptyEl.hidden = true;
  detailContentEl.hidden = false;

  detailNameEl.textContent = selectedHabit.name;
  detailIdInputEl.value = selectedHabit.id;
  detailHabitNameEl.value = selectedHabit.name;
  detailHabitTypeEl.value = selectedHabit.type;
  detailHabitNoteEl.value = selectedHabit.note;

  renderCareLog(selectedHabit);
}

function renderCareLog(habit) {
  careLogListEl.innerHTML = "";

  if (!habit.logs || habit.logs.length === 0) {
    const emptyLog = document.createElement("li");
    emptyLog.className = "log-empty";
    emptyLog.textContent = "No care entries yet. Tap the plant to add one.";
    careLogListEl.appendChild(emptyLog);
    return;
  }

  for (const log of habit.logs) {
    const item = document.createElement("li");
    item.className = "log-item";

    const dot = document.createElement("span");
    dot.className = "log-dot";

    const copy = document.createElement("div");
    copy.className = "log-copy";

    const text = document.createElement("p");
    text.className = "log-text";
    text.textContent = log.text;

    const tag = document.createElement("span");
    tag.className = "log-tag";
    tag.textContent = describeLogTiming(log.dayKey);

    copy.appendChild(text);
    copy.appendChild(tag);

    item.appendChild(dot);
    item.appendChild(copy);

    careLogListEl.appendChild(item);
  }
}

function describeLogTiming(dayKey) {
  if (dayKey === getTodayKey()) {
    return "Today";
  }

  return "Earlier";
}

function getSelectedHabit() {
  if (!state.selectedHabitId) {
    return null;
  }

  return getHabitById(state.selectedHabitId);
}

function getHabitById(habitId) {
  return state.habits.find((entry) => entry.id === habitId) || null;
}
function canReorderCards() {
  return state.habits.length > 1 && state.filterType === "all" && !state.searchQuery;
}

function onGardenPointerDown(event) {
  if (event.button !== 0) {
    return;
  }

  const card = event.target.closest(".habit-card");

  if (!card || !gardenGridEl.contains(card)) {
    return;
  }

  if (event.target.closest("button, input, select, textarea, label")) {
    return;
  }

  if (!canReorderCards()) {
    if (state.searchQuery || state.filterType !== "all") {
      showMessage("Clear search and filter to rearrange.");
    }
    return;
  }

  startCardDrag(event, card);
}

function startCardDrag(event, card) {
  event.preventDefault();

  const rect = card.getBoundingClientRect();
  const placeholder = document.createElement("div");
  placeholder.className = "drag-placeholder";
  placeholder.style.width = `${rect.width}px`;
  placeholder.style.height = `${rect.height}px`;

  card.after(placeholder);
  card.classList.add("is-dragging");
  card.style.position = "fixed";
  card.style.left = `${rect.left}px`;
  card.style.top = `${rect.top}px`;
  card.style.width = `${rect.width}px`;
  card.style.height = `${rect.height}px`;
  card.style.margin = "0";
  card.style.zIndex = "1000";
  card.style.pointerEvents = "none";

  state.drag = {
    card,
    placeholder,
    cardId: card.dataset.id,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    originalOrder: state.habits.map((habit) => habit.id).join("|"),
  };

  document.body.classList.add("is-reordering");
  moveDraggingCard(event.clientX, event.clientY);

  window.addEventListener("pointermove", onGardenPointerMove);
  window.addEventListener("pointerup", onGardenPointerUp);
  window.addEventListener("pointercancel", onGardenPointerUp);
}

function onGardenPointerMove(event) {
  if (!state.drag) {
    return;
  }

  event.preventDefault();
  moveDraggingCard(event.clientX, event.clientY);
  placePlaceholderByPointer(event.clientX, event.clientY);
}

function moveDraggingCard(clientX, clientY) {
  const drag = state.drag;

  if (!drag) {
    return;
  }

  drag.card.style.left = `${clientX - drag.offsetX}px`;
  drag.card.style.top = `${clientY - drag.offsetY}px`;
}

function placePlaceholderByPointer(clientX, clientY) {
  const drag = state.drag;

  if (!drag) {
    return;
  }

  const hovered = document.elementFromPoint(clientX, clientY);

  if (!hovered) {
    return;
  }

  const targetCard = hovered.closest(".habit-card");

  if (!targetCard || targetCard === drag.card || !gardenGridEl.contains(targetCard)) {
    return;
  }

  const rect = targetCard.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  let placeBefore = clientY < centerY;

  if (Math.abs(clientY - centerY) < rect.height * 0.2) {
    placeBefore = clientX < centerX;
  }

  gardenGridEl.insertBefore(drag.placeholder, placeBefore ? targetCard : targetCard.nextSibling);
}

function onGardenPointerUp() {
  if (!state.drag) {
    return;
  }

  const drag = state.drag;

  window.removeEventListener("pointermove", onGardenPointerMove);
  window.removeEventListener("pointerup", onGardenPointerUp);
  window.removeEventListener("pointercancel", onGardenPointerUp);
  document.body.classList.remove("is-reordering");

  clearDraggingCardStyles(drag.card);
  drag.placeholder.replaceWith(drag.card);

  const orderedIds = Array.from(gardenGridEl.querySelectorAll(".habit-card"))
    .map((card) => card.dataset.id)
    .filter(Boolean);
  const nextOrder = orderedIds.join("|");

  state.drag = null;

  if (orderedIds.length > 0 && nextOrder !== drag.originalOrder) {
    reorderHabitsByIds(orderedIds);
    persistHabits();
    renderGarden();
    showMessage("Garden rearranged.");
    return;
  }

  renderGarden();
}

function clearDraggingCardStyles(card) {
  card.classList.remove("is-dragging");
  card.style.position = "";
  card.style.left = "";
  card.style.top = "";
  card.style.width = "";
  card.style.height = "";
  card.style.margin = "";
  card.style.zIndex = "";
  card.style.pointerEvents = "";
}

function reorderHabitsByIds(orderedIds) {
  const byId = new Map(state.habits.map((habit) => [habit.id, habit]));
  const nextHabits = [];

  for (const habitId of orderedIds) {
    const habit = byId.get(habitId);
    if (habit) {
      nextHabits.push(habit);
      byId.delete(habitId);
    }
  }

  for (const leftover of byId.values()) {
    nextHabits.push(leftover);
  }

  state.habits = nextHabits;
}

function buildPlantSvg(type, stage) {
  const normalizedType = PLANT_TYPES[type] ? type : "bloom";
  const normalizedStage = clampStage(stage);
  const drawer = PLANT_DRAWERS[normalizedType];

  return `
    <svg class="plant-svg type-${normalizedType}" viewBox="0 0 120 140" role="img" aria-hidden="true">
      <ellipse class="shadow" cx="60" cy="118" rx="30" ry="7"></ellipse>
      <path class="pot" d="M28 106 H92 L84 132 H36 Z"></path>
      <rect class="pot-rim" x="24" y="99" width="72" height="9" rx="4.5"></rect>
      <g class="idle-sway">
        ${drawer(normalizedStage)}
      </g>
      <ellipse class="soil" cx="60" cy="104" rx="30" ry="8"></ellipse>
    </svg>
  `;
}

const PLANT_DRAWERS = {
  bloom: drawBloomPlant,
  fern: drawFernPlant,
  succulent: drawSucculentPlant,
  bonsai: drawBonsaiPlant,
};

function drawBloomPlant(stage) {
  if (stage === 0) {
    return `<circle class="seed" cx="60" cy="97" r="3.3"></circle>`;
  }

  const topPoints = [97, 76, 62, 51, 43];
  const tipY = topPoints[stage];

  let parts = `<path class="stem" d="M60 99 C57 86 57 ${tipY + 14} 60 ${tipY}"></path>`;

  if (stage >= 2) {
    parts += `
      <ellipse class="leaf" cx="52" cy="${tipY + 16}" rx="8" ry="4" transform="rotate(-29 52 ${tipY + 16})"></ellipse>
      <ellipse class="leaf-soft" cx="68" cy="${tipY + 22}" rx="8" ry="4" transform="rotate(28 68 ${tipY + 22})"></ellipse>
    `;
  }

  if (stage >= 3) {
    parts += `<ellipse class="leaf" cx="69" cy="${tipY + 11}" rx="7" ry="3.7" transform="rotate(24 69 ${tipY + 11})"></ellipse>`;
  }

  if (stage >= 4) {
    parts += `
      <circle class="petal" cx="60" cy="${tipY - 4}" r="8"></circle>
      <circle class="petal" cx="53" cy="${tipY + 1}" r="7"></circle>
      <circle class="petal" cx="67" cy="${tipY + 1}" r="7"></circle>
      <circle class="petal" cx="57" cy="${tipY + 8}" r="6.5"></circle>
      <circle class="petal" cx="63" cy="${tipY + 8}" r="6.5"></circle>
      <circle class="center" cx="60" cy="${tipY + 2}" r="4.5"></circle>
    `;
  } else {
    parts += `<circle class="bud" cx="60" cy="${tipY}" r="3.6"></circle>`;
  }

  return parts;
}

function drawFernPlant(stage) {
  if (stage === 0) {
    return `<circle class="seed" cx="60" cy="97" r="3.3"></circle>`;
  }

  let parts = `<path class="stem" d="M60 99 C58 88 58 82 60 76"></path>`;

  if (stage >= 2) {
    parts += `
      <path class="frond" d="M60 84 C52 78 48 70 49 61 C57 64 62 72 64 81 Z"></path>
      <path class="frond-soft" d="M60 84 C68 78 72 69 71 59 C64 62 58 72 56 82 Z"></path>
    `;
  }

  if (stage >= 3) {
    parts += `
      <path class="frond" d="M60 93 C50 88 44 79 45 69 C53 72 60 81 64 90 Z"></path>
      <path class="frond-soft" d="M60 92 C70 87 76 77 75 67 C67 71 61 80 57 89 Z"></path>
    `;
  }

  if (stage >= 4) {
    parts += `
      <path class="frond" d="M60 76 C54 65 53 55 59 46 C65 55 66 66 60 76 Z"></path>
      <circle class="blossom-small" cx="60" cy="47" r="2.8"></circle>
    `;
  }

  return parts;
}
function drawSucculentPlant(stage) {
  if (stage === 0) {
    return `<circle class="seed" cx="60" cy="97" r="3.3"></circle>`;
  }

  let parts = `<ellipse class="succulent-leaf" cx="60" cy="91" rx="5" ry="12"></ellipse>`;

  if (stage >= 2) {
    parts += `
      <ellipse class="succulent-leaf" cx="52" cy="93" rx="4.2" ry="11" transform="rotate(-28 52 93)"></ellipse>
      <ellipse class="succulent-leaf-soft" cx="68" cy="93" rx="4.2" ry="11" transform="rotate(28 68 93)"></ellipse>
    `;
  }

  if (stage >= 3) {
    parts += `
      <ellipse class="succulent-leaf-soft" cx="48" cy="99" rx="4" ry="9" transform="rotate(-52 48 99)"></ellipse>
      <ellipse class="succulent-leaf" cx="72" cy="99" rx="4" ry="9" transform="rotate(52 72 99)"></ellipse>
      <ellipse class="succulent-leaf" cx="60" cy="99" rx="5" ry="9"></ellipse>
    `;
  }

  if (stage >= 4) {
    parts += `
      <path class="stem" d="M60 88 C60 80 60 70 60 62"></path>
      <circle class="petal" cx="56" cy="60" r="3.2"></circle>
      <circle class="petal" cx="64" cy="60" r="3.2"></circle>
      <circle class="center" cx="60" cy="58" r="2.5"></circle>
    `;
  }

  return parts;
}

function drawBonsaiPlant(stage) {
  if (stage === 0) {
    return `<circle class="seed" cx="60" cy="97" r="3.3"></circle>`;
  }

  let parts = `<path class="trunk" d="M58 101 C57 94 58 88 60 84 C61 79 62 75 62 71 C66 77 66 86 64 94 C63 99 62 102 61 104 Z"></path>`;

  if (stage >= 2) {
    parts += `
      <ellipse class="canopy" cx="56" cy="70" rx="12" ry="9"></ellipse>
      <ellipse class="canopy-soft" cx="66" cy="68" rx="11" ry="8"></ellipse>
    `;
  }

  if (stage >= 3) {
    parts += `
      <ellipse class="canopy" cx="60" cy="61" rx="14" ry="10"></ellipse>
      <ellipse class="canopy-soft" cx="48" cy="66" rx="8" ry="6"></ellipse>
    `;
  }

  if (stage >= 4) {
    parts += `
      <circle class="blossom-small" cx="49" cy="61" r="2.4"></circle>
      <circle class="blossom-small" cx="67" cy="58" r="2.4"></circle>
      <circle class="blossom-small" cx="59" cy="54" r="2.4"></circle>
    `;
  }

  return parts;
}

function showMessage(text, duration = 2300) {
  messageEl.textContent = text;

  if (messageTimer) {
    window.clearTimeout(messageTimer);
  }

  messageTimer = window.setTimeout(() => {
    messageEl.textContent = "";
  }, duration);
}

function getTodayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

init();
