import { dom } from './dom-elements';

/**
 * Ajustes de layout para celular em pé (tela de toque, retrato):
 * - mede onde o vídeo termina na tela, para as escolhas aparecerem abaixo
 *   dele (sem cobri-lo) quando há espaço;
 * - mostra por alguns segundos a dica "gire o celular para ver maior".
 */

const MIN_SPACE_BELOW_FOR_CHOICES = 170; // px necessários para caber as escolhas
const ROTATE_HINT_MS = 5000;

const portraitTouch = window.matchMedia('(orientation: portrait) and (pointer: coarse)');

let hintShown = false;
let hintTimeout: number | null = null;

function updateVideoBottom(): void {
    const wrapper = dom.videoWrapper;
    const { width, height } = wrapper.getBoundingClientRect();
    const vw = dom.video.videoWidth;
    const vh = dom.video.videoHeight;
    if (!width || !height || !vw || !vh) {
        wrapper.classList.remove('choices-below');
        return;
    }

    // O vídeo usa object-fit: contain, centralizado no wrapper
    const renderedHeight = Math.min(height, width * (vh / vw));
    const videoBottom = (height + renderedHeight) / 2;
    wrapper.style.setProperty('--video-bottom', `${Math.round(videoBottom)}px`);

    const roomBelow = height - videoBottom;
    wrapper.classList.toggle(
        'choices-below',
        portraitTouch.matches && roomBelow >= MIN_SPACE_BELOW_FOR_CHOICES
    );
}

function hideRotateHint(): void {
    dom.rotateHint.classList.remove('visible');
    if (hintTimeout) {
        clearTimeout(hintTimeout);
        hintTimeout = null;
    }
}

function maybeShowRotateHint(): void {
    if (hintShown || !portraitTouch.matches) return;
    // Só vale a dica para vídeo horizontal
    if (dom.video.videoWidth <= dom.video.videoHeight) return;
    hintShown = true;
    dom.rotateHint.classList.add('visible');
    hintTimeout = window.setTimeout(hideRotateHint, ROTATE_HINT_MS);
}

export function setupMobileLayout(): void {
    dom.video.addEventListener('loadedmetadata', updateVideoBottom);
    dom.video.addEventListener('resize', updateVideoBottom);
    dom.video.addEventListener('playing', maybeShowRotateHint);
    window.addEventListener('resize', updateVideoBottom);
    portraitTouch.addEventListener('change', () => {
        updateVideoBottom();
        if (!portraitTouch.matches) hideRotateHint();
    });
    new ResizeObserver(updateVideoBottom).observe(dom.videoWrapper);
}
