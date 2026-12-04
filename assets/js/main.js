document.addEventListener('DOMContentLoaded', () => {
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  const backToTop = document.getElementById('backToTop');
  if (backToTop) {
    const updateBackToTopVisibility = () => {
      backToTop.classList.toggle('is-visible', window.scrollY > 300);
    };
    window.addEventListener('scroll', updateBackToTopVisibility, { passive: true });
    updateBackToTopVisibility();
    backToTop.addEventListener('click', () => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });
    });
  }

  // Reveal-on-scroll animations
  const items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries, obs) => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); obs.unobserve(entry.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });
    items.forEach(item => observer.observe(item));
  } else items.forEach(item => item.classList.add('is-visible'));

  // Close the mobile menu after choosing a link
  document.querySelectorAll('.navbar-nav .nav-link, .navbar-nav .btn').forEach(link => link.addEventListener('click', () => {
    const menu = document.querySelector('.navbar-collapse');
    if (menu && menu.classList.contains('show') && window.bootstrap) bootstrap.Collapse.getOrCreateInstance(menu).hide();
  }));

  if (document.getElementById('reviewTrack')?.children.length) initReviewSlider();
  loadGoogleReviews();
});

/* ---------- Slider: dots follow the number of reachable positions ---------- */
function initReviewSlider() {
  const track = document.getElementById('reviewTrack');
  const cards = Array.from(track.children);
  if (!cards.length) return;
  const dotsWrap = document.getElementById('reviewDots');
  const controls = document.querySelector('.slider-controls');
  const prev = document.querySelector('.review-prev');
  const next = document.querySelector('.review-next');
  let active = 0;
  let dots = [];

  const visibleCount = () => window.matchMedia('(max-width: 575px)').matches ? 1
    : window.matchMedia('(max-width: 991px)').matches ? 2 : 3;
  const maxIndex = () => Math.max(0, cards.length - visibleCount());

  const buildDots = () => {
    const count = maxIndex() + 1;
    if (dots.length === count) return;
    dotsWrap.innerHTML = '';
    dots = Array.from({ length: count }, (_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Afficher l'avis ${i + 1}`);
      b.addEventListener('click', () => { active = i; render(); });
      dotsWrap.appendChild(b);
      return b;
    });
  };

  const render = () => {
    buildDots();
    active = Math.min(active, maxIndex());
    const single = maxIndex() === 0;
    controls?.classList.toggle('is-hidden', single);
    dotsWrap.classList.toggle('is-hidden', single);
    const cardWidth = cards[0].getBoundingClientRect().width;
    const gap = parseFloat(getComputedStyle(track).gap) || 0;
    track.style.transform = `translateX(-${active * (cardWidth + gap)}px)`;
    dots.forEach((dot, i) => { dot.classList.toggle('active', i === active); dot.setAttribute('aria-current', i === active ? 'true' : 'false'); });
    if (prev) prev.disabled = active === 0;
    if (next) next.disabled = active >= maxIndex();
  };

  prev?.addEventListener('click', () => { active = Math.max(0, active - 1); render(); });
  next?.addEventListener('click', () => { active = Math.min(maxIndex(), active + 1); render(); });
  window.addEventListener('resize', render);
  render();
}

/* ---------- Google reviews, loaded live from the clinic's Google listing ---------- */
function loadGoogleReviews() {
  const cfg = window.BELVEDERE_CONFIG || {};
  if (!cfg.googleMapsApiKey) return; // no key: the "Lire les avis Google" button stays visible

  window.__belvedereReviews = () => fetchReviews(cfg).catch(err => console.warn('Avis Google indisponibles :', err));
  const s = document.createElement('script');
  s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cfg.googleMapsApiKey)}&v=weekly&language=fr&loading=async&callback=__belvedereReviews`;
  s.async = true;
  s.onerror = () => console.warn('Impossible de charger Google Maps.');
  document.head.appendChild(s);
}

async function fetchReviews(cfg) {
  const { Place } = await google.maps.importLibrary('places');
  const { places } = await Place.searchByText({ textQuery: cfg.placeQuery, fields: ['id'], maxResultCount: 1, language: 'fr' });
  if (!places?.length) throw new Error('Fiche introuvable');
  const place = places[0];
  await place.fetchFields({ fields: ['rating', 'userRatingCount', 'reviews', 'googleMapsURI'] });

  // Rating badge
  if (place.rating) document.getElementById('ratingScore').textContent = place.rating.toFixed(1).replace('.', ',');
  if (place.userRatingCount) document.getElementById('ratingLabel').textContent = `${place.userRatingCount} avis sur Google`;

  const reviews = (place.reviews || []).filter(r => r.text);
  if (!reviews.length) return;

  const track = document.getElementById('reviewTrack');
  track.innerHTML = '';
  reviews.forEach(r => track.appendChild(buildReviewCard(r, place.googleMapsURI)));

  document.getElementById('reviewSlider').classList.remove('is-hidden');
  document.getElementById('reviewFallback').classList.add('is-hidden');
  document.getElementById('reviewSource').classList.remove('is-hidden');
  initReviewSlider();
}

function buildReviewCard(r, mapsUrl) {
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const author = r.authorAttribution || {};
  const name = author.displayName || 'Patient Google';
  const stars = Math.round(r.rating || 0);

  const card = el('article', 'review-card');
  const starsEl = el('div', 'review-stars', '★'.repeat(stars) + '☆'.repeat(5 - stars));
  starsEl.setAttribute('aria-label', `${stars} étoiles sur 5`);
  card.appendChild(starsEl);
  card.appendChild(el('p', 'review-quote', `« ${r.text.trim()} »`));

  if (r.text.length > 260) {
    const more = el('a', 'review-more', 'Lire en entier sur Google');
    more.href = author.uri || mapsUrl; more.target = '_blank'; more.rel = 'noopener';
    card.appendChild(more);
  }

  const who = el('div', 'review-author');
  const avatar = el('span', 'review-avatar');
  if (author.photoURI) {
    const img = el('img'); img.src = author.photoURI; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
    avatar.appendChild(img);
  } else avatar.textContent = name.charAt(0).toUpperCase();
  who.appendChild(avatar);

  const meta = el(author.uri ? 'a' : 'div');
  if (author.uri) { meta.href = author.uri; meta.target = '_blank'; meta.rel = 'noopener'; }
  meta.appendChild(el('b', null, name));
  meta.appendChild(el('small', null, `${r.relativePublishTimeDescription || ''} · Avis Google`.replace(/^ · /, '')));
  who.appendChild(meta);
  card.appendChild(who);
  return card;
}
