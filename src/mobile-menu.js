const $ = id => document.getElementById(id);

/** One user-opened sheet holds the secondary controls on touch devices. */
export class MobileMenu {
  constructor({ input, ui, onToggle, onAction }) {
    this.dialog = $('mobileMenu');
    this.input = input;
    this.ui = ui;
    this.onToggle = onToggle;
    $('mobileTravelSlot').appendChild($('travelBar'));
    $('mobileChallenge').append($('gameList'), $('gameHint'), $('btnGiveUp'));
    for (const button of $('travelBar').querySelectorAll('button')) {
      const label = document.createElement('span');
      label.className = 'travelLabel'; label.textContent = button.getAttribute('aria-label');
      button.appendChild(label);
    }
    $('btnMobileMenu').onclick = () => this.show();
    $('mobileMenuClose').onclick = () => this.close();
    this.dialog.addEventListener('close', () => { if (!this.open) this.onToggle(false); });
    this.dialog.addEventListener('click', e => {
      // Native dialog backdrop is dismissible without a separate screen button.
      if (e.target === this.dialog) {
        const r = this.dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.close();
      }
      const button = e.target.closest('button');
      if (!button || button.id === 'mobileMenuClose') return;
      const code = button.dataset.code || button.dataset.mobileCode;
      if (code) { this.close(); this.input.pressed.add(code); }
      else if (button.dataset.mobileAction) { this.close(); onAction(button.dataset.mobileAction); }
      else if (button.id === 'btnGiveUp') this.close();
    }, true); // close before the existing game/passport click handler runs
  }
  get open() { return this.dialog.open; }
  show() {
    if (this.open) return;
    $('mobileLocation').textContent = this.ui._area || 'THE HILLTOP';
    this.onToggle(true);
    this.dialog.showModal();
  }
  close() {
    if (!this.open) return;
    // Restore controls synchronously so a selected action reaches the next frame.
    this.dialog.close();
    this.onToggle(false);
  }
}
