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

const SITE_ORIGIN = 'https://squareword.vercel.app';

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
        <a class="masthead-title" href="/" data-nav-link="home">SquareWord</a>
        <div class="masthead-subtitle">Morning Editions &amp; Quiet Diversions</div>
      </div>
      <div class="masthead-dateline">
        <span data-dateline></span>
        <span class="dateline-tag" data-section-tag>Front Page</span>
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

function updateSeoHead(title: string, description: string, path: string): void {
  document.title = title;
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute('content', description);
  const canonEl = document.querySelector('link[rel="canonical"]');
  if (canonEl) canonEl.setAttribute('href', `${SITE_ORIGIN}${path}`);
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

function navigate(path: string): void {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (window.location.pathname !== clean || window.location.hash) {
    window.history.pushState({}, '', clean);
  }
  resolveRoute();
}

function mountHomeMenu(): void {
  if (activeGame) {
    activeGame.destroy();
    activeGame = null;
  }
  currentRoute = 'home';
  updateMasthead('Front Page');
  updateSeoHead(
    'SquareWord — Daily Wordle, Honeycomb & Mini Crossword',
    'Play daily Wordle, Honeycomb 7-letter hive, and Cross-Fold 5x5 mini crossword on SquareWord — calm newspaper puzzles saved in your browser.',
    '/',
  );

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
    card.href = `/${game.id}`;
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

  // Quiet editorial colophon section so search engines have meaningful crawlable copy.
  const about = document.createElement('article');
  about.className = 'editorial-about';
  about.innerHTML = `
    <h2 class="section-kicker">About SquareWord</h2>
    <p>
      SquareWord is a quiet, ad-free daily newspaper puzzle desk. Play a fresh five-letter
      <strong>Wordle</strong>, spell words from the seven-letter <strong>Honeycomb</strong> hive,
      or solve today’s 5×5 <strong>Cross-Fold</strong> mini crossword — with fast mental math and
      word-ladder columns on the way.
    </p>
    <p>
      Your progress is saved automatically in your browser until local midnight, and consecutive
      editions earn minimalist <em>Reader’s Proof</em> cards ready to share on Instagram Stories.
    </p>
  `;

  section.append(intro, list, upcomingWrap, about);
  mainEl.appendChild(section);
}

function mountGame(game: GameDefinition): void {
  if (activeGame) {
    activeGame.destroy();
    activeGame = null;
  }
  currentRoute = game.id;
  updateMasthead(game.sectionLabel);
  updateSeoHead(
    `${game.title} — SquareWord`,
    `${game.tagline} ${game.description}`,
    `/${game.id}`,
  );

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
  // Support legacy #/ links cleanly by normalizing into clean path URLs.
  if (window.location.hash.startsWith('#/')) {
    const hashRoute = window.location.hash.replace(/^#\/?/, '').trim();
    const target = !hashRoute || hashRoute === 'editions' || hashRoute === 'home'
      ? '/'
      : hashRoute === 'proof'
        ? '/wordle'
        : `/${hashRoute}`;
    window.history.replaceState({}, '', target);
  }

  const slug = window.location.pathname.replace(/^\/+|\/+$/g, '').trim();
  if (!slug || slug === 'editions' || slug === 'home') {
    mountHomeMenu();
    return;
  }
  const found = getGameById(slug === 'proof' ? 'wordle' : slug);
  if (found) {
    mountGame(found);
  } else {
    mountHomeMenu();
  }
}

// Intercept internal SPA links so navigation feels instant.
app.addEventListener('click', (event) => {
  const anchor = (event.target as HTMLElement | null)?.closest('a');
  if (!anchor) return;
  const href = anchor.getAttribute('href');
  if (!href || !href.startsWith('/')) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(href);
});

app.querySelector('[data-nav="home"]')?.addEventListener('click', () => {
  navigate('/');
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

window.addEventListener('popstate', resolveRoute);
window.addEventListener('hashchange', resolveRoute);

createMidnightWatcher(todayId, (newId, prevId) => {
  todayId = newId;
  if (currentRoute === 'home') {
    mountHomeMenu();
  } else if (activeGame) {
    updateMasthead(getGameById(currentRoute)?.sectionLabel || 'Daily Word');
    activeGame.onDateChange(newId, prevId);
  }
});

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

resolveRoute();
