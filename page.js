'use strict';

// The two squares have the same circumradius. In each quadrant the two
// interior corners lie on the angle bisectors of consecutive square tips.
function construction(degrees) {
  const q = Math.PI / 2;
  const a = degrees * Math.PI / 180;
  const r = 103;
  const polar = (theta, length) => [Math.cos(theta), Math.sin(theta)]
    .map(n => +(length * n).toFixed(3)).join(',');
  const tips = [];
  for (let i = 0; i < 4; i++) {
    const start = q * i + q / 2;
    tips.push(polar(start, r),
      polar(start + a / 2, r / Math.SQRT2 / Math.cos((q - a) / 2)),
      polar(start + a, r),
      polar(start + (a + q) / 2, r / Math.SQRT2 / Math.cos(a / 2)));
  }
  const drawing = [
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="750" viewBox="0 0 1200 750">',
    '<defs><pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse"><circle fill="#7184c1" r="1.35" cx="12.5" cy="12.5"/></pattern>',
    '<path id="star" d="M'+tips.join('L')+'Z"/>',
    '<g id="square"><path d="M-160-160H160V160H-160Z" stroke-width="5" fill-opacity=".13"/>',
    '<path d="M-160-252V252 M160-252V252 M-252-160H252 M-252 160H252" fill="none" stroke-width="1.1" opacity=".85"/>',
    '<g stroke-width="3" fill="white"><circle cx="-160" cy="-160" r="6"/><circle cx="160" cy="-160" r="6"/><circle cx="-160" cy="160" r="6"/><circle cx="160" cy="160" r="6"/></g></g>',
    '<clipPath id="edge"><rect x="637" width="563" height="750"/></clipPath></defs>',
    '<rect width="1200" height="750" fill="#f0f4ff"/><rect width="637" height="750" fill="url(#grid)" opacity=".65"/>',
    '<g transform="translate(318 375)"><g stroke="#53699d" stroke-width="1.4" fill="none"><circle r="226.274"/><circle r="160" stroke-dasharray="7 5"/>',
    '<path d="M-307 0H307M0-365V365M-251-251L251 251M251-251L-251 251" stroke-dasharray="12 7 2 7"/>',
    '<circle r="277" opacity=".44"/><circle r="268" opacity=".44"/></g>',
    '<use xlink:href="#square" fill="#1a36ae" stroke="#1a36ae"/>',
    '<use xlink:href="#square" transform="rotate('+degrees+')" stroke="#007d82" fill="#159d9c"/>',
    '<circle r="5" fill="#15275d"/></g>',
    '<g clip-path="url(#edge)"><rect x="637" width="563" height="750" fill="#102772"/>'
  ];
  for(let row=-2; row<=2; row++) {
    for(let col=-1; col<=1; col++) {
      const fill = (row + col) % 2 ? '#1f43b1' : '#147f8c';
      drawing.push('<g transform="translate('+(918+210*col)+' '+(375+210*row)+')">',
        '<use xlink:href="#star" fill="'+fill+'" stroke="#edf4ff" stroke-width="4"/>',
        '<use xlink:href="#star" transform="scale(.78)" fill="none" stroke="#dae8ff" stroke-width="2.5"/>',
        '<use xlink:href="#star" transform="scale(.32)" fill="#f1f6ff"/></g>');
    }
  }
  return drawing.join('')+'</g></svg>';
}
function setup() {
  const find = sel => document.querySelector(sel);
  const angle = find('#angle');
  const repeats = find('#repeats');
  const buttons = [...document.querySelectorAll('[data-view]')];
  const scene = find('#scene');
  const diagram = find('#construction');
  let mode = 'hemisphere';
  const explore = find('#explore');
  const canExplore = typeof makeHemisphere === 'function' && typeof setupViewer === 'function' && setupViewer(explore,repeats);

  function display(img,src,alt) {
    img.src = src;
    img.alt = alt;
    img.parentElement.href = src;
  }
  function drawAngle() {
    const value = +angle.value;
    const src = value === 45 ? 'assets/construction.svg' :
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(construction(value));
    display(diagram,src,'Two squares rotated '+value+' degrees apart and a repeat of their combined outline.');
    angle.setAttribute('aria-valuetext', value+' degrees');
    angle.nextElementSibling.textContent = value+'°';
  }
  function showView() {
    const n = repeats.value;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(mode === button.dataset.view)));
    const hemisphere = mode === 'hemisphere';
    explore.hidden = !canExplore || !hemisphere;
    find('#full-screen').hidden = !canExplore || hemisphere;
    const name = hemisphere ? 'VR hemisphere' : 'Screen';
    const desc = hemisphere ? 'A hollow hemisphere covered from rim to top in blue and turquoise eight-pointed stars. Pattern density '+n+'.' :
      'A desktop monitor displays the same star pattern with '+n+' repeats across the screen.';
    display(scene,'assets/'+mode+n+'.webp',desc);
    repeats.nextElementSibling.textContent = n;
    repeats.setAttribute('aria-valuetext','Density '+n);
    find('#view-label').textContent = name;
  }
  function slider(input,update) {
    input.parentElement.hidden = false;
    input.addEventListener('input',update);
    input.parentElement.querySelector('button').addEventListener('click',() => {
      input.value = input.defaultValue;
      update();
    });
    update();
  }
  slider(angle,drawAngle);
  slider(repeats,showView);
  find('.views').hidden = false;
  buttons.forEach(button => button.addEventListener('click',() => {
    mode = button.dataset.view;
    showView();
  }));
  // Keep the screen comparison ready without downloading every density.
  if ('IntersectionObserver' in window && !navigator.connection?.saveData) {
    const nearby = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      nearby.disconnect();
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = 'assets/screen4.webp';
    },{rootMargin:'200px 0px'});
    nearby.observe(scene);
  }
  const modal = find('dialog');
  if (!modal.showModal) return;
  const gallery = [...document.querySelectorAll('a.enlarge')];
  find('#full-screen').onclick = () => scene.parentElement.click();
  const large = modal.querySelector('img');
  let index = 0;
  function renderSlide(i) {
    index = (i+gallery.length)%gallery.length;
    const anchor = gallery[index];
    large.src = anchor.href;
    large.alt = anchor.firstElementChild.alt;
    const caption = anchor.closest('figure').querySelector('figcaption').textContent;
    modal.querySelector('figcaption').textContent = caption + (index===2 ? ' · '+angle.value+'°' : index===3 ? ' · Density '+repeats.value : '');
    modal.querySelector('output').textContent = (index+1)+' / '+gallery.length;
  }
  gallery.forEach((anchor,i) => {
    anchor.addEventListener('click',e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      renderSlide(i);
      modal.showModal();
    });
  });
  find('.close').onclick = () => modal.close();
  find('.prev').onclick = () => renderSlide(index-1);
  find('.next').onclick = () => renderSlide(index+1);
  modal.addEventListener('keydown',e => {
    if(e.key==='ArrowLeft') renderSlide(index-1);
    if(e.key==='ArrowRight') renderSlide(index+1);
  });
  let start,swipe = false;
  large.addEventListener('touchstart',e => {
    start = e.touches.length===1 ? e.touches[0] : null;
    swipe = false;
  },{passive:true});
  large.addEventListener('touchend',e => {
    if (!start || e.touches.length || window.visualViewport?.scale>1) return;
    const delta = e.changedTouches[0].clientX-start.clientX;
    if (Math.abs(delta)>48 && Math.abs(delta)>Math.abs(e.changedTouches[0].clientY-start.clientY)) {
      swipe = true;
      renderSlide(index+(delta>0?-1:1));
    }
  },{passive:true});
  large.addEventListener('click',() => {
    if (!swipe) modal.close();
    swipe = false;
  });
}
if (typeof document !== 'undefined') setup();
else if (typeof module !== 'undefined') module.exports = construction;
