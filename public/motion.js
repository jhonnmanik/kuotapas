// Animasi seperlunya: bar skor tumbuh dan baris peringkat bergeser saat urutannya berubah
window.SPKMotion = (() => {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');

  function animateBars(root) {
    if (!root || mq.matches) return;
    root.classList.add('bars-pending');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove('bars-pending'));
    });
  }

  function captureFlip(container) {
    const rects = new Map();
    container.querySelectorAll('[data-flip-id]').forEach(el => {
      rects.set(el.dataset.flipId, el.getBoundingClientRect().top);
    });
    return rects;
  }

  function playFlip(container, lama) {
    if (mq.matches) return;
    if (!lama.size) {
      animateBars(container);
      return;
    }
    container.querySelectorAll('[data-flip-id]').forEach(el => {
      const top = lama.get(el.dataset.flipId);
      if (top === undefined) return;
      const dy = top - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
          duration: 350,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        });
      }
    });
  }

  return { animateBars, captureFlip, playFlip };
})();
