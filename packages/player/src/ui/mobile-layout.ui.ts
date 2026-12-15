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

    // O vídeo usa object-fit: contain. Por padrão fica centralizado no wrapper;
    // no celular em pé, sobe para logo abaixo do cabeçalho, para sobrar mais
    // espaço para as escolhas embaixo.
    const renderedHeight = Math.min(height, width * (vh / vw));
    const centeredTop = (height - renderedHeight) / 2;
    const headerBottom = dom.playerHeader.getBoundingClientRect().bottom - wrapper.getBoundingClientRect().top;
    const videoTop = portraitTouch.matches ? Math.min(centeredTop, Math.max(0, headerBottom)) : centeredTop;
    const videoBottom = videoTop + renderedHeight;
    wrapper.style.setProperty('--video-top', `${Math.round(videoTop)}px`);
    wrapper.style.setProperty('--video-bottom', `${Math.round(videoBottom)}px`);

    const roomBelow = height - videoBottom;
    const below = portraitTouch.matches && roomBelow >= MIN_SPACE_BELOW_FOR_CHOICES;
    wrapper.classList.toggle('choices-below', below);
    wrapper.classList.toggle('video-top', below && videoTop < centeredTop);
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
