/**
 * Rôle : Contrôles du son (volumes musique/effets, sourdine du menu, de l'écran titre et de la touche M), inactifs en attendant un moteur audio.
 * Exports : createSoundSettings.
 * Dépendances : aucune (attend un moteur exposant getSettings, update et toggleMute ; réglages persistés par app-store).
 */

export function createSoundSettings({ dom, audio }) {
  function sync() {
    const s = audio.getSettings();
    dom.volMusic.value = String(Math.round(s.music * 100));
    dom.volSfx.value = String(Math.round(s.sfx * 100));
    dom.menuMuteLabel.textContent = s.muted ? 'Rétablir le son' : 'Couper le son';
    dom.btnTitleSound.classList.toggle('is-muted', s.muted);
    dom.btnTitleSound.setAttribute('aria-pressed', s.muted ? 'true' : 'false');
    const label = s.muted ? 'Rétablir le son' : 'Couper le son';
    dom.btnTitleSound.setAttribute('aria-label', label);
    dom.btnTitleSound.title = `${label} (M)`;
  }

  function toggleMute() {
    audio.toggleMute();
    sync();
  }

  dom.volMusic.addEventListener('input', () => {
    audio.update({ music: Number(dom.volMusic.value) / 100 });
  });
  dom.volSfx.addEventListener('input', () => {
    audio.update({ sfx: Number(dom.volSfx.value) / 100 });
  });
  dom.btnMenuMute.addEventListener('click', toggleMute);
  dom.btnTitleSound.addEventListener('click', toggleMute);

  // Les contrôles sont masqués dans index.html tant qu'aucun son n'existe
  dom.btnTitleSound.hidden = false;
  dom.menuSoundSection.hidden = false;
  sync();
  return { toggleMute, sync };
}
