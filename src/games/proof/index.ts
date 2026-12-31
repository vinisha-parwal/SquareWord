import {
  formatCountdown,
  getEditionNumber,
  getMsUntilNextMidnight,
} from '../../platform/edition';
import { getNextMilestone, type EarnedKeepsake } from '../../platform/milestones';
import type { GameDefinition, GameSummary, PlatformContext } from '../../platform/registry';
import { playGentleChime, playKeyTap, playStamp } from '../../platform/sound';
import {
  fetchGlobalWordleStats,
  reportWordleResult,
  type GlobalWordleStats,
} from './globalStats';
import { buildKeyboardStatuses, checkHardMode, evaluateGuess } from './evaluate';
import { fetchProofEdition, peekProofEdition, type ProofEdition } from './puzzle';
import {
  buildSpoilerFreeText,
  renderDailyProofCertificate,
  renderMilestoneCertificate,
} from './share';
import {
  MAX_GUESSES,
  PROOF_GAME_ID,
  WORD_LENGTH,
  loadAndReconcileProofState,
  loadProofStats,
  recordProofCompletion,
  saveProofGameState,
  type ProofGameState,
  type ProofStats,
} from './state';
import { VALID_GUESSES } from './validGuesses';
import { openCertificateModal } from '../../ui/certificateModal';

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

