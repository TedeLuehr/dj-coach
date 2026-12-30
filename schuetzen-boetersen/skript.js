// Vergangene Termine ausblenden (data-ende = letzter Tag, JJJJ-MM-TT)
const heute = new Date().toLocaleDateString('sv-SE');
document.querySelectorAll('[data-ende]').forEach(t => { t.hidden = t.dataset.ende < heute; });
const leer = document.querySelector('.keine-termine');
if (leer) leer.hidden = !!document.querySelector('.terminliste [data-ende]:not([hidden])');

// Königskette
const kette = document.querySelector('.plaketten');
if (kette) {
  const knoepfe = [...kette.querySelectorAll('button')];
  const jahr = document.querySelector('.koenig-jahr');
  const name = document.querySelector('.koenig-name');
  const mehr = document.querySelector('.koenig-mehr');
  const feld = document.querySelector('#suche');
  const treffer = document.querySelector('.suche output');
  let proReihe = 1;

  // Reihen hängen in der Mitte durch, wie eine Kette
  const haengen = () => {
    proReihe = Math.max(5, Math.min(18, Math.floor(kette.clientWidth / (kette.clientWidth < 500 ? 46 : 62))));
    kette.style.setProperty('--n', proReihe);
    const tiefe = Math.min(44, proReihe * 2.6);
    knoepfe.forEach((k, i) => {
      const x = ((i % proReihe) / (proReihe - 1)) * 2 - 1;
      k.parentElement.style.setProperty('--y', `${(1 - x * x) * tiefe}px`);
    });
  };

  const waehlen = (k, fokus) => {
    knoepfe.forEach(b => { b.setAttribute('aria-pressed', b === k); b.tabIndex = b === k ? 0 : -1; });
    jahr.textContent = k.dataset.jahr;
    name.textContent = k.dataset.name;
    const auch = knoepfe.filter(b => b !== k && b.dataset.name === k.dataset.name).map(b => b.dataset.jahr);
    const teile = [];
    if (k.dataset.notiz) teile.push(k.dataset.notiz);
    if (k.dataset.vize) teile.push(`Vize: ${k.dataset.vize}.`);
    if (auch.length) teile.push(`Derselbe Name steht auch bei ${auch.join(', ')}.`);
    mehr.textContent = teile.join(' ');
    if (fokus) k.focus();
  };

  kette.addEventListener('click', e => { const k = e.target.closest('button'); if (k) waehlen(k); });
  kette.addEventListener('keydown', e => {
    const i = knoepfe.indexOf(e.target);
    const ziel = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + proReihe, ArrowUp: i - proReihe, Home: 0, End: knoepfe.length - 1 }[e.key];
    if (i < 0 || ziel === undefined) return;
    e.preventDefault();
    if (knoepfe[ziel]) waehlen(knoepfe[ziel], true);
  });

  feld.addEventListener('input', () => {
    const wort = feld.value.trim().toLocaleLowerCase('de');
    const gefunden = knoepfe.filter(k => {
      const passt = wort.length > 1 && k.dataset.name.toLocaleLowerCase('de').includes(wort);
      k.classList.toggle('treffer', passt);
      return passt;
    });
    kette.classList.toggle('gesucht', wort.length > 1);
    treffer.textContent = wort.length < 2 ? '' : gefunden.length === 0 ? 'Kein König mit diesem Namen'
      : gefunden.length === 1 ? '1 Plakette' : `${gefunden.length} Plaketten`;
    if (gefunden.length) waehlen(gefunden.at(-1));
  });

  new ResizeObserver(haengen).observe(kette);
  haengen();
  waehlen(knoepfe.at(-1));
}
