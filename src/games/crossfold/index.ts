import type {
  GameDefinition,
  GameSummary,
  PlatformContext,
} from '../../platform/registry';
import { playGentleChime, playKeyTap } from '../../platform/sound';
import { openCertificateModal } from '../../ui/certificateModal';
import {
  fetchCrossFoldEdition,
  peekCrossFoldEdition,
  type CrossFoldEdition,
} from './puzzle';
import { buildCrossFoldShareText, renderCrossFoldCertificate } from './share';
import {
  CROSSFOLD_GAME_ID,
  formatElapsed,
  loadAndReconcileCrossFoldState,
  loadCrossFoldStats,
  recordCrossFoldSolve,
  saveCrossFoldState,
  type CrossFoldGameState,
  type CrossFoldStats,
} from './state';
import type { CrossFoldClue } from './puzzles';

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

type Direction = 'across' | 'down';

export const crossfoldGame: GameDefinition = {
  id: CROSSFOLD_GAME_ID,
  title: 'Cross-Fold',
  sectionLabel: 'Mini Crossword',
  tagline: 'A crisp 5×5 newspaper crossword.',
  description:
    'Fill the 5×5 mini crossword using the Across and Down clues. Progress and timer stay saved in your browser.',

  getSummary(todayId: string): GameSummary {
    const { state, stats } = loadAndReconcileCrossFoldState(todayId);
    const hasProgress = state.entries.some((row) => row.some((ch) => ch !== ''));
    const todayStatus = state.solved
      ? 'won'
      : hasProgress
        ? 'in_progress'
        : 'not_started';

    const todayResultLabel = state.solved
      ? `Solved in ${formatElapsed(state.elapsedSeconds)}`
      : hasProgress
        ? `In progress · ${formatElapsed(state.elapsedSeconds)}`
        : 'Unread crossword';

    return {
      gameId: CROSSFOLD_GAME_ID,
      title: 'Cross-Fold',
      sectionLabel: 'Mini Crossword',
      todayStatus,
      todayResultLabel,
      currentStreak: stats.currentStreak,
      maxStreak: stats.maxStreak,
      played: stats.played,
      won: stats.solved,
      keepsakes: stats.keepsakes,
    };
  },

  mount(container: HTMLElement, ctx: PlatformContext) {
    let todayId = ctx.getTodayId();
    let edition: CrossFoldEdition = peekCrossFoldEdition(todayId);
    let reconciled = loadAndReconcileCrossFoldState(todayId);
    let state: CrossFoldGameState = reconciled.state;
    let stats: CrossFoldStats = reconciled.stats;
    let activeRow = 0;
    let activeCol = 2; // First white cell on staircase grids.
    let direction: Direction = 'across';
    let pendingRolloverId: string | null = null;
    let wrongFlash = new Set<string>();
    let timerInterval: number | undefined;
    let noticeTimer: number | undefined;

    function selectFirstOpenCell(): void {
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          if (edition.grid[r][c] !== '#') {
            activeRow = r;
            activeCol = c;
            return;
          }
        }
      }
    }
    selectFirstOpenCell();

    container.innerHTML = '';

    const root = document.createElement('section');
    root.className = 'cf-shell';
    root.setAttribute('aria-label', 'Cross-Fold 5 by 5 mini crossword');
    container.appendChild(root);

    const rolloverEl = document.createElement('div');
    rolloverEl.className = 'rollover-banner';
    rolloverEl.hidden = true;
    root.appendChild(rolloverEl);

    const metaBar = document.createElement('div');
    metaBar.className = 'proof-meta cf-meta';
    root.appendChild(metaBar);

    const toastEl = document.createElement('div');
    toastEl.className = 'press-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    root.appendChild(toastEl);

    // Active clue bar right above the 5x5 grid.
    const clueBar = document.createElement('div');
    clueBar.className = 'cf-active-clue';
    root.appendChild(clueBar);

    // 5x5 grid.
    const gridEl = document.createElement('div');
    gridEl.className = 'cf-grid';
    gridEl.setAttribute('role', 'grid');
    root.appendChild(gridEl);

    // Utility buttons (Check / Share if solved).
    const utilRow = document.createElement('div');
    utilRow.className = 'cf-utils';
    root.appendChild(utilRow);

    // Across & Down clue lists.
    const cluesWrap = document.createElement('div');
    cluesWrap.className = 'cf-clues-wrap';
    root.appendChild(cluesWrap);

    // Compact on-screen keyboard for mobile.
    const keyboardEl = document.createElement('div');
    keyboardEl.className = 'proof-keyboard cf-keyboard';
    root.appendChild(keyboardEl);

    for (const rowKeys of KEY_ROWS) {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      for (const key of rowKeys) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = key === 'BACK' ? 'kb-key kb-wide' : 'kb-key';
        btn.textContent = key === 'BACK' ? '⌫' : key;
        btn.setAttribute('aria-label', key === 'BACK' ? 'Backspace' : key);
        btn.addEventListener('click', () => {
          btn.blur();
          if (key === 'BACK') handleBackspace();
          else handleLetter(key);
        });
        rowEl.appendChild(btn);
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

    function getActiveClue(): CrossFoldClue | undefined {
      const list = direction === 'across' ? edition.across : edition.down;
      return list.find((cl) => {
        if (direction === 'across') {
          return (
            cl.row === activeRow &&
            activeCol >= cl.col &&
            activeCol < cl.col + cl.answer.length
          );
        }
        return (
          cl.col === activeCol &&
          activeRow >= cl.row &&
          activeRow < cl.row + cl.answer.length
        );
      });
    }

    function isCellInActiveWord(r: number, c: number): boolean {
      const clue = getActiveClue();
      if (!clue) return false;
      if (direction === 'across') {
        return r === clue.row && c >= clue.col && c < clue.col + clue.answer.length;
      }
      return c === clue.col && r >= clue.row && r < clue.row + clue.answer.length;
    }

    function renderMetaBar(): void {
      const edNo = String(Math.max(1, edition.edition)).padStart(2, '0');
      const streak = stats.currentStreak > 0 ? ` · ${stats.currentStreak}-DAY STREAK` : '';
      metaBar.innerHTML = '';

      const left = document.createElement('div');
      left.className = 'proof-meta-left';
      const back = document.createElement('a');
      back.href = '/';
      back.className = 'back-to-menu';
      back.textContent = '← Puzzles';
      const lbl = document.createElement('span');
      lbl.textContent = `CROSS-FOLD NO. ${edNo}${streak}`;
      left.append(back, lbl);

      const right = document.createElement('span');
      right.className = 'proof-meta-status';
      right.dataset.timer = '1';
      right.textContent = state.solved
        ? `SOLVED · ${formatElapsed(state.elapsedSeconds)}`
        : formatElapsed(state.elapsedSeconds);

      metaBar.append(left, right);
    }

    function renderClueBar(): void {
      const clue = getActiveClue();
      if (!clue) {
        clueBar.textContent = '';
        return;
      }
      const dirTag = direction === 'across' ? 'A' : 'D';
      clueBar.innerHTML = `<span class="cf-clue-badge">${clue.num}${dirTag}</span> <span class="cf-clue-text">${clue.clue}</span>`;
    }

    function renderGrid(): void {
      gridEl.innerHTML = '';
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          const cell = document.createElement('button');
          cell.type = 'button';
          if (edition.grid[r][c] === '#') {
            cell.className = 'cf-cell is-block';
            cell.disabled = true;
            cell.setAttribute('aria-hidden', 'true');
            gridEl.appendChild(cell);
            continue;
          }

          const isSelected = r === activeRow && c === activeCol;
          const inWord = isCellInActiveWord(r, c);
          const isWrong = wrongFlash.has(`${r},${c}`);
          cell.className = [
            'cf-cell',
            inWord ? 'is-in-word' : '',
            isSelected ? 'is-selected' : '',
            state.solved ? 'is-solved' : '',
            isWrong ? 'is-wrong' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const num = edition.numbers[r]?.[c];
          if (num) {
            const numSpan = document.createElement('span');
            numSpan.className = 'cf-cell-num';
            numSpan.textContent = String(num);
            cell.appendChild(numSpan);
          }

          const valSpan = document.createElement('span');
          valSpan.className = 'cf-cell-val';
          valSpan.textContent = state.entries[r][c] || '';
          cell.appendChild(valSpan);

          cell.addEventListener('click', () => {
            if (r === activeRow && c === activeCol) {
              direction = direction === 'across' ? 'down' : 'across';
            } else {
              activeRow = r;
              activeCol = c;
            }
            renderAll();
          });

          gridEl.appendChild(cell);
        }
      }
    }

    function renderUtils(): void {
      utilRow.innerHTML = '';
      if (state.solved) {
        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'btn-ink';
        shareBtn.textContent = 'Share Reader’s Proof';
        shareBtn.addEventListener('click', () => {
          const prefs = ctx.getPrefs();
          openCertificateModal({
            title: `Cross-Fold No. ${edition.edition} — Reader’s Proof`,
            subtitle: 'Download or share directly to your Instagram Story.',
            filename: `squareword-crossfold-no-${edition.edition}.png`,
            shareText: buildCrossFoldShareText(state),
            render: (format) =>
              renderCrossFoldCertificate(state, edition, stats, {
                format,
                penName: prefs.penName,
                highContrast: prefs.highContrast,
              }),
            onNotice: ctx.showNotice,
          });
        });

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn-outline';
        copyBtn.textContent = 'Copy Result';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(buildCrossFoldShareText(state));
            ctx.showNotice('Copied Cross-Fold result.');
          } catch {
            ctx.showNotice('Could not copy automatically.');
          }
        });
        utilRow.append(shareBtn, copyBtn);
        return;
      }

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'btn-outline';
      checkBtn.textContent = 'Check Grid';
      checkBtn.addEventListener('click', () => {
        wrongFlash = new Set<string>();
        let filled = 0;
        for (let r = 0; r < 5; r += 1) {
          for (let c = 0; c < 5; c += 1) {
            if (edition.grid[r][c] === '#') continue;
            const entered = state.entries[r][c];
            if (entered) {
              filled += 1;
              if (entered !== edition.grid[r][c]) {
                wrongFlash.add(`${r},${c}`);
              }
            }
          }
        }
        state.usedCheck = true;
        saveCrossFoldState(state);
        if (filled === 0) {
          flashMessage('Fill in a few letters first.');
        } else if (wrongFlash.size === 0) {
          flashMessage('Everything entered so far looks right.');
        } else {
          flashMessage(`${wrongFlash.size} ${wrongFlash.size === 1 ? 'letter' : 'letters'} need another look.`);
        }
        renderGrid();
      });

      const dirBtn = document.createElement('button');
      dirBtn.type = 'button';
      dirBtn.className = 'btn-outline';
      dirBtn.textContent = direction === 'across' ? 'Direction: Across' : 'Direction: Down';
      dirBtn.addEventListener('click', () => {
        direction = direction === 'across' ? 'down' : 'across';
        renderAll();
      });

      utilRow.append(dirBtn, checkBtn);
    }

    function renderClues(): void {
      cluesWrap.innerHTML = '';
      const active = getActiveClue();

      const buildCol = (title: string, dir: Direction, list: CrossFoldClue[]) => {
        const col = document.createElement('div');
        col.className = 'cf-clue-col';
        const head = document.createElement('div');
        head.className = 'section-kicker';
        head.textContent = title;
        col.appendChild(head);

        for (const cl of list) {
          const btn = document.createElement('button');
          btn.type = 'button';
          const isActive = direction === dir && active?.num === cl.num;
          btn.className = isActive ? 'cf-clue-item is-active' : 'cf-clue-item';
          btn.innerHTML = `<span class="cf-clue-num">${cl.num}.</span> <span>${cl.clue}</span>`;
          btn.addEventListener('click', () => {
            direction = dir;
            activeRow = cl.row;
            activeCol = cl.col;
            renderAll();
          });
          col.appendChild(btn);
        }
        return col;
      };

      cluesWrap.append(
        buildCol('Across', 'across', edition.across),
        buildCol('Down', 'down', edition.down),
      );
    }

    function renderAll(): void {
      renderMetaBar();
      renderClueBar();
      renderGrid();
      renderUtils();
      renderClues();
    }

    function checkSolved(): void {
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          if (edition.grid[r][c] === '#') continue;
          if (state.entries[r][c] !== edition.grid[r][c]) return;
        }
      }
      state.solved = true;
      saveCrossFoldState(state);
      const rec = recordCrossFoldSolve(stats, state.puzzleId, state.elapsedSeconds);
      stats = rec.stats;
      playGentleChime();
      flashMessage(
        rec.newKeepsake
          ? `Solved! Earned “${rec.newKeepsake.title}”.`
          : `Crossword solved in ${formatElapsed(state.elapsedSeconds)}!`,
        3000,
      );
      ctx.onStateUpdated();
    }

    function stepCursor(delta: 1 | -1): void {
      if (direction === 'across') {
        let nc = activeCol + delta;
        if (nc >= 0 && nc < 5 && edition.grid[activeRow][nc] !== '#') {
          activeCol = nc;
        }
      } else {
        let nr = activeRow + delta;
        if (nr >= 0 && nr < 5 && edition.grid[nr][activeCol] !== '#') {
          activeRow = nr;
        }
      }
    }

    function handleLetter(letter: string): void {
      if (state.solved || pendingRolloverId) return;
      if (edition.grid[activeRow][activeCol] === '#') return;
      wrongFlash.delete(`${activeRow},${activeCol}`);
      state.entries[activeRow][activeCol] = letter.toUpperCase();
      playKeyTap();
      saveCrossFoldState(state);
      checkSolved();
      if (!state.solved) stepCursor(1);
      renderAll();
    }

    function handleBackspace(): void {
      if (state.solved || pendingRolloverId) return;
      wrongFlash.delete(`${activeRow},${activeCol}`);
      if (state.entries[activeRow][activeCol]) {
        state.entries[activeRow][activeCol] = '';
      } else {
        stepCursor(-1);
        state.entries[activeRow][activeCol] = '';
      }
      playKeyTap();
      saveCrossFoldState(state);
      renderAll();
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
      if (document.body.classList.contains('modal-open')) return;

      if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === ' ') {
        event.preventDefault();
        direction = direction === 'across' ? 'down' : 'across';
        renderAll();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        direction = 'across';
        stepCursor(1);
        renderAll();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        direction = 'across';
        stepCursor(-1);
        renderAll();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        direction = 'down';
        stepCursor(1);
        renderAll();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        direction = 'down';
        stepCursor(-1);
        renderAll();
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        handleLetter(event.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    // Pause timer automatically when solved or tab hidden.
    timerInterval = window.setInterval(() => {
      if (!state.solved && document.visibilityState === 'visible') {
        state.elapsedSeconds += 1;
        if (state.elapsedSeconds % 5 === 0) {
          saveCrossFoldState(state);
        }
        const timerEl = metaBar.querySelector('[data-timer]');
        if (timerEl) timerEl.textContent = formatElapsed(state.elapsedSeconds);
      }
    }, 1000);

    async function loadEditionFor(dateId: string): Promise<void> {
      edition = await fetchCrossFoldEdition(dateId);
      reconciled = loadAndReconcileCrossFoldState(dateId);
      state = reconciled.state;
      stats = reconciled.stats;
      selectFirstOpenCell();
      renderAll();
    }

    renderAll();
    void loadEditionFor(todayId);

    return {
      onDateChange(newDateId: string) {
        if (newDateId === todayId) return;
        const hasProgress = state.entries.some((row) => row.some((ch) => ch !== ''));
        if (!hasProgress) {
          todayId = newDateId;
          void loadEditionFor(newDateId);
          ctx.onStateUpdated();
        } else {
          pendingRolloverId = newDateId;
          rolloverEl.hidden = false;
          rolloverEl.innerHTML = '';
          const span = document.createElement('span');
          span.textContent = 'A new Cross-Fold edition is off the press.';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-link';
          btn.textContent = 'Open today’s grid';
          btn.addEventListener('click', () => {
            todayId = newDateId;
            pendingRolloverId = null;
            rolloverEl.hidden = true;
            void loadEditionFor(newDateId);
            ctx.onStateUpdated();
          });
          rolloverEl.append(span, btn);
        }
      },
      onExternalStorageChange() {
        const next = loadAndReconcileCrossFoldState(todayId);
        state = next.state;
        stats = next.stats;
        renderAll();
      },
      onPrefsChange() {
        stats = loadCrossFoldStats();
        renderAll();
      },
      destroy() {
        window.removeEventListener('keydown', onKeyDown);
        if (timerInterval !== undefined) window.clearInterval(timerInterval);
        if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
      },
    };
  },
};
