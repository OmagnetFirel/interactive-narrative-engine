import { dom } from './dom-elements';

/**
 * Celular em pé (tela de toque, retrato). O layout em si é CSS (vídeo em cima,
 * escolhas embaixo — ver styles/mobile.css); aqui só:
 * - marca onde o vídeo está, para o play central e a dica de girar se
 *   posicionarem em relação a ele;
 * - mostra por alguns segundos a dica "gire o celular para ver maior".
 */

const ROTATE_HINT_MS = 5000;

const portraitTouch = window.matchMedia('(orientation: portrait) and (pointer: coarse)');

let hintShown = false;
let hintTimeout: number | null = null;

function updateVideoBottom(): void {
    const wrapper = dom.videoWrapper.getBoundingClientRect();
    const video = dom.video.getBoundingClientRect();
    if (!wrapper.height || !video.height) return;

    const top = video.top - wrapper.top;
    const bottom = video.bottom - wrapper.top;
    dom.videoWrapper.style.setProperty('--video-mid', `${Math.round((top + bottom) / 2)}px`);
    dom.videoWrapper.style.setProperty('--video-bottom', `${Math.round(bottom)}px`);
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
    const observer = new ResizeObserver(updateVideoBottom);
    observer.observe(dom.videoWrapper);
    observer.observe(dom.video);
}
