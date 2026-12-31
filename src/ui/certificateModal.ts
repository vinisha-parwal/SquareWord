import {
  shareOrDownloadCertificate,
  type CertificateFormat,
} from '../platform/certificate';

export interface CertificateModalOptions {
  title: string;
  subtitle: string;
  filename: string;
  shareText: string;
  render: (format: CertificateFormat) => Promise<HTMLCanvasElement>;
  onNotice: (message: string) => void;
}

export function openCertificateModal(opts: CertificateModalOptions): void {
  const existing = document.querySelector('.folio-modal-backdrop');
  if (existing) existing.remove();

  let currentFormat: CertificateFormat = 'story';
  let activeCanvas: HTMLCanvasElement | null = null;
  let closed = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'folio-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', opts.title);

  const dialog = document.createElement('div');
  dialog.className = 'folio-modal certificate-modal';

  const header = document.createElement('div');
  header.className = 'modal-header';

  const titleWrap = document.createElement('div');
  const titleEl = document.createElement('h3');
  titleEl.className = 'modal-title';
  titleEl.textContent = opts.title;
  const subEl = document.createElement('p');
  subEl.className = 'modal-subtitle';
  subEl.textContent = opts.subtitle;
  titleWrap.append(titleEl, subEl);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '×';

  header.append(titleWrap, closeBtn);

  // Format toggle (Instagram Story 9:16 vs Square 1:1).
  const toggleRow = document.createElement('div');
  toggleRow.className = 'format-toggle';

  const storyBtn = document.createElement('button');
  storyBtn.type = 'button';
  storyBtn.className = 'format-pill is-active';
  storyBtn.textContent = 'Story (9:16)';

  const squareBtn = document.createElement('button');
  squareBtn.type = 'button';
  squareBtn.className = 'format-pill';
  squareBtn.textContent = 'Square (1:1)';

  toggleRow.append(storyBtn, squareBtn);

  // Preview frame.
  const previewWrap = document.createElement('div');
  previewWrap.className = 'cert-preview-wrap';
  const previewMsg = document.createElement('div');
  previewMsg.className = 'cert-loading';
  previewMsg.textContent = 'Composing card…';
  previewWrap.appendChild(previewMsg);

  // Action buttons.
  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'btn-ink';
  shareBtn.textContent = 'Share / Save Card';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn-outline';
  copyBtn.textContent = 'Copy Text';

  actions.append(shareBtn, copyBtn);

  const hint = document.createElement('p');
  hint.className = 'modal-hint';
  hint.textContent =
    'On mobile, tap Share to open your share sheet and post to Instagram Stories. On desktop, the PNG downloads ready to upload.';

  dialog.append(header, toggleRow, previewWrap, actions, hint);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  document.body.classList.add('modal-open');

  const close = () => {
    closed = true;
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

  async function renderPreview(format: CertificateFormat): Promise<void> {
    currentFormat = format;
    storyBtn.classList.toggle('is-active', format === 'story');
    squareBtn.classList.toggle('is-active', format === 'square');
    previewWrap.innerHTML = '';
    const loading = document.createElement('div');
    loading.className = 'cert-loading';
    loading.textContent = 'Composing card…';
    previewWrap.appendChild(loading);

    const canvas = await opts.render(format);
    if (closed) return;
    activeCanvas = canvas;
    canvas.className =
      format === 'story' ? 'cert-canvas is-story' : 'cert-canvas is-square';
    previewWrap.innerHTML = '';
    previewWrap.appendChild(canvas);
  }

  storyBtn.addEventListener('click', () => {
    if (currentFormat !== 'story') void renderPreview('story');
  });
  squareBtn.addEventListener('click', () => {
    if (currentFormat !== 'square') void renderPreview('square');
  });

  shareBtn.addEventListener('click', async () => {
    if (!activeCanvas) return;
    const filename =
      currentFormat === 'story'
        ? opts.filename.replace(/\.png$/, '-story.png')
        : opts.filename.replace(/\.png$/, '-square.png');
    const result = await shareOrDownloadCertificate(
      activeCanvas,
      filename,
      opts.shareText,
    );
    if (result === 'downloaded') {
      opts.onNotice('Reader’s Proof saved as PNG.');
    } else if (result === 'shared') {
      opts.onNotice('Shared Reader’s Proof.');
    }
  });

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(opts.shareText);
      opts.onNotice('Copied share text.');
    } catch {
      opts.onNotice('Could not copy text automatically.');
    }
  });

  void renderPreview('story');
}
