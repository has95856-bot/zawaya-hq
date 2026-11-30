// Zawaya HQ v2.1 — apply the saved theme before first paint (classic script, no module delay).
(function () {
  var d = document.documentElement, p = 'dark';
  try {p = localStorage.getItem('zhq.theme') || 'dark';} catch (e) {}
  var th = p === 'auto' ? (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : p;
  d.setAttribute('data-theme', th === 'light' ? 'light' : 'dark');
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', th === 'light' ? '#F6F1E7' : '#070B1E');
})();
