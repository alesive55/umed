(() => {
  'use strict';
  const html = document.documentElement;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let motionOff = prefersReduced.matches;
  let travelling = false;
  let drawerPreviousFocus = null;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const chapterScenes = $$('.chapter-scene');
  const moduleSections = $$('.module');
  const progress = $('#read-progress');
  const header = $('#site-head');

  if (motionOff) html.classList.add('reduce-motion');

  const reveals = $$('.scroll-reveal');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.13, rootMargin: '0px 0px -5% 0px' });
    reveals.forEach(item => revealObserver.observe(item));
  } else {
    reveals.forEach(item => item.classList.add('is-visible'));
  }

  // The moving photos and chapter apertures follow actual scroll progress.
  function updateOnScroll() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    progress.style.width = `${100 * window.scrollY / maxScroll}%`;
    const top = window.scrollY;
    header.classList.toggle('is-solid', top > innerHeight * .64);
    for (const module of moduleSections) {
      const rect = module.getBoundingClientRect();
      if (!motionOff && rect.top < innerHeight && rect.bottom > 0) {
        const center = (rect.top + rect.height / 2 - innerHeight / 2) / (rect.height / 2 + innerHeight / 2);
        module.style.setProperty('--photo-scale', String(1.075 + Math.abs(center) * .065));
        module.style.setProperty('--photo-shift', `${clamp(center, -1, 1) * -18}px`);
      }
    }
    for (const scene of chapterScenes) {
      const r = scene.getBoundingClientRect();
      const distance = Math.max(1, r.height - innerHeight);
      const step = motionOff ? 1 : clamp(-r.top / distance);
      scene.style.setProperty('--reveal', step.toFixed(4));
    }
  }
  let scrollTicking = false;
  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => { updateOnScroll(); scrollTicking = false; });
  }, {passive: true});
  window.addEventListener('resize', updateOnScroll, {passive: true});
  updateOnScroll();

  const drawer = $('#index-drawer');
  const drawerButton = $('#index-open');
  const drawerClose = $('#index-close');
  function openDrawer() {
    drawerPreviousFocus = document.activeElement;
    drawer.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => drawer.classList.add('is-open'));
    drawerButton.setAttribute('aria-expanded', 'true');
    drawerClose.focus();
  }
  function closeDrawer() {
    if (drawer.hidden) return;
    drawer.classList.remove('is-open');
    drawerButton.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    setTimeout(() => { if (!drawer.classList.contains('is-open')) drawer.hidden = true; }, 280);
    if (drawerPreviousFocus && typeof drawerPreviousFocus.focus === 'function') drawerPreviousFocus.focus();
  }
  drawerButton.addEventListener('click', openDrawer);
  drawerClose.addEventListener('click', closeDrawer);
  drawer.addEventListener('click', (ev) => { if (ev.target === drawer) closeDrawer(); });
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeDrawer();
    if (ev.key === 'Tab' && !drawer.hidden) {
      const focusable = $$('button:not([disabled]), a[href]', drawer).filter(n => n.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });

  // Fade + editorial roll + curtain reveal, then route to the section.
  const curtain = $('#page-curtain');
  const curtainWord = $('#curtain-word');
  function navigateTo(id) {
    const target = document.getElementById(id);
    if (!target || travelling) return;
    closeDrawer();
    const label = ($('h2', target) || $('h1', target));
    curtainWord.textContent = label ? label.textContent.trim().slice(0, 48) : 'The Public Record.';
    if (motionOff) {
      target.scrollIntoView({behavior: 'instant', block: 'start'});
      updateOnScroll();
      return;
    }
    travelling = true;
    curtain.classList.remove('is-out');
    curtain.classList.add('is-in');
    setTimeout(() => {
      const previous = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      target.scrollIntoView({behavior: 'instant', block: 'start'});
      html.style.scrollBehavior = previous;
      updateOnScroll();
      curtain.classList.add('is-out');
      curtain.classList.remove('is-in');
    }, 570);
    setTimeout(() => {
      curtain.classList.remove('is-out');
      travelling = false;
      updateOnScroll();
    }, 1210);
  }
  $$('[data-jump]').forEach(item => item.addEventListener('click', ev => { ev.preventDefault(); navigateTo(item.dataset.jump); }));
  const motionButton = $('#motion-toggle');
  function updateMotion() {
    html.classList.toggle('reduce-motion', motionOff);
    motionButton.textContent = motionOff ? 'MOTION: OFF' : 'MOTION: ON';
    motionButton.setAttribute('aria-pressed', String(motionOff));
    $$('video[data-media-src]').forEach(v => { if (motionOff) v.pause(); else if (v.classList.contains('is-playing')) v.play().catch(() => {}); });
    updateOnScroll();
  }
  motionButton.addEventListener('click', () => { motionOff = !motionOff; updateMotion(); });
  updateMotion();

  // Pexels video B-roll is lazy-loaded; existing photography remains a fallback.
  const mediaVideos = $$('video[data-media-src]');
  function startVideo(video) {
    if (!video.dataset.mediaSrc || video.dataset.failed) return;
    if (!video.dataset.attempted) {
      video.src = video.dataset.mediaSrc;
      video.dataset.attempted = 'true';
      video.load();
    }
    if (!motionOff) video.play().catch(() => {});
  }
  mediaVideos.forEach(video => {
    video.addEventListener('playing', () => video.classList.add('is-playing'));
    video.addEventListener('error', () => { video.dataset.failed = 'true'; video.classList.remove('is-playing'); });
  });
  if ('IntersectionObserver' in window) {
    const videoObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting && !motionOff) startVideo(entry.target);
      else entry.target.pause();
    }), {threshold: .12, rootMargin: '280px'});
    mediaVideos.forEach(video => videoObserver.observe(video));
  } else if (!motionOff) mediaVideos.forEach(startVideo);

  const lenses = {
    fairness: ['Would I be comfortable sharing this buying decision with the public?', 'Fairness begins with a decision that can be explained.'],
    value: ['A good price does not guarantee good procurement.', 'Value asks what the public receives, not only what it pays.'],
    resilience: ['Risk work is strongest before something goes wrong.', 'Preparedness turns procurement from a reaction into responsibility.']
  };
  const lensQuote = $('#lens-result');
  const lensCaption = $('#lens-caption');
  $$('.lens-btn').forEach(button => button.addEventListener('click', () => {
    const choice = button.dataset.lens;
    $$('.lens-btn').forEach(b => { const active = b === button; b.classList.toggle('is-selected', active); b.setAttribute('aria-pressed', String(active)); });
    lensQuote.classList.add('is-changing');
    setTimeout(() => { lensQuote.textContent = lenses[choice][0]; lensCaption.textContent = lenses[choice][1]; lensQuote.classList.remove('is-changing'); }, motionOff ? 0 : 220);
  }));

  const scenarios = [
    { question: 'A hospital needs routine supplies with clear specifications. Which approach deserves consideration?', options: [
      ['A quotation-style process', 'A clearly specified routine purchase may be well suited to a quotation approach. The actual method must still follow applicable policy.', true],
      ['An unrestricted negotiation', 'Unstructured negotiation risks weakening comparability and procedural fairness.', false],
      ['No competition at all', 'An exemption cannot be assumed simply because the product is common.', false]
    ]},
    { question: 'Two bidders interpreted a vague delivery requirement differently. What should happen earlier next time?', options: [
      ['Give one bidder private clarification', 'Private clarification creates unequal access to information.', false],
      ['Publish a measurable scope and consistent evaluation criteria', 'Clarity before tendering helps suppliers submit comparable offers and makes evaluation defensible.', true],
      ['Choose the cheapest response', 'Price alone cannot repair a poorly defined requirement.', false]
    ]},
    { question: 'A supplier offers a small gift during an active evaluation. What protects public trust?', options: [
      ['Accept it because its value is small', 'The appearance of preferential treatment can matter even when a gift is inexpensive.', false],
      ['Ignore it without recording anything', 'A lack of disclosure can leave questions about fairness unresolved.', false],
      ['Disclose it and follow the organisation’s policy', 'Consistent policy, disclosure and documentation provide the strongest safeguard.', true]
    ]}
  ];
  const scenarioCount = $('#scenario-count');
  const scenarioQuestion = $('#scenario-question');
  const scenarioOptions = $('#scenario-options');
  const scenarioFeedback = $('#scenario-feedback');
  const scenarioNext = $('#scenario-next');
  let currentScenario = 0;
  function renderScenario() {
    const s = scenarios[currentScenario];
    scenarioCount.textContent = `CASE ${String(currentScenario + 1).padStart(2, '0')} / 03`;
    scenarioQuestion.textContent = s.question;
    scenarioFeedback.textContent = 'Choose an option to reveal the trade-off.';
    scenarioOptions.replaceChildren();
    s.options.forEach((option, i) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'room-choice';
      const text = document.createElement('span'); text.textContent = option[0];
      const number = document.createElement('span'); number.textContent = `0${i + 1}`;
      button.append(text, number);
      button.addEventListener('click', () => {
        $$('.room-choice', scenarioOptions).forEach(el => el.classList.remove('is-selected'));
        button.classList.add('is-selected');
        scenarioFeedback.replaceChildren();
        const strong = document.createElement('strong');
        strong.textContent = option[2] ? 'A defensible choice. ' : 'Consider the trade-off. ';
        scenarioFeedback.append(strong, document.createTextNode(option[1]));
      });
      scenarioOptions.appendChild(button);
    });
    scenarioNext.textContent = currentScenario === 2 ? 'START CASES AGAIN ↗' : 'NEXT CASE ↗';
  }
  scenarioNext.addEventListener('click', () => { currentScenario = (currentScenario + 1) % scenarios.length; renderScenario(); });
  renderScenario();

  const likelihood = $('#risk-likelihood');
  const impact = $('#risk-impact');
  function updateRisk() {
    const L = Number(likelihood.value), I = Number(impact.value), score = L * I;
    $('#likelihood-value').textContent = L;
    $('#impact-value').textContent = I;
    $('#risk-total').textContent = score;
    $('#risk-rating').textContent = score >= 15 ? 'HIGH / PRIORITISE MITIGATION' : score >= 7 ? 'MODERATE / PLAN CONTROLS' : 'LOWER / KEEP MONITORING';
    $('.risk-studio__right').style.background = score >= 15 ? '#a94733' : score >= 7 ? '#b95f46' : '#69715b';
  }
  likelihood.addEventListener('input', updateRisk); impact.addEventListener('input', updateRisk); updateRisk();

  const comparison = {before: '“Which supplier will provide me the better price?”', after: '“Which process will get us a defensible result and reliable public value?”'};
  const compareQuote = $('#compare-quote');
  $$('.switch-btn').forEach(button => button.addEventListener('click', () => {
    $$('.switch-btn').forEach(b => { b.classList.toggle('is-selected', b === button); b.setAttribute('aria-pressed', String(b === button)); });
    compareQuote.classList.add('is-changing');
    setTimeout(() => { compareQuote.textContent = comparison[button.dataset.compare]; compareQuote.classList.remove('is-changing'); }, motionOff ? 0 : 220);
  }));
})();
