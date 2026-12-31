import { formatShortDate } from '../platform/edition';
import {
  STREAK_MILESTONES,
  type EarnedKeepsake,
} from '../platform/milestones';
import type { GameSummary } from '../platform/registry';
import {
  exportPressPass,
  importPressPass,
  isStoragePersistent,
  type PlatformPrefs,
} from '../platform/storage';
import { renderMilestoneCertificate } from '../games/proof/share';
import { loadProofStats, saveProofStats } from '../games/proof/state';
import { loadHoneycombStats } from '../games/honeycomb/state';
import { openCertificateModal } from './certificateModal';

function createModalShell(
  title: string,
  subtitle: string,
): { backdrop: HTMLElement; body: HTMLElement; close: () => void } {
  const existing = document.querySelector('.folio-modal-backdrop');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'folio-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', title);

  const dialog = document.createElement('div');
  dialog.className = 'folio-modal';

  const header = document.createElement('div');
  header.className = 'modal-header';

  const wrap = document.createElement('div');
  const h = document.createElement('h3');
  h.className = 'modal-title';
  h.textContent = title;
  const sub = document.createElement('p');
  sub.className = 'modal-subtitle';
  sub.textContent = subtitle;
  wrap.append(h, sub);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '×';

  header.append(wrap, closeBtn);

  const body = document.createElement('div');
  body.className = 'modal-body';

  dialog.append(header, body);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  document.body.classList.add('modal-open');

  const close = () => {
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', onEsc);
    backdrop.remove();
  };

  const onEsc = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener('keydown', onEsc);

  return { backdrop, body, close };
}

export function openHelpModal(): void {
  const { body } = createModalShell(
    'How to Play Wordle',
    'A quiet five-letter word puzzle printed fresh every morning.',
  );

  body.innerHTML = `
    <p class="help-lead">
      Guess the hidden five-letter word in six lines. Every submitted line leaves a mark:
    </p>
    <div class="help-example">
      <div class="help-tile is-exact">P</div>
      <div class="help-tile">R</div>
      <div class="help-tile">E</div>
      <div class="help-tile">S</div>
      <div class="help-tile">S</div>
    </div>
    <p class="help-caption"><strong>Sage</strong> — right letter, right spot.</p>

    <div class="help-example">
      <div class="help-tile">Q</div>
      <div class="help-tile is-present">U</div>
      <div class="help-tile">I</div>
      <div class="help-tile">E</div>
      <div class="help-tile">T</div>
    </div>
    <p class="help-caption"><strong>Ochre</strong> — in the word, different spot.</p>

    <div class="help-example">
      <div class="help-tile">T</div>
      <div class="help-tile">A</div>
      <div class="help-tile">B</div>
      <div class="help-tile is-absent">L</div>
      <div class="help-tile">E</div>
    </div>
    <p class="help-caption"><strong>Stone</strong> — not in today’s word.</p>

    <hr class="hairline" />
    <ul class="help-notes">
      <li>Your unfinished board is saved automatically in this browser.</li>
      <li>At midnight local time, yesterday’s edition expires and a fresh sheet appears.</li>
      <li>Consecutive wins earn quiet <em>Reader’s Proof</em> stamps you can save or share to Instagram Stories.</li>
    </ul>
  `;
}

