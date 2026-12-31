import './styles/newsprint.css';

import {
  createMidnightWatcher,
  formatDateline,
  getEditionNumber,
  getLocalDateId,
  getVolumeNumber,
  toRoman,
} from './platform/edition';
import {
  UPCOMING_COLUMNS,
  type GameDefinition,
  type MountedGame,
} from './platform/registry';
import { setSoundEnabled } from './platform/sound';
import {
  STORAGE_PREFIX,
  loadPrefs,
  onCrossTabStorageChange,
  savePrefs,
  type PlatformPrefs,
} from './platform/storage';
import { GAMES, getGameById } from './games/registry';
import { openHelpModal, openKeepsakesModal, openSettingsModal } from './ui/drawers';

let todayId = getLocalDateId();
let prefs: PlatformPrefs = loadPrefs();
let activeGame: MountedGame | null = null;
let currentRoute: string = 'home';
let noticeTimer: number | undefined;

setSoundEnabled(prefs.sound);
document.documentElement.classList.toggle('high-contrast', prefs.highContrast);

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element.');
}

// Persistent newspaper frame.
app.innerHTML = `
  <div class="paper-shell">
    <header class="masthead">
      <div class="masthead-top">
        <span class="masthead-vol" data-vol></span>
        <nav class="masthead-nav" aria-label="Paper navigation">
          <button type="button" class="nav-link" data-nav="home">Puzzles</button>
          <button type="button" class="nav-link" data-open="keepsakes">Keepsakes</button>
          <button type="button" class="nav-link" data-open="help">Guide</button>
          <button type="button" class="nav-link" data-open="settings">Desk</button>
        </nav>
      </div>
      <div class="masthead-brand-row">
        <a class="masthead-title" href="#/" data-nav-link="home">SquareWord</a>
        <div class="masthead-subtitle">Morning Editions &amp; Quiet Diversions</div>
      </div>
      <div class="masthead-dateline">
        <span data-dateline></span>
        <span class="dateline-tag" data-section-tag>Daily Word</span>
      </div>
    </header>

    <main class="paper-main" id="paper-main"></main>

    <footer class="paper-footer">
      <span>Saved locally in your browser · Fresh edition at midnight</span>
    </footer>
  </div>
  <div class="global-notice" id="global-notice" role="status" aria-live="polite"></div>
`;

const mainEl = document.getElementById('paper-main') as HTMLElement;
const volEl = app.querySelector('[data-vol]') as HTMLElement;
const datelineEl = app.querySelector('[data-dateline]') as HTMLElement;
const sectionTagEl = app.querySelector('[data-section-tag]') as HTMLElement;
const globalNoticeEl = document.getElementById('global-notice') as HTMLElement;

function showNotice(message: string): void {
  globalNoticeEl.textContent = message;
  globalNoticeEl.classList.add('is-visible');
  if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    globalNoticeEl.classList.remove('is-visible');
  }, 2600);
}

function updateMasthead(sectionLabel: string): void {
  const edNo = getEditionNumber(todayId);
  const vol = toRoman(getVolumeNumber(edNo));
  volEl.textContent = `VOL. ${vol} · NO. ${String(Math.max(1, edNo)).padStart(2, '0')}`;
  datelineEl.textContent = formatDateline(todayId);
  sectionTagEl.textContent = sectionLabel;
}

function updatePrefs(next: PlatformPrefs): void {
  prefs = next;
  savePrefs(prefs);
  setSoundEnabled(prefs.sound);
  document.documentElement.classList.toggle('high-contrast', prefs.highContrast);
  activeGame?.onPrefsChange(prefs);
}

function getAllSummaries() {
  return GAMES.map((g) => g.getSummary(todayId));
}

