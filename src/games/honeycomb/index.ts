import type {
  GameDefinition,
  GameSummary,
  PlatformContext,
} from '../../platform/registry';
import { playGentleChime, playKeyTap, playStamp } from '../../platform/sound';
import { openCertificateModal } from '../../ui/certificateModal';
import {
  fetchHoneycombEdition,
  peekHoneycombEdition,
  type HoneycombEdition,
} from './puzzle';
import { buildHoneycombShareText, renderHoneycombCertificate } from './share';
import {
  DAILY_TARGET_WORDS,
  HONEYCOMB_GAME_ID,
  getRankForScore,
  loadAndReconcileHoneycombState,
  loadHoneycombStats,
  recordHoneycombWord,
  saveHoneycombState,
  scoreHoneycombWord,
  type HoneycombGameState,
  type HoneycombStats,
} from './state';

/** SVG flat-top hexagon points centered at (50, 44). */
function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export const honeycombGame: GameDefinition = {
  id: HONEYCOMB_GAME_ID,
  title: 'Honeycomb',
  sectionLabel: 'Daily Hive',
  tagline: 'Seven letters, one center mark, 4+ letter words.',
  description:
    'Form words of four or more letters using today’s seven-letter hive. Every word must include the center letter; reuse letters freely.',

  getSummary(todayId: string): GameSummary {
    const edition = peekHoneycombEdition(todayId);
    const { state, stats } = loadAndReconcileHoneycombState(todayId, edition.outer);
    const rank = getRankForScore(state.score, edition.maxScore);
    const todayStatus =
      state.completedGoal || rank.current.label === 'Genius'
        ? 'won'
        : state.foundWords.length > 0 || state.currentInput.length > 0
          ? 'in_progress'
          : 'not_started';

    const todayResultLabel =
      state.foundWords.length > 0
        ? `${rank.current.label} · ${state.foundWords.length} words`
        : 'Unread hive';

    return {
      gameId: HONEYCOMB_GAME_ID,
      title: 'Honeycomb',
      sectionLabel: 'Daily Hive',
      todayStatus,
      todayResultLabel,
      currentStreak: stats.currentStreak,
      maxStreak: stats.maxStreak,
      played: stats.played,
      won: stats.completedDays,
      keepsakes: stats.keepsakes,
    };
  },

  mount(container: HTMLElement, ctx: PlatformContext) {
    let todayId = ctx.getTodayId();
    let edition: HoneycombEdition = peekHoneycombEdition(todayId);
    let reconciled = loadAndReconcileHoneycombState(todayId, edition.outer);
    let state: HoneycombGameState = reconciled.state;
    let stats: HoneycombStats = reconciled.stats;
    let validSet = new Set(edition.words);
    let pendingRolloverId: string | null = null;
    let noticeTimer: number | undefined;
    let isLoading = true;

    container.innerHTML = '';

    const root = document.createElement('section');
    root.className = 'hive-shell';
    root.setAttribute('aria-label', 'Honeycomb daily word puzzle');
    container.appendChild(root);

    const rolloverEl = document.createElement('div');
    rolloverEl.className = 'rollover-banner';
    rolloverEl.hidden = true;
    root.appendChild(rolloverEl);

    const metaBar = document.createElement('div');
    metaBar.className = 'proof-meta hive-meta';
    root.appendChild(metaBar);

    // Rank progress strip.
    const progressEl = document.createElement('div');
    progressEl.className = 'hive-progress';
    root.appendChild(progressEl);

    // Inline feedback toast.
    const toastEl = document.createElement('div');
    toastEl.className = 'press-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    root.appendChild(toastEl);

    // Current word input display.
    const inputWrap = document.createElement('div');
    inputWrap.className = 'hive-input-display';
    inputWrap.setAttribute('aria-live', 'polite');
    root.appendChild(inputWrap);

    // SVG 7-letter Honeycomb hive.
    const hiveWrap = document.createElement('div');
    hiveWrap.className = 'hive-svg-wrap';
    root.appendChild(hiveWrap);

    // Action row: Delete / Shuffle / Enter.
    const controls = document.createElement('div');
    controls.className = 'hive-controls';
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-outline';
    delBtn.textContent = 'Delete';

    const shuffleBtn = document.createElement('button');
    shuffleBtn.type = 'button';
    shuffleBtn.className = 'btn-outline hive-shuffle-btn';
    shuffleBtn.textContent = 'Shuffle';

    const enterBtn = document.createElement('button');
    enterBtn.type = 'button';
    enterBtn.className = 'btn-ink';
    enterBtn.textContent = 'Enter';
    controls.append(delBtn, shuffleBtn, enterBtn);
    root.appendChild(controls);

    // Found words ledger + share button.
    const ledgerEl = document.createElement('div');
    ledgerEl.className = 'hive-ledger';
    root.appendChild(ledgerEl);

    function flashMessage(msg: string, duration = 2000): void {
      toastEl.textContent = msg;
      toastEl.classList.add('is-visible');
      if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => {
        toastEl.classList.remove('is-visible');
      }, duration);
    }

    function shakeInput(): void {
      inputWrap.classList.remove('is-shaking');
      void inputWrap.offsetWidth;
      inputWrap.classList.add('is-shaking');
    }

    function renderMetaBar(): void {
      const edNo = String(Math.max(1, edition.edition)).padStart(2, '0');
      metaBar.innerHTML = '';

      const left = document.createElement('div');
      left.className = 'proof-meta-left';

      const back = document.createElement('a');
      back.href = '#/';
      back.className = 'back-to-menu';
      back.textContent = '← Puzzles';

      const label = document.createElement('span');
      const streak = stats.currentStreak > 0 ? ` · ${stats.currentStreak}-DAY STREAK` : '';
      label.textContent = `HONEYCOMB NO. ${edNo}${streak}`;
      left.append(back, label);

      const right = document.createElement('span');
      right.className = 'proof-meta-status';
      right.textContent = isLoading
        ? 'SETTING TYPE…'
        : state.completedGoal
          ? `GOAL MET · ${state.foundWords.length} WORDS`
          : `GOAL: ${DAILY_TARGET_WORDS} WORDS`;

      metaBar.append(left, right);
    }

    function renderProgress(): void {
      const rank = getRankForScore(state.score, edition.maxScore);
      const nextNote = rank.next
        ? `${rank.next.threshold - state.score} pts to ${rank.next.label}`
        : 'Genius reached';

      progressEl.innerHTML = `
        <div class="hive-progress-top">
          <span class="hive-rank-label">${rank.current.label}</span>
          <span class="hive-rank-meta">${state.score} pts · ${nextNote}</span>
        </div>
        <div class="hive-progress-track">
          <div class="hive-progress-fill" style="width: ${rank.pct}%"></div>
        </div>
      `;
    }

    function renderInput(): void {
      inputWrap.innerHTML = '';
      if (!state.currentInput) {
        const placeholder = document.createElement('span');
        placeholder.className = 'hive-placeholder';
        placeholder.textContent = 'Type or tap letters…';
        inputWrap.appendChild(placeholder);
        return;
      }

      const allowed = new Set([edition.center, ...edition.outer]);
      for (const ch of state.currentInput) {
        const span = document.createElement('span');
        span.textContent = ch;
        if (ch === edition.center) span.className = 'is-center-char';
        else if (!allowed.has(ch)) span.className = 'is-invalid-char';
        inputWrap.appendChild(span);
      }
    }

    function renderHive(): void {
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 260 250');
      svg.setAttribute('class', 'hive-svg');
      svg.setAttribute('role', 'group');
      svg.setAttribute('aria-label', 'Seven-letter honeycomb');

      const r = 41;
      const cx = 130;
      const cy = 125;
      const dist = 76;

      // 6 outer positions around the flat-top center hex.
      const positions: [number, number][] = [
        [cx, cy - dist],
        [cx + dist * Math.cos(Math.PI / 6), cy - dist * Math.sin(Math.PI / 6)],
        [cx + dist * Math.cos(Math.PI / 6), cy + dist * Math.sin(Math.PI / 6)],
        [cx, cy + dist],
        [cx - dist * Math.cos(Math.PI / 6), cy + dist * Math.sin(Math.PI / 6)],
        [cx - dist * Math.cos(Math.PI / 6), cy - dist * Math.sin(Math.PI / 6)],
      ];

      const makeCell = (
        x: number,
        y: number,
        letter: string,
        isCenter: boolean,
      ) => {
        const g = document.createElementNS(svgNS, 'g');
        g.setAttribute('class', isCenter ? 'hex-cell is-center' : 'hex-cell');
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.setAttribute(
          'aria-label',
          isCenter ? `${letter}, required center letter` : letter,
        );

        const poly = document.createElementNS(svgNS, 'polygon');
        poly.setAttribute('points', hexPoints(x, y, r));

        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', String(x));
        text.setAttribute('y', String(y + 1));
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.textContent = letter;

        g.append(poly, text);
        g.addEventListener('click', () => addLetter(letter));
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            addLetter(letter);
          }
        });
        return g;
      };

      svg.appendChild(makeCell(cx, cy, edition.center, true));
      state.outerOrder.forEach((letter, idx) => {
        const [px, py] = positions[idx];
        svg.appendChild(makeCell(px, py, letter, false));
      });

      hiveWrap.innerHTML = '';
      hiveWrap.appendChild(svg);
    }

    function openShare(): void {
      const prefs = ctx.getPrefs();
      const text = buildHoneycombShareText(state, edition);
      openCertificateModal({
        title: `Honeycomb No. ${edition.edition} — Reader’s Proof`,
        subtitle: 'Download or share directly to your Instagram Story.',
        filename: `squareword-honeycomb-no-${edition.edition}.png`,
        shareText: text,
        render: (format) =>
          renderHoneycombCertificate(state, edition, stats, {
            format,
            penName: prefs.penName,
            highContrast: prefs.highContrast,
          }),
        onNotice: ctx.showNotice,
      });
    }

    function renderLedger(): void {
      ledgerEl.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'hive-ledger-head';

      const countText = document.createElement('span');
      countText.className = 'section-kicker';
      countText.style.marginBottom = '0';
      countText.textContent =
        state.foundWords.length === 0
          ? 'No words logged yet'
          : `${state.foundWords.length} ${state.foundWords.length === 1 ? 'word' : 'words'} found`;

      head.appendChild(countText);

      if (state.foundWords.length > 0) {
        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'btn-link';
        shareBtn.textContent = 'Share Reader’s Proof';
        shareBtn.addEventListener('click', openShare);
        head.appendChild(shareBtn);
      }

      ledgerEl.appendChild(head);

      if (state.foundWords.length > 0) {
        const wordsWrap = document.createElement('div');
        wordsWrap.className = 'hive-words-list';
        for (const word of [...state.foundWords].sort()) {
          const chip = document.createElement('span');
          const isPg = edition.pangrams.includes(word);
          chip.className = isPg ? 'hive-word-chip is-pangram' : 'hive-word-chip';
          chip.textContent = isPg ? `${word} ★` : word;
          wordsWrap.appendChild(chip);
        }
        ledgerEl.appendChild(wordsWrap);
      }
    }

    function renderAll(): void {
      renderMetaBar();
      renderProgress();
      renderInput();
      renderHive();
      renderLedger();
    }

    function addLetter(letter: string): void {
      if (isLoading || pendingRolloverId) return;
      if (state.currentInput.length >= 18) return;
      state.currentInput += letter.toUpperCase();
      saveHoneycombState(state);
      playKeyTap();
      renderInput();
    }

    function removeLetter(): void {
      if (state.currentInput.length === 0) return;
      state.currentInput = state.currentInput.slice(0, -1);
      saveHoneycombState(state);
      playKeyTap();
      renderInput();
    }

    function shuffleOuter(): void {
      const next = [...state.outerOrder];
      for (let i = next.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      state.outerOrder = next;
      saveHoneycombState(state);
      playKeyTap();
      renderHive();
    }

    function submitWord(): void {
      if (isLoading) return;
      if (pendingRolloverId) {
        flashMessage('Today’s new hive is ready above.');
        return;
      }

      const word = state.currentInput.trim().toUpperCase();
      state.currentInput = '';
      saveHoneycombState(state);

      if (word.length === 0) {
        renderInput();
        return;
      }
      if (word.length < 4) {
        shakeInput();
        flashMessage('Too short — at least 4 letters.');
        renderInput();
        return;
      }
      if (!word.includes(edition.center)) {
        shakeInput();
        flashMessage(`Must contain center letter ${edition.center}.`);
        renderInput();
        return;
      }
      const allowed = new Set([edition.center, ...edition.outer]);
      for (const ch of word) {
        if (!allowed.has(ch)) {
          shakeInput();
          flashMessage('Use only today’s hive letters.');
          renderInput();
          return;
        }
      }
      if (state.foundWords.includes(word)) {
        shakeInput();
        flashMessage('Already found.');
        renderInput();
        return;
      }
      if (!validSet.has(word)) {
        shakeInput();
        flashMessage('Not in our hive word list.');
        renderInput();
        return;
      }

      const isPg = edition.pangrams.includes(word);
      const pts = scoreHoneycombWord(word, edition.pangrams);
      const isFirstWordToday = state.foundWords.length === 0;
      state.foundWords.push(word);
      state.score += pts;

      const justHitGoal =
        !state.completedGoal && state.foundWords.length >= DAILY_TARGET_WORDS;
      if (justHitGoal) {
        state.completedGoal = true;
      }
      saveHoneycombState(state);

      const rec = recordHoneycombWord(
        stats,
        state.puzzleId,
        isPg,
        isFirstWordToday,
        justHitGoal,
      );
      stats = rec.stats;

      if (isPg) {
        playGentleChime();
        flashMessage(`Pangram! +${pts} pts`, 2800);
      } else if (justHitGoal) {
        playGentleChime();
        flashMessage(
          rec.newKeepsake
            ? `Daily goal met! Earned “${rec.newKeepsake.title}”.`
            : `Daily goal met! ${DAILY_TARGET_WORDS} words found.`,
          3000,
        );
      } else {
        playStamp();
        flashMessage(`Nice! +${pts} ${pts === 1 ? 'pt' : 'pts'}`, 1600);
      }

      renderAll();
      ctx.onStateUpdated();
    }

    delBtn.addEventListener('click', () => {
      delBtn.blur();
      removeLetter();
    });
    shuffleBtn.addEventListener('click', () => {
      shuffleBtn.blur();
      shuffleOuter();
    });
    enterBtn.addEventListener('click', () => {
      enterBtn.blur();
      submitWord();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.body.classList.contains('modal-open')) return;

      if (event.key === 'Enter') {
        event.preventDefault();
        submitWord();
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        removeLetter();
      } else if (event.key === ' ') {
        event.preventDefault();
        shuffleOuter();
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        addLetter(event.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    async function loadEditionFor(dateId: string): Promise<void> {
      isLoading = true;
      renderMetaBar();
      try {
        edition = await fetchHoneycombEdition(dateId);
        validSet = new Set(edition.words);
        reconciled = loadAndReconcileHoneycombState(dateId, edition.outer);
        state = reconciled.state;
        stats = reconciled.stats;
      } finally {
        isLoading = false;
        renderAll();
      }
    }

    function openFreshEdition(newDateId: string): void {
      todayId = newDateId;
      pendingRolloverId = null;
      rolloverEl.hidden = true;
      void loadEditionFor(newDateId);
      ctx.onStateUpdated();
    }

    function showRolloverBanner(newDateId: string): void {
      pendingRolloverId = newDateId;
      rolloverEl.hidden = false;
      rolloverEl.innerHTML = '';
      const span = document.createElement('span');
      span.textContent = 'A new Honeycomb edition is off the press.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-link';
      btn.textContent = 'Open today’s hive';
      btn.addEventListener('click', () => openFreshEdition(newDateId));
      rolloverEl.append(span, btn);
    }

    renderAll();
    void loadEditionFor(todayId);

    return {
      onDateChange(newDateId: string) {
        if (newDateId === todayId) return;
        if (state.foundWords.length === 0 && state.currentInput.length === 0) {
          openFreshEdition(newDateId);
        } else {
          showRolloverBanner(newDateId);
        }
      },
      onExternalStorageChange() {
        const next = loadAndReconcileHoneycombState(todayId, edition.outer);
        state = next.state;
        stats = next.stats;
        renderAll();
      },
      onPrefsChange() {
        stats = loadHoneycombStats();
        renderAll();
      },
      destroy() {
        window.removeEventListener('keydown', onKeyDown);
        if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
      },
    };
  },
};