export function openKeepsakesModal(
  summaries: GameSummary[],
  prefs: PlatformPrefs,
  onNotice: (msg: string) => void,
): void {
  const { body, close } = createModalShell(
    'Keepsakes & Ledger',
    'Your reading streaks and shareable Reader’s Proof citations.',
  );

  const proofSummary = summaries.find((s) => s.gameId === 'wordle') ?? summaries[0];
  const proofStats = loadProofStats();

  // Headline ledger numbers.
  const ledger = document.createElement('div');
  ledger.className = 'complete-stats ledger-stats';
  const winPct =
    proofSummary.played > 0
      ? Math.round((proofSummary.won / proofSummary.played) * 100)
      : 0;

  [
    { label: 'Played', value: String(proofSummary.played) },
    { label: 'Solved', value: `${winPct}%` },
    { label: 'Streak', value: String(proofSummary.currentStreak) },
    { label: 'Best', value: String(proofSummary.maxStreak) },
  ].forEach((item) => {
    const cell = document.createElement('div');
    cell.className = 'complete-stat';
    cell.innerHTML = `<div class="complete-stat-value">${item.value}</div><div class="complete-stat-label">${item.label}</div>`;
    ledger.appendChild(cell);
  });
  body.appendChild(ledger);

  // Guess distribution bars for Wordle.
  const distSection = document.createElement('div');
  distSection.className = 'dist-section';
  const distTitle = document.createElement('div');
  distTitle.className = 'section-kicker';
  distTitle.textContent = 'Wordle · Lines Taken';
  distSection.appendChild(distTitle);

  const maxBucket = Math.max(1, ...proofStats.distribution);
  proofStats.distribution.forEach((count, i) => {
    const row = document.createElement('div');
    row.className = 'dist-row';
    const label = document.createElement('span');
    label.className = 'dist-label';
    label.textContent = String(i + 1);
    const track = document.createElement('div');
    track.className = 'dist-track';
    const bar = document.createElement('div');
    bar.className = count > 0 ? 'dist-bar is-nonzero' : 'dist-bar';
    bar.style.width = `${Math.max(count > 0 ? 9 : 3, Math.round((count / maxBucket) * 100))}%`;
    bar.textContent = String(count);
    track.appendChild(bar);
    row.append(label, track);
    distSection.appendChild(row);
  });
  body.appendChild(distSection);

  // Reader's Proof milestone stamps (across Wordle & Honeycomb).
  const stampsHead = document.createElement('div');
  stampsHead.className = 'section-kicker stamps-kicker';
  stampsHead.textContent = 'Reader’s Proof Stamps';
  body.appendChild(stampsHead);

  const hcStats = loadHoneycombStats();
  if (hcStats.totalWordsFound > 0) {
    const hcSummary = document.createElement('p');
    hcSummary.className = 'setting-desc';
    hcSummary.textContent = `Honeycomb ledger: ${hcStats.totalWordsFound} words logged · ${hcStats.totalPangrams} pangrams · Streak ${hcStats.currentStreak}`;
    body.appendChild(hcSummary);
  }

  const earnedMap = new Map<number, EarnedKeepsake>();
  for (const s of summaries) {
    for (const ks of s.keepsakes) {
      if (!earnedMap.has(ks.days)) {
        earnedMap.set(ks.days, ks);
      }
    }
  }

  const grid = document.createElement('div');
  grid.className = 'stamp-grid';

  for (const m of STREAK_MILESTONES) {
    const earned = earnedMap.get(m.days);
    const card = document.createElement('div');
    card.className = earned ? 'stamp-card is-earned' : 'stamp-card';

    const seal = document.createElement('div');
    seal.className = 'stamp-seal';
    seal.textContent = m.roman;

    const info = document.createElement('div');
    info.className = 'stamp-info';
    const title = document.createElement('div');
    title.className = 'stamp-title';
    title.textContent = m.title;
    const sub = document.createElement('div');
    sub.className = 'stamp-sub';
    sub.textContent = earned
      ? `Earned ${formatShortDate(earned.earnedDateId)}`
      : `${m.days}-day streak · ${m.note}`;
    info.append(title, sub);

    card.append(seal, info);

    if (earned) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-link stamp-action';
      btn.textContent = 'Share';
      btn.addEventListener('click', () => {
        close();
        openCertificateModal({
          title: `${earned.title} — Citation`,
          subtitle: `Awarded for ${earned.days} consecutive editions of ${earned.gameTitle}.`,
          filename: `squareword-${earned.gameId}-${earned.days}-day-proof.png`,
          shareText: `SQUAREWORD — ${earned.title} (${earned.days}-day streak on ${earned.gameTitle}).`,
          render: (format) =>
            renderMilestoneCertificate(earned, proofStats, {
              format,
              penName: prefs.penName,
              highContrast: prefs.highContrast,
            }),
          onNotice,
        });
      });
      card.appendChild(btn);
    }

    grid.appendChild(card);
  }

  body.appendChild(grid);
}