function mountHomeMenu(): void {
  if (activeGame) {
    activeGame.destroy();
    activeGame = null;
  }
  currentRoute = 'home';
  updateMasthead('Front Page');
  document.title = 'SquareWord — Daily Word Puzzles';

  mainEl.innerHTML = '';
  const section = document.createElement('section');
  section.className = 'editions-page';

  const intro = document.createElement('div');
  intro.className = 'editions-intro';
  intro.innerHTML = `
    <h1 class="editions-heading">Today’s Puzzles</h1>
    <p class="editions-lead">Choose a column to read. Every edition refreshes at midnight.</p>
  `;

  const list = document.createElement('div');
  list.className = 'editions-grid';

  for (const game of GAMES) {
    const summary = game.getSummary(todayId);
    const card = document.createElement('a');
    card.href = `#/${game.id}`;
    card.className = 'edition-card';

    const statusBadge =
      summary.todayStatus === 'won'
        ? 'Solved'
        : summary.todayStatus === 'lost'
          ? 'Filed'
          : summary.todayStatus === 'in_progress'
            ? 'In progress'
            : 'Ready';

    const ctaLabel =
      summary.todayStatus === 'won' || summary.todayStatus === 'lost'
        ? `View ${game.title} →`
        : summary.todayStatus === 'in_progress'
          ? `Resume ${game.title} →`
          : `Play ${game.title} →`;

    card.innerHTML = `
      <div class="edition-card-top">
        <span class="edition-kicker">${game.sectionLabel}</span>
        <span class="edition-status is-${summary.todayStatus}">${statusBadge}</span>
      </div>
      <h2 class="edition-card-title">${game.title}</h2>
      <p class="edition-card-desc">${game.description}</p>
      <div class="edition-card-meta">
        <span>${summary.todayResultLabel}</span>
        <span>Streak: ${summary.currentStreak}</span>
      </div>
      <div class="edition-card-cta">${ctaLabel}</div>
    `;
    list.appendChild(card);
  }

  const upcomingWrap = document.createElement('div');
  upcomingWrap.className = 'upcoming-section';
  const upcomingHead = document.createElement('div');
  upcomingHead.className = 'section-kicker';
  upcomingHead.textContent = 'More Puzzles Coming';
  const upcomingList = document.createElement('div');
  upcomingList.className = 'upcoming-grid';

  for (const item of UPCOMING_COLUMNS) {
    const el = document.createElement('div');
    el.className = 'upcoming-card';
    el.innerHTML = `
      <div class="edition-kicker">${item.sectionLabel} · Forthcoming</div>
      <div class="upcoming-title">${item.title}</div>
      <p class="edition-card-desc">${item.description}</p>
    `;
    upcomingList.appendChild(el);
  }

  upcomingWrap.append(upcomingHead, upcomingList);
  section.append(intro, list, upcomingWrap);
  mainEl.appendChild(section);
}

function mountGame(game: GameDefinition): void {
  if (activeGame) {
    activeGame.destroy();
    activeGame = null;
  }
  currentRoute = game.id;
  updateMasthead(game.sectionLabel);
  document.title = `SquareWord — ${game.title}`;

  activeGame = game.mount(mainEl, {
    getTodayId: () => todayId,
    getPrefs: () => prefs,
    onStateUpdated: () => {
      updateMasthead(game.sectionLabel);
    },
    openKeepsakes: () => openKeepsakesModal(getAllSummaries(), prefs, showNotice),
    openHelp: () => openHelpModal(),
    showNotice,
  });
}

function resolveRoute(): void {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (!hash || hash === 'editions' || hash === 'home') {
    mountHomeMenu();
    return;
  }
  const found = getGameById(hash === 'proof' ? 'wordle' : hash);
  if (found) {
    mountGame(found);
  } else {
    mountHomeMenu();
  }
}

// Header controls.
app.querySelector('[data-nav="home"]')?.addEventListener('click', () => {
  window.location.hash = '#/';
  if (currentRoute !== 'home') {
    mountHomeMenu();
  }
});

app.querySelector('[data-open="keepsakes"]')?.addEventListener('click', () => {
  openKeepsakesModal(getAllSummaries(), prefs, showNotice);
});

app.querySelector('[data-open="help"]')?.addEventListener('click', () => {
  openHelpModal();
});

app.querySelector('[data-open="settings"]')?.addEventListener('click', () => {
  openSettingsModal(
    prefs,
    updatePrefs,
    () => {
      prefs = loadPrefs();
      setSoundEnabled(prefs.sound);
      document.documentElement.classList.toggle('high-contrast', prefs.highContrast);
      resolveRoute();
    },
    showNotice,
  );
});

window.addEventListener('hashchange', resolveRoute);

// Watch for midnight rollover even if the tab stays open overnight.
createMidnightWatcher(todayId, (newId, prevId) => {
  todayId = newId;
  if (currentRoute === 'home') {
    mountHomeMenu();
  } else if (activeGame) {
    updateMasthead(getGameById(currentRoute)?.sectionLabel || 'Daily Word');
    activeGame.onDateChange(newId, prevId);
  }
});

// Keep open tabs synchronized.
onCrossTabStorageChange(STORAGE_PREFIX, () => {
  prefs = loadPrefs();
  setSoundEnabled(prefs.sound);
  document.documentElement.classList.toggle('high-contrast', prefs.highContrast);
  if (currentRoute === 'home') {
    mountHomeMenu();
  } else {
    activeGame?.onExternalStorageChange();
  }
});

// Boot.
resolveRoute();
