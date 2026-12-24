// The static SVG is also the fallback when the script is unavailable.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function attach(logo) {
    const pupil = logo.querySelector('.pupil');
    const lids = logo.querySelector('.blinkeye');
    if (!pupil || !lids) return;
    lids.style.transformOrigin = '233px 327px';
    lids.style.transformBox = 'view-box';
    pupil.style.transition = 'transform 130ms ease-out';
    function blink() {
      if (reduce.matches || !lids.animate) return;
      lids.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.04)' }, { transform: 'scaleY(1)' }],
        { duration: 255, easing: 'ease-in-out' });
    }
    function reset() { pupil.style.transform = ''; }
    window.addEventListener('pointermove', (event) => {
      if (reduce.matches || event.pointerType === 'touch') return;
      const r = logo.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || !r.width) return;
      const x = Math.max(-20, Math.min(20, (event.clientX - r.left - r.width / 2) * .07));
      const y = Math.max(-16, Math.min(16, (event.clientY - r.top - r.height * .42) * .07));
      pupil.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', reset);
    reduce.addEventListener?.('change', reset);
    (logo.closest('button') || logo).addEventListener('click', blink);
    const auto = () => {
      if (!document.hidden && !reduce.matches) {
        const r = logo.getBoundingClientRect();
        if (r.top < innerHeight && r.bottom > 0) blink();
      }
      window.setTimeout(auto, 4200 + Math.random() * 3600);
    };
    window.setTimeout(auto, 2400);
  }
  document.querySelectorAll('svg[data-live-logo]').forEach(attach);
  const images = document.querySelectorAll('img.logo');
  if (images.length) {
    fetch(images[0].src).then(response => {
      if (!response.ok) throw Error();
      return response.text();
    }).then(text => {
      const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
      if (root.localName !== 'svg' || !root.querySelector('.pupil')) return;
      images.forEach(image => {
        const copy = document.importNode(root, true);
        copy.setAttribute('class', image.className);
        image.replaceWith(copy);
        attach(copy);
      });
    }).catch(() => { /* Keep the original SVG image. */ });
  }
})();