export function openSettingsModal(
  prefs: PlatformPrefs,
  onUpdatePrefs: (next: PlatformPrefs) => void,
  onDataImported: () => void,
  onNotice: (msg: string) => void,
): void {
  const { body } = createModalShell(
    'Desk & Preferences',
    isStoragePersistent()
      ? 'Progress is stored quietly in this browser.'
      : 'Browser storage is restricted; progress lives only for this tab.',
  );

  const proofStats = loadProofStats();

  const penGroup = document.createElement('div');
  penGroup.className = 'setting-field';
  penGroup.innerHTML = `<label class="setting-label" for="folio-pen-name">Pen name or initials <span class="muted">(optional, printed on Reader’s Proof cards)</span></label>`;
  const penInput = document.createElement('input');
  penInput.id = 'folio-pen-name';
  penInput.type = 'text';
  penInput.className = 'folio-input';
  penInput.maxLength = 28;
  penInput.placeholder = 'e.g. V.K. or Vinisha';
  penInput.value = prefs.penName;
  penInput.addEventListener('input', () => {
    onUpdatePrefs({ ...prefs, penName: penInput.value.slice(0, 28) });
  });
  penGroup.appendChild(penInput);
  body.appendChild(penGroup);

  const makeToggle = (
    title: string,
    desc: string,
    checked: boolean,
    onChange: (value: boolean) => void,
  ) => {
    const row = document.createElement('label');
    row.className = 'setting-toggle';
    const text = document.createElement('div');
    text.innerHTML = `<div class="setting-title">${title}</div><div class="setting-desc">${desc}</div>`;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));
    row.append(text, input);
    return row;
  };

  body.appendChild(
    makeToggle(
      'Strict Proof (Hard Mode)',
      'Any revealed exact or present letter must be used in your next line.',
      proofStats.hardMode,
      (val) => {
        const latest = loadProofStats();
        latest.hardMode = val;
        saveProofStats(latest);
        onUpdatePrefs({ ...prefs });
        onNotice(val ? 'Strict Proof enabled.' : 'Strict Proof turned off.');
      },
    ),
  );

  body.appendChild(
    makeToggle(
      'High-Contrast Ink',
      'Swap sage and ochre for slate blue and burnt amber.',
      prefs.highContrast,
      (val) => {
        prefs = { ...prefs, highContrast: val };
        onUpdatePrefs(prefs);
      },
    ),
  );

  body.appendChild(
    makeToggle(
      'Typewriter Sound',
      'Soft, subtle key tap and ink stamp cues.',
      prefs.sound,
      (val) => {
        prefs = { ...prefs, sound: val };
        onUpdatePrefs(prefs);
      },
    ),
  );

  // Press Pass backup section.
  const hr = document.createElement('hr');
  hr.className = 'hairline';
  body.appendChild(hr);

  const passTitle = document.createElement('div');
  passTitle.className = 'section-kicker';
  passTitle.textContent = 'Press Pass (Move Streaks Between Devices)';
  const passDesc = document.createElement('p');
  passDesc.className = 'setting-desc';
  passDesc.textContent =
    'No account needed. Copy your Press Pass code to carry your progress and stamps across all SquareWord games to another browser.';

  const passArea = document.createElement('textarea');
  passArea.className = 'folio-textarea';
  passArea.rows = 3;
  passArea.placeholder = 'Paste a SQUAREWORD1-… code here to restore, or click Copy below.';

  const passActions = document.createElement('div');
  passActions.className = 'modal-actions';

  const copyPassBtn = document.createElement('button');
  copyPassBtn.type = 'button';
  copyPassBtn.className = 'btn-outline';
  copyPassBtn.textContent = 'Copy My Press Pass';
  copyPassBtn.addEventListener('click', async () => {
    const code = exportPressPass();
    passArea.value = code;
    try {
      await navigator.clipboard.writeText(code);
      onNotice('Press Pass copied.');
    } catch {
      passArea.select();
      onNotice('Press Pass ready in box — copy it manually.');
    }
  });

  const restorePassBtn = document.createElement('button');
  restorePassBtn.type = 'button';
  restorePassBtn.className = 'btn-ink';
  restorePassBtn.textContent = 'Restore Code';
  restorePassBtn.addEventListener('click', () => {
    const result = importPressPass(passArea.value);
    if (result.ok) {
      onDataImported();
      onNotice(`Restored ${result.importedKeys} saved records.`);
    } else {
      onNotice(result.error || 'Could not restore Press Pass.');
    }
  });

  passActions.append(copyPassBtn, restorePassBtn);
  body.append(passTitle, passDesc, passArea, passActions);
}