export const proofGame: GameDefinition = {
  id: PROOF_GAME_ID,
  title: 'Wordle',
  sectionLabel: 'Daily Word',
  tagline: 'Five letters, six tries, one morning sheet.',
  description:
    'Guess today’s five-letter word in six lines. Progress stays in your browser until midnight.',

  getSummary(todayId: string): GameSummary {
    const { state, stats } = loadAndReconcileProofState(todayId);
    const todayStatus =
      state.status === 'won'
        ? 'won'
        : state.status === 'lost'
          ? 'lost'
          : state.guesses.length > 0 || state.currentInput.length > 0
            ? 'in_progress'
            : 'not_started';

    const todayResultLabel =
      todayStatus === 'won'
        ? `Solved in ${state.guesses.length}/${MAX_GUESSES}`
        : todayStatus === 'lost'
          ? `Filed · X/${MAX_GUESSES}`
          : todayStatus === 'in_progress'
            ? `${state.guesses.length}/${MAX_GUESSES} lines written`
            : 'Unread edition';

    return {
      gameId: PROOF_GAME_ID,
      title: 'Wordle',
      sectionLabel: 'Daily Word',
      todayStatus,
      todayResultLabel,
      currentStreak: stats.currentStreak,
      maxStreak: stats.maxStreak,
      played: stats.played,
      won: stats.won,
      keepsakes: stats.keepsakes,
    };
  },

  mount(container: HTMLElement, ctx: PlatformContext) {
    let todayId = ctx.getTodayId();
    let edition: ProofEdition = peekProofEdition(todayId);
    let reconciled = loadAndReconcileProofState(todayId);
    let state: ProofGameState = reconciled.state;
    let stats: ProofStats = reconciled.stats;
    let revealingRow: number | null = null;
    let pendingRolloverId: string | null = null;
    let isLoading = true;
    let countdownTimer: number | undefined;
    let noticeTimer: number | undefined;
    let newlyEarnedKeepsake: EarnedKeepsake | null = null;
    let globalStats: GlobalWordleStats | null = null;
    let globalStatsLoadedFor: string | null = null;

    container.innerHTML = '';

    const root = document.createElement('section');
    root.className = 'proof-shell';
    root.setAttribute('aria-label', 'Wordle daily word puzzle');
    container.appendChild(root);

    // Optional quiet rollover banner (if tab was left open past midnight).
    const rolloverEl = document.createElement('div');
    rolloverEl.className = 'rollover-banner';
    rolloverEl.hidden = true;
    root.appendChild(rolloverEl);

    // Inline press message (toast-like, quiet, non-blocking).
    const toastEl = document.createElement('div');
    toastEl.className = 'press-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    root.appendChild(toastEl);

    // Compact edition meta strip.
    const metaBar = document.createElement('div');
    metaBar.className = 'proof-meta';
    root.appendChild(metaBar);

    // 6×5 letterpress grid.
    const boardWrap = document.createElement('div');
    boardWrap.className = 'board-wrap';
    const boardEl = document.createElement('div');
    boardEl.className = 'proof-board';
    boardEl.setAttribute('role', 'grid');
    boardEl.setAttribute('aria-label', 'Puzzle grid');
    boardWrap.appendChild(boardEl);
    root.appendChild(boardWrap);

    // Completed edition summary card (shown beneath grid once finished).
    const summaryEl = document.createElement('div');
    summaryEl.className = 'edition-complete-card';
    summaryEl.hidden = true;
    root.appendChild(summaryEl);

    // On-screen keyboard.
    const keyboardEl = document.createElement('div');
    keyboardEl.className = 'proof-keyboard';
    keyboardEl.setAttribute('role', 'group');
    keyboardEl.setAttribute('aria-label', 'On-screen keyboard');
    root.appendChild(keyboardEl);

    // Quiet yesterday slip tucked beneath the keyboard.
    const yesterdayEl = document.createElement('div');
    yesterdayEl.className = 'yesterday-slip';
    root.appendChild(yesterdayEl);

    const tileRefs: HTMLElement[][] = [];
    const rowRefs: HTMLElement[] = [];
    const keyRefs = new Map<string, HTMLButtonElement>();

    // Build grid DOM once.
    for (let r = 0; r < MAX_GUESSES; r += 1) {
      const row = document.createElement('div');
      row.className = 'proof-row';
      row.setAttribute('role', 'row');
      const rowTiles: HTMLElement[] = [];
      for (let c = 0; c < WORD_LENGTH; c += 1) {
        const tile = document.createElement('div');
        tile.className = 'proof-tile';
        tile.setAttribute('role', 'gridcell');
        row.appendChild(tile);
        rowTiles.push(tile);
      }
      boardEl.appendChild(row);
      rowRefs.push(row);
      tileRefs.push(rowTiles);
    }

    // Build keyboard DOM once.
    for (const rowKeys of KEY_ROWS) {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      for (const key of rowKeys) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = key === 'ENTER' || key === 'BACK' ? 'kb-key kb-wide' : 'kb-key';
        btn.dataset.key = key;
        if (key === 'BACK') {
          btn.textContent = '⌫';
          btn.setAttribute('aria-label', 'Backspace');
        } else if (key === 'ENTER') {
          btn.textContent = 'ENTER';
          btn.setAttribute('aria-label', 'Submit guess');
        } else {
          btn.textContent = key;
          btn.setAttribute('aria-label', key);
        }
        btn.addEventListener('click', () => {
          btn.blur();
          handleKey(key);
        });
        rowEl.appendChild(btn);
        keyRefs.set(key, btn);
      }
      keyboardEl.appendChild(rowEl);
    }

    function flashMessage(msg: string, duration = 2200): void {
      toastEl.textContent = msg;
      toastEl.classList.add('is-visible');
      if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => {
        toastEl.classList.remove('is-visible');
      }, duration);
    }

    function shakeRow(rowIndex: number): void {
      const row = rowRefs[rowIndex];
      if (!row) return;
      row.classList.remove('is-shaking');
      void row.offsetWidth;
      row.classList.add('is-shaking');
    }

    function renderMetaBar(): void {
      const edNo = String(Math.max(1, edition.edition)).padStart(2, '0');
      const strictLabel = stats.hardMode ? ' · STRICT PROOF' : '';
      const streakLabel =
        stats.currentStreak > 0 ? ` · ${stats.currentStreak}-DAY STREAK` : '';
      metaBar.innerHTML = '';

      const left = document.createElement('div');
      left.className = 'proof-meta-left';

      const back = document.createElement('a');
      back.href = '#/';
      back.className = 'back-to-menu';
      back.textContent = '← Puzzles';

      const edMeta = document.createElement('span');
      edMeta.textContent = `WORDLE NO. ${edNo}${strictLabel}${streakLabel}`;

      left.append(back, edMeta);

      const right = document.createElement('span');
      right.className = 'proof-meta-status';
      if (isLoading) {
        right.textContent = 'SETTING TYPE…';
      } else if (state.status === 'won') {
        right.textContent = `SOLVED ${state.guesses.length}/${MAX_GUESSES}`;
      } else if (state.status === 'lost') {
        right.textContent = `WORD: ${edition.solution}`;
      } else if (state.guesses.length > 0 || state.currentInput.length > 0) {
        right.textContent = 'SAVED IN BROWSER';
      } else {
        right.textContent = 'FIVE LETTERS · SIX LINES';
      }

      metaBar.append(left, right);
    }

    function renderBoard(): void {
      const kbStatus = buildKeyboardStatuses(state.guesses, edition.solution);

      for (let r = 0; r < MAX_GUESSES; r += 1) {
        const submitted = state.guesses[r];
        const isCurrent = state.status === 'in_progress' && r === state.guesses.length;
        const evals = submitted ? evaluateGuess(submitted, edition.solution) : null;

        for (let c = 0; c < WORD_LENGTH; c += 1) {
          const tile = tileRefs[r][c];
          tile.className = 'proof-tile';

          if (submitted && evals) {
            const ch = submitted[c];
            tile.textContent = ch;
            const status = evals[c];
            tile.classList.add(`is-${status}`);
            if (revealingRow === r) {
              tile.classList.add('is-revealing');
              tile.style.animationDelay = `${c * 90}ms`;
            } else {
              tile.style.animationDelay = '0ms';
            }
            tile.setAttribute(
              'aria-label',
              `${ch}, ${status === 'exact' ? 'correct position' : status === 'present' ? 'wrong position' : 'not in word'}`,
            );
          } else if (isCurrent && c < state.currentInput.length) {
            const ch = state.currentInput[c];
            tile.textContent = ch;
            tile.classList.add('is-filled');
            tile.style.animationDelay = '0ms';
            tile.setAttribute('aria-label', ch);
          } else {
            tile.textContent = '';
            tile.style.animationDelay = '0ms';
            tile.setAttribute('aria-label', 'empty');
          }
        }
      }

      // Update keyboard colors.
      for (const [key, btn] of keyRefs.entries()) {
        btn.classList.remove('is-exact', 'is-present', 'is-absent');
        if (key.length === 1) {
          const status = kbStatus[key];
          if (status) btn.classList.add(`is-${status}`);
        }
      }
    }

    function updateCountdown(): void {
      const el = summaryEl.querySelector('[data-countdown]');
      if (el) {
        el.textContent = formatCountdown(getMsUntilNextMidnight());
      }
    }

    function openDailyShare(): void {
      const prefs = ctx.getPrefs();
      const text = buildSpoilerFreeText(
        state,
        edition.solution,
        stats,
        prefs.highContrast,
      );
      openCertificateModal({
        title: `Wordle No. ${edition.edition} — Reader’s Proof`,
        subtitle: 'Download or share directly to your Instagram Story.',
        filename: `squareword-wordle-no-${edition.edition}.png`,
        shareText: text,
        render: (format) =>
          renderDailyProofCertificate(state, edition.solution, stats, {
            format,
            penName: prefs.penName,
            highContrast: prefs.highContrast,
          }),
        onNotice: ctx.showNotice,
      });
    }

    function openMilestoneShare(keepsake: EarnedKeepsake): void {
      const prefs = ctx.getPrefs();
      const text = `SQUAREWORD — ${keepsake.title} (${keepsake.days}-day streak on Wordle).`;
      openCertificateModal({
        title: `${keepsake.title} — Citation`,
        subtitle: `Awarded for ${keepsake.days} consecutive editions of Wordle.`,
        filename: `squareword-${keepsake.gameId}-${keepsake.days}-day-proof.png`,
        shareText: text,
        render: (format) =>
          renderMilestoneCertificate(keepsake, stats, {
            format,
            penName: prefs.penName,
            highContrast: prefs.highContrast,
          }),
        onNotice: ctx.showNotice,
      });
    }

    function renderSummaryCard(): void {
      if (state.status === 'in_progress') {
        summaryEl.hidden = true;
        if (countdownTimer !== undefined) {
          window.clearInterval(countdownTimer);
          countdownTimer = undefined;
        }
        return;
      }

      summaryEl.hidden = false;
      const won = state.status === 'won';
      const nextMilestone = getNextMilestone(stats.currentStreak);
      const winPct = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;

      summaryEl.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'complete-head';

      const eyebrow = document.createElement('div');
      eyebrow.className = 'complete-eyebrow';
      eyebrow.textContent = won
        ? `EDITION NO. ${edition.edition} · COMPLETE`
        : `EDITION NO. ${edition.edition} · FILED`;

      const heading = document.createElement('h2');
      heading.className = 'complete-title';
      heading.textContent = won
        ? `Solved in ${state.guesses.length} ${state.guesses.length === 1 ? 'line' : 'lines'}.`
        : `Today’s word was ${edition.solution}.`;

      head.append(eyebrow, heading);

      // Subtle milestone banner if just earned today.
      if (newlyEarnedKeepsake) {
        const msNote = document.createElement('div');
        msNote.className = 'milestone-strip';
        const copy = document.createElement('span');
        copy.innerHTML = `New stamp earned: <strong>${newlyEarnedKeepsake.title}</strong> (${newlyEarnedKeepsake.days}-day streak)`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-link';
        btn.textContent = 'View citation';
        const ks = newlyEarnedKeepsake;
        btn.addEventListener('click', () => openMilestoneShare(ks));
        msNote.append(copy, btn);
        head.appendChild(msNote);
      } else if (won && nextMilestone) {
        const progress = document.createElement('p');
        progress.className = 'complete-note';
        const remaining = nextMilestone.days - stats.currentStreak;
        progress.textContent = `${remaining} more ${remaining === 1 ? 'day' : 'days'} to earn the “${nextMilestone.title}” stamp.`;
        head.appendChild(progress);
      }

      // Quiet stats strip.
      const statRow = document.createElement('div');
      statRow.className = 'complete-stats';
      [
        { label: 'Played', value: String(stats.played) },
        { label: 'Solved', value: `${winPct}%` },
        { label: 'Streak', value: String(stats.currentStreak) },
        { label: 'Best', value: String(stats.maxStreak) },
      ].forEach((s) => {
        const cell = document.createElement('div');
        cell.className = 'complete-stat';
        const v = document.createElement('div');
        v.className = 'complete-stat-value';
        v.textContent = s.value;
        const l = document.createElement('div');
        l.className = 'complete-stat-label';
        l.textContent = s.label;
        cell.append(v, l);
        statRow.appendChild(cell);
      });

      // Actions.
      const actions = document.createElement('div');
      actions.className = 'complete-actions';

      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className = 'btn-ink';
      cardBtn.textContent = 'Share Reader’s Proof';
      cardBtn.addEventListener('click', openDailyShare);

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-outline';
      copyBtn.textContent = 'Copy Grid';
      copyBtn.addEventListener('click', async () => {
        const text = buildSpoilerFreeText(
          state,
          edition.solution,
          stats,
          ctx.getPrefs().highContrast,
        );
        try {
          await navigator.clipboard.writeText(text);
          ctx.showNotice('Spoiler-free grid copied to clipboard.');
        } catch {
          ctx.showNotice('Could not copy automatically — open Reader’s Proof to share.');
        }
      });

      actions.append(cardBtn, copyBtn);

      // Next edition countdown.
      const foot = document.createElement('div');
      foot.className = 'complete-footer';
      foot.innerHTML = `Next edition prints in <span class="mono" data-countdown>${formatCountdown(
        getMsUntilNextMidnight(),
      )}</span>`;

      summaryEl.append(head, statRow);

      // Optional global "Today's Readers" line breakdown (renders once Redis is attached).
      if (globalStats && globalStats.total > 0) {
        const readersWrap = document.createElement('div');
        readersWrap.className = 'global-readers';
        const rHead = document.createElement('div');
        rHead.className = 'section-kicker';
        rHead.textContent = `Today’s Readers · ${globalStats.total} ${globalStats.total === 1 ? 'entry' : 'entries'}`;
        readersWrap.appendChild(rHead);

        const maxCount = Math.max(1, ...globalStats.distribution, globalStats.failed);
        globalStats.distribution.forEach((cnt, idx) => {
          const isMine = won && state.guesses.length === idx + 1;
          const row = document.createElement('div');
          row.className = 'dist-row';
          const lbl = document.createElement('span');
          lbl.className = 'dist-label';
          lbl.textContent = String(idx + 1);
          const track = document.createElement('div');
          track.className = 'dist-track';
          const bar = document.createElement('div');
          bar.className = isMine
            ? 'dist-bar is-mine'
            : cnt > 0
              ? 'dist-bar is-nonzero'
              : 'dist-bar';
          bar.style.width = `${Math.max(cnt > 0 ? 10 : 3, Math.round((cnt / maxCount) * 100))}%`;
          bar.textContent = String(cnt);
          track.appendChild(bar);
          row.append(lbl, track);
          readersWrap.appendChild(row);
        });
        summaryEl.appendChild(readersWrap);
      }

      summaryEl.append(actions, foot);

      if (countdownTimer !== undefined) window.clearInterval(countdownTimer);
      countdownTimer = window.setInterval(updateCountdown, 1000);

      // Fetch global counts once per completed edition.
      if (globalStatsLoadedFor !== state.puzzleId) {
        globalStatsLoadedFor = state.puzzleId;
        void fetchGlobalWordleStats(state.puzzleId).then((res) => {
          if (res) {
            globalStats = res;
            renderSummaryCard();
          }
        });
      }
    }

    function renderYesterdaySlip(): void {
      yesterdayEl.innerHTML = '';
      if (!stats.previousEdition) return;

      const prevEd = peekProofEdition(stats.previousEdition.puzzleId);
      const details = document.createElement('details');
      details.className = 'yesterday-details';

      const summary = document.createElement('summary');
      const statusText =
        stats.previousEdition.status === 'won'
          ? `solved in ${stats.previousEdition.guessesCount}/${MAX_GUESSES}`
          : stats.previousEdition.status === 'lost'
            ? 'unsolved'
            : 'expired unfinished';
      summary.textContent = `Yesterday’s Edition (No. ${Math.max(1, prevEd.edition)}, ${statusText})`;

      const body = document.createElement('p');
      body.className = 'yesterday-answer';
      body.innerHTML = `The word was <strong>${prevEd.solution}</strong>.`;

      details.append(summary, body);
      yesterdayEl.appendChild(details);
    }

    function renderAll(): void {
      renderMetaBar();
      renderBoard();
      renderSummaryCard();
      renderYesterdaySlip();
    }

    function submitGuess(): void {
      if (isLoading || state.status !== 'in_progress') return;
      if (pendingRolloverId) {
        flashMessage('Today’s new edition is ready above.');
        return;
      }

      const guess = state.currentInput.toUpperCase();
      if (guess.length < WORD_LENGTH) {
        shakeRow(state.guesses.length);
        flashMessage('Need five letters.');
        return;
      }

      if (!VALID_GUESSES.has(guess)) {
        shakeRow(state.guesses.length);
        flashMessage('Not in our edition dictionary.');
        return;
      }

      if (stats.hardMode) {
        const error = checkHardMode(guess, state.guesses, edition.solution);
        if (error) {
          shakeRow(state.guesses.length);
          flashMessage(error);
          return;
        }
      }

      const rowIndex = state.guesses.length;
      state.guesses.push(guess);
      state.currentInput = '';
      revealingRow = rowIndex;
      playStamp();

      const won = guess === edition.solution;
      const lost = !won && state.guesses.length >= MAX_GUESSES;

      if (won || lost) {
        state.status = won ? 'won' : 'lost';
        state.completedAt = Date.now();
        saveProofGameState(state);

        const recorded = recordProofCompletion(
          stats,
          state.puzzleId,
          won,
          state.guesses.length,
        );
        stats = recorded.stats;
        newlyEarnedKeepsake = recorded.newKeepsake;

        if (won) {
          window.setTimeout(() => playGentleChime(), 420);
        }
        globalStatsLoadedFor = state.puzzleId;
        void reportWordleResult(state.puzzleId, won, state.guesses.length).then((res) => {
          if (res) {
            globalStats = res;
            renderSummaryCard();
          }
        });
        ctx.onStateUpdated();
      } else {
        saveProofGameState(state);
      }

      renderAll();
      window.setTimeout(() => {
        revealingRow = null;
      }, 650);
    }

    function handleKey(rawKey: string): void {
      if (isLoading || state.status !== 'in_progress') return;
      const key = rawKey.toUpperCase();

      if (key === 'ENTER') {
        submitGuess();
        return;
      }

      if (key === 'BACK' || key === 'BACKSPACE') {
        if (state.currentInput.length > 0) {
          state.currentInput = state.currentInput.slice(0, -1);
          saveProofGameState(state);
          playKeyTap();
          renderBoard();
          renderMetaBar();
        }
        return;
      }

      if (/^[A-Z]$/.test(key) && state.currentInput.length < WORD_LENGTH) {
        state.currentInput += key;
        saveProofGameState(state);
        playKeyTap();
        const activeTile = tileRefs[state.guesses.length]?.[state.currentInput.length - 1];
        renderBoard();
        renderMetaBar();
        if (activeTile) {
          activeTile.classList.remove('is-popping');
          void activeTile.offsetWidth;
          activeTile.classList.add('is-popping');
        }
      }
    }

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
      // Don't hijack typing when a modal drawer is open.
      if (document.body.classList.contains('modal-open')) return;

      if (event.key === 'Enter') {
        event.preventDefault();
        handleKey('ENTER');
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        handleKey('BACK');
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        handleKey(event.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    async function loadEditionFor(dateId: string): Promise<void> {
      isLoading = true;
      renderMetaBar();
      try {
        edition = await fetchProofEdition(dateId);
      } catch {
        flashMessage('Could not load today’s edition.');
      } finally {
        isLoading = false;
        renderAll();
      }
    }

    function openFreshEdition(newDateId: string): void {
      todayId = newDateId;
      pendingRolloverId = null;
      newlyEarnedKeepsake = null;
      globalStats = null;
      globalStatsLoadedFor = null;
      rolloverEl.hidden = true;
      reconciled = loadAndReconcileProofState(todayId);
      state = reconciled.state;
      stats = reconciled.stats;
      void loadEditionFor(todayId);
      ctx.onStateUpdated();
    }

    function showRolloverBanner(newDateId: string): void {
      pendingRolloverId = newDateId;
      rolloverEl.hidden = false;
      rolloverEl.innerHTML = '';

      const text = document.createElement('span');
      text.textContent = `A new edition (No. ${getEditionNumber(newDateId)}) is off the press.`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-link';
      btn.textContent = 'Open today’s sheet';
      btn.addEventListener('click', () => openFreshEdition(newDateId));

      rolloverEl.append(text, btn);
    }

    // Initial render + fetch static JSON edition.
    if (reconciled.didExpire) {
      flashMessage('Yesterday’s edition expired. Fresh sheet ready.', 3200);
    }
    renderAll();
    void loadEditionFor(todayId);

    return {
      onDateChange(newDateId: string) {
        if (newDateId === todayId) return;
        // If today's board is completely untouched, swap seamlessly;
        // otherwise invite the reader calmly so nothing is wiped mid-thought.
        if (state.guesses.length === 0 && state.currentInput.length === 0) {
          openFreshEdition(newDateId);
        } else {
          showRolloverBanner(newDateId);
        }
      },
      onExternalStorageChange() {
        const next = loadAndReconcileProofState(todayId);
        state = next.state;
        stats = next.stats;
        renderAll();
      },
      onPrefsChange() {
        // Reload stats in case Hard Mode was toggled in the desk drawer.
        stats = loadProofStats();
        renderAll();
      },
      destroy() {
        window.removeEventListener('keydown', onKeyDown);
        if (countdownTimer !== undefined) window.clearInterval(countdownTimer);
        if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
      },
    };
  },
};
