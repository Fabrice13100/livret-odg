/* Assistant du livret (option B choisie le 31/12/2026) : bulle en bas à droite, mode Livret et mode Web.
   Fonctionnement : 1) cherche d'abord dans les questions-réponses validées (js/assistant-data.js) ; 2) sinon cherche le mot dans les textes des pages du livret
   (pages accessibles au profil, notices d'aide et RGPD) et propose les pages qui le contiennent ; 3) sinon le dit. Il n'invente jamais.
   Garanties : fonctionne hors ligne (aucune requête réseau, aucun stockage : les questions ne sont ni envoyées ni conservées) ; ne lit jamais les saisies
   (les textes viennent du contenu d'origine des pages, content/*.html via js/content-bundle.js, avec champs, valeurs et images retirés) ; jamais imprimé (.chrome).
   Dépend de js/app.js (Livret, ROLE, allerA, modeWeb, webGroupe, swAller, titreMenu) : chargé après lui. Préfixe as- (CSS : css/assistant.css, HTML : #assistant). */
(function () {
  'use strict';
  const racine = document.getElementById('assistant');
  if (!racine || typeof Livret === 'undefined') return;
  const DATA = window.LF_ASSISTANT || { qr: [], synonymes: [] };
  const $a = (sel, ctx) => (ctx || document).querySelector(sel);
  const bulle = $a('#asBulle'), panneau = $a('#asPanel'), form = $a('#asForm'), champ = $a('#asQ'), journal = $a('#asLog');
  if (!bulle || !panneau || !form || !champ || !journal) return;

  /* ---------- Normalisation : minuscules, sans accents ni ponctuation, racine des mots ---------- */
  const norm = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const MOTS_VIDES = new Set(('le la les l un une des du de d et ou a au aux en dans sur sous pour par avec sans ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs ' +
    'je tu il elle on nous vous ils elles me te se y qui que quoi dont ne pas plus est suis es sommes etes sont etre avoir ai as avons avez ont fait faire peut peux peuvent puis dois doit ' +
    'faut veux veut vais va comment quel quelle quels quelles quand pourquoi combien est ce c s qu j m t n si alors donc car mais ni aussi tout tous toute toutes tres bien cela ca ceci ' +
    'voici voila svp merci bonjour salut cherche chercher trouver trouve besoin savoir veux voudrais ici voir afficher quelques sert permet possible').split(' '));
  
  const SUFFIXES = ['ations', 'ation', 'ements', 'ement', 'ments', 'ment', 'ions', 'ion', 'ables', 'able', 'euses', 'euse', 'eurs', 'eur', 'trices', 'trice', 'ees', 'ee', 'es', 'er', 'ez', 'ent', 'ant', 'e', 's', 'x'];
  function racineMot(m) {
    for (let passe = 0; passe < 2; passe++) {
      const s = SUFFIXES.find((x) => m.length - x.length >= 4 && m.endsWith(x));
      if (!s) break;
      m = m.slice(0, m.length - s.length);
    }
    return m;
  }
  const GENERIQUES = new Set('livret page rubrique formation officier eleve onglet bouton'.split(' ').map(racineMot)); // mots trop généraux pour chercher
  const jetons = (texte) => norm(texte).split(' ').filter(Boolean);
  const racines = (texte) => jetons(texte).filter((m) => !MOTS_VIDES.has(m)).map(racineMot);

  /* ---------- Mots voisins (assistant-data.js) : racine -> racines du groupe ---------- */
  const groupes = new Map();
  (DATA.synonymes || []).forEach((g) => {
    const rs = Array.from(new Set(g.flatMap((m) => racines(m))));
    rs.forEach((r) => { groupes.set(r, Array.from(new Set((groupes.get(r) || []).concat(rs)))); });
  });
  const variantes = (r) => groupes.get(r) || [r];
  /* Un document (ensemble de racines) contient la racine r ? Égalité, ou préfixe (r d'au moins 5 lettres) : « debrief » trouve « debriefing » */
  function contient(doc, r) {
    if (doc.has(r)) return true;
    if (r.length < 5) return false;
    for (const d of doc) if (d.length > r.length && d.startsWith(r)) return true;
    return false;
  }
  const trouve = (doc, r) => variantes(r).some((v) => contient(doc, v));

  /* ---------- Questions-réponses ----------
     Pour chaque mot de la question posée : 1 si le mot figure dans les questions de l'entrée, 0,8 s'il figure dans ses mots-clés, 0,6 et 0,5 pour un mot voisin (synonyme).
     Les mots généraux (livret, page, rubrique...) comptent 0,4 fois moins. Une entrée est retenue si elle couvre au moins 60 % de la question. */
  const QR = (DATA.qr || []).map((q) => ({
    q, qset: new Set(racines((q.questions || []).join(' '))), mset: new Set(racines((q.mots || []).join(' ')))
  }));
  const dfQr = new Map();
  QR.forEach((e) => new Set([...e.qset, ...e.mset]).forEach((r) => dfQr.set(r, (dfQr.get(r) || 0) + 1)));
  const poids = (r) => Math.log(1 + QR.length / (1 + Math.max(...variantes(r).map((v) => dfQr.get(v) || 0)))) * (GENERIQUES.has(r) ? 0.4 : 1);
  function credit(e, r) {
    if (contient(e.qset, r)) return 1;
    if (contient(e.mset, r)) return 0.8;
    const vs = variantes(r).filter((v) => v !== r);
    if (vs.some((v) => contient(e.qset, v))) return 0.6;
    if (vs.some((v) => contient(e.mset, v))) return 0.5;
    return 0;
  }
  function chercherQr(toks) {
    const total = toks.reduce((s, r) => s + poids(r), 0) || 1;
    return QR.map((e) => {
      const score = toks.reduce((s, r) => s + poids(r) * credit(e, r), 0);
      return { e, couv: score / total, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.couv - a.couv || b.score - a.score);
  }

  /* ---------- Index des textes du livret (construit à la première ouverture) ---------- */
  let index = null;
  const RETIRER = 'script, style, svg, img, input, textarea, select, [contenteditable], .v, .lv, [data-sync], [data-photo-stagiaire], .chrome, .hd, .ft';
  /* Texte d'un élément avec un espace entre éléments voisins (« S.2<b>Animer</b> » ne doit pas devenir « S.2Animer ») */
  function texteDe(n) {
    const c = n.cloneNode(true);
    c.querySelectorAll('*').forEach((x) => { x.prepend(' '); x.append(' '); });
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  function motsDe(texte) {
    const out = [];
    texte.split(/\s+/).forEach((o) => { if (o) out.push({ o, s: racines(o) }); });
    return out;
  }
  function doc(libelle, texte, cible) {
    const mots = motsDe(texte);
    const set = new Set();
    mots.forEach((m) => m.s.forEach((r) => set.add(r)));
    return { libelle, mots, set, cible, titreSet: new Set(racines(libelle)) };
  }
  function titreItem(nav) {
    const it = Livret.items.find((i) => i.id === nav);
    return it ? (typeof titreMenu === 'function' ? titreMenu(it) : it.titre) : '';
  }
  function construireIndex() {
    const docs = [];
    const contenu = window.LIVRET_CONTENT || { manifest: { pages: [] }, files: {} };
    const parseur = new DOMParser();
    (contenu.manifest.pages || []).forEach((p) => {
      const html = contenu.files && contenu.files[p.file];
      if (!html) return;
      const section = parseur.parseFromString(html, 'text/html').querySelector('section.page');
      if (!section || !Livret.pages[section.id] || !section.dataset.nav) return; // seulement les pages présentes pour le profil
      if (typeof adapterAuRole === 'function') adapterAuRole(section);
      section.querySelectorAll(RETIRER).forEach((n) => n.remove());
      const rub = titreItem(section.dataset.nav);
      const part = section.querySelector('.ph-part');
      const partie = part ? ', partie ' + part.textContent.trim() : '';
      const h2 = section.querySelector('h2');
      const titre = (rub || (h2 ? h2.textContent.trim() : section.id)) + partie;
      docs.push(doc(titre, texteDe(section), { type: 'page', id: section.id }));
    });
    // Notices d'aide (onglet « À savoir » et onglet du profil) et RGPD : un bloc par paragraphe ou point de liste
    const dlgAide = document.getElementById('aideDialog');
    if (dlgAide) {
      dlgAide.querySelectorAll('.ai-pan').forEach((pan) => {
        if (pan.dataset.ai !== 'savoir' && pan.dataset.ai !== ROLE) return;
        pan.querySelectorAll('li, p').forEach((n) => {
          const t = texteDe(n);
          if (t.length > 25 && !n.querySelector('li')) docs.push(doc('Aide', t, { type: 'aide', onglet: pan.dataset.ai }));
        });
      });
    }
    const corps = document.getElementById('rgpdCorps');
    if (corps) {
      corps.querySelectorAll('li, p').forEach((n) => {
        const t = texteDe(n);
        if (t.length > 25 && !n.querySelector('li')) docs.push(doc('Notice RGPD', t, { type: 'rgpd' }));
      });
    }
    return docs;
  }
  function chercherTextes(toks) {
    if (!index || !index.length) index = construireIndex();
    const n = toks.length;
    const requis = n <= 2 ? n : Math.ceil(n * 0.6);
    const res = [];
    index.forEach((d) => {
      const ok = toks.filter((r) => trouve(d.set, r));
      if (ok.length < requis || !ok.length) return;
      let occ = 0;
      d.mots.forEach((m) => { if (toks.some((r) => m.s.some((s) => variantes(r).some((v) => s === v || (v.length >= 5 && s.startsWith(v)))))) occ++; });
      const titre = toks.filter((r) => trouve(d.titreSet, r)).length;
      res.push({ d, score: ok.length * 100 + Math.min(occ, 9) * 5 + titre * 20 });
    });
    res.sort((a, b) => b.score - a.score);
    // pas plus de 2 blocs d'aide ou de RGPD, 5 résultats au total
    const sorties = []; let aide = 0;
    res.forEach((r) => {
      if (sorties.length >= 5) return;
      if (r.d.cible.type !== 'page') { if (aide >= 2) return; aide++; }
      sorties.push(r);
    });
    return sorties;
  }
  /* Extrait autour du premier mot trouvé : tableau de fragments { t, m } (m = mot trouvé) */
  function extrait(d, toks) {
    const ok = (m) => toks.some((r) => m.s.some((s) => variantes(r).some((v) => s === v || (v.length >= 5 && s.startsWith(v)))));
    let i = d.mots.findIndex(ok);
    if (i < 0) i = 0;
    const de = Math.max(0, i - 7), a = Math.min(d.mots.length, i + 12);
    const frag = d.mots.slice(de, a).map((m) => ({ t: m.o, m: ok(m) }));
    return { frag, avant: de > 0, apres: a < d.mots.length };
  }

  /* ---------- Navigation ---------- */
  const reduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function allerPage(id) {
    fermer(false);
    allerA(id);
    setTimeout(() => {
      const p = Livret.pages[id];
      if (!p) return;
      if (typeof modeWeb === 'function' && modeWeb() && webGroupe(id).length > 1 && typeof swAller === 'function') { swAller(id); return; }
      if (typeof modeWeb === 'function' && modeWeb()) window.scrollTo({ top: 0, behavior: reduit() ? 'auto' : 'smooth' });
      p.setAttribute('tabindex', '-1'); // le focus suit la page atteinte (clavier, lecteurs d'écran) ; tabindex retiré dès qu'il la quitte
      p.focus({ preventScroll: true });
      p.addEventListener('blur', () => p.removeAttribute('tabindex'), { once: true });
    }, 160);
  }
  function ouvrirAction(a, onglet) {
    fermer(false);
    const bouton = a === 'aide' ? $a('#aideToggle') : a === 'rgpd' ? $a('#rgpdToggle') : $a('#ddToggle');
    if (!bouton) return;
    bouton.click();
    if (a === 'aide' && onglet) { const t = $a('.ai-tab[data-ai="' + onglet + '"]', document.getElementById('aideDialog')); if (t) t.click(); }
  }
  /* Première page d'une rubrique accessible au profil : le bouton du menu en porte l'identifiant (data-go) */
  function pageDeRubrique(idItem) {
    const b = document.querySelector('[data-nav-item="' + idItem + '"]');
    return b && b.dataset.go ? b.dataset.go : null;
  }

  /* ---------- Affichage ---------- */
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
  function bouton(txt, cls, fn) { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function ajouter(msg) {
    journal.insertBefore(msg, journal.firstChild); // le plus récent en haut : le clavier y arrive juste après le champ
    while (journal.children.length > 8) journal.removeChild(journal.lastChild);
    journal.scrollTop = 0;
  }
  function bulleQuestion(texte) { const m = el('div', 'as-msg as-moi'); m.appendChild(el('p', '', texte)); return m; }
  function lienPage(id, etiquette) { return bouton(etiquette, 'as-lien', () => allerPage(id)); }
  function reponseQr(q) {
    const m = el('div', 'as-msg as-bot');
    const rep = (q.reponses && q.reponses[ROLE]) || q.reponse || '';
    const liens = el('div', 'as-liens');
    const refus = [];
    const cibles = (q.rubriques || []).length + (q.pages || []).length;
    const accessibles = (q.rubriques || []).filter((r) => pageDeRubrique(r)).length + (q.pages || []).filter((pg) => Livret.pages[pg.id]).length;
    // rubrique(s) concernée(s) inaccessible(s) au profil : on ne détaille pas une démarche qu'il ne peut pas faire (sauf réponse propre à son profil), on le dit
    if (!(cibles && !accessibles) || (q.reponses && q.reponses[ROLE])) m.appendChild(el('p', '', rep));
    (q.rubriques || []).forEach((r) => {
      const page = pageDeRubrique(r);
      const it = Livret.items.find((i) => i.id === r);
      if (page && it) liens.appendChild(lienPage(page, 'Aller à : ' + titreItem(r)));
      else { const li = (typeof LF !== 'undefined' && LF.findItem) ? LF.findItem(r) : null; if (li) refus.push(li.menu || li.titre); }
    });
    (q.pages || []).forEach((pg) => { if (Livret.pages[pg.id]) liens.appendChild(lienPage(pg.id, 'Aller à : ' + pg.libelle)); else { const li = pg.rubrique && typeof LF !== 'undefined' && LF.findItem ? LF.findItem(pg.rubrique) : null; refus.push(li ? (li.menu || li.titre) : pg.libelle); } }); // page précise (ex. partie 6/6 du PAA)
    if (q.dynamique === 'rubriques') {
      const acc = Livret.items.map((i) => titreItem(i.id)).filter(Boolean);
      m.appendChild(el('p', 'as-sous', 'Rubriques accessibles avec votre profil : ' + acc.join(', ') + '.'));
    }
    if (refus.length && !liens.children.length) m.appendChild(el('p', 'as-sous', (refus.length > 1 ? 'Les rubriques « ' : 'La rubrique « ') + refus.join(' », « ') + (refus.length > 1 ? ' » ne sont pas accessibles' : ' » n’est pas accessible') + ' avec votre profil.'));
    if (q.action) liens.appendChild(bouton(q.action === 'aide' ? 'Ouvrir l’aide' : q.action === 'rgpd' ? 'Ouvrir la notice RGPD' : 'Ouvrir « Exporter »', 'as-lien as-lien-2', () => ouvrirAction(q.action, q.onglet)));
    if (liens.children.length) m.appendChild(liens);
    return m;
  }
  function reponseTextes(brut, toks, resultats, avecRien) {
    const m = el('div', 'as-msg as-bot');
    if (!resultats.length) {
      m.appendChild(el('p', '', 'Je n’ai rien trouvé sur « ' + brut + ' » dans les textes du livret. Essayez avec un autre mot, ou consultez l’aide.'));
      const liens = el('div', 'as-liens');
      liens.appendChild(bouton('Ouvrir l’aide', 'as-lien as-lien-2', () => ouvrirAction('aide', 'savoir')));
      m.appendChild(liens);
      return m;
    }
    m.appendChild(el('p', '', 'Voici où « ' + brut + ' » apparaît dans le livret :'));
    const ul = el('ul', 'as-res');
    resultats.forEach((r) => {
      const li = el('li', 'as-r');
      const c = r.d.cible;
      const titre = el('b', 'as-rt', r.d.libelle);
      li.appendChild(titre);
      const ex = extrait(r.d, toks);
      const p = el('p', 'as-ex');
      if (ex.avant) p.appendChild(document.createTextNode('… '));
      ex.frag.forEach((f, i) => {
        if (i) p.appendChild(document.createTextNode(' '));
        if (f.m) p.appendChild(el('mark', '', f.t)); else p.appendChild(document.createTextNode(f.t));
      });
      if (ex.apres) p.appendChild(document.createTextNode(' …'));
      li.appendChild(p);
      if (c.type === 'page') li.appendChild(lienPage(c.id, 'Aller à cette page'));
      else li.appendChild(bouton(c.type === 'aide' ? 'Ouvrir l’aide' : 'Ouvrir la notice RGPD', 'as-lien as-lien-2', () => ouvrirAction(c.type, c.onglet)));
      ul.appendChild(li);
    });
    m.appendChild(ul);
    return m;
  }
  function pasAssezPrecis() {
    const m = el('div', 'as-msg as-bot');
    m.appendChild(el('p', '', 'Pouvez-vous préciser avec un mot plus précis (par exemple : badge, PAA, photo, valider) ?'));
    return m;
  }

  /* ---------- Traitement d'une question ---------- */
  /* Un mot est « connu » s'il figure (ou si un mot voisin figure) dans les questions-réponses ou dans les textes du livret ; les mots inconnus (« sert », « combien »...) ne comptent pas dans la recherche */
  let vocabulaire = null;
  function connu(r) {
    if (!vocabulaire) { vocabulaire = new Set(); (index || []).forEach((d) => d.set.forEach((x) => vocabulaire.add(x))); }
    return variantes(r).some((v) => dfQr.has(v) || contient(vocabulaire, v));
  }
  function suggestions(liste, titre) {
    const aussi = el('div', 'as-aussi');
    aussi.appendChild(el('span', 'as-aussi-t', titre));
    liste.forEach((x) => aussi.appendChild(bouton(x.e.q.questions[0], 'as-chip', () => { ajouter(reponseQr(x.e.q)); ajouter(bulleQuestion(x.e.q.questions[0])); })));
    return aussi;
  }
  function poser(brut) {
    const texte = String(brut || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (texte.length < 2) return;
    if (!index || !index.length) index = construireIndex();
    const tous = Array.from(new Set(racines(texte)));
    const connus = tous.filter(connu);
    const sig = connus.filter((r) => !GENERIQUES.has(r)); // pour la recherche dans les textes, les mots généraux (livret, page...) sont ignorés
    let m;
    if (!tous.length || (!connus.length && tous.every((r) => GENERIQUES.has(r)))) m = pasAssezPrecis();
    else if (!connus.length) m = reponseTextes(texte, tous, []);
    else {
      const qr = chercherQr(connus);
      // question faite seulement de mots généraux (« rubriques », « page ») : réponse seulement si une entrée se détache nettement, sinon on demande de préciser
      const net = qr.length && qr[0].couv >= 0.6 && (sig.length || !qr[1] || qr[1].couv < qr[0].couv - 0.2 || qr[1].score < qr[0].score * 0.8);
      if (!sig.length && !net) m = pasAssezPrecis();
      else if (qr.length && qr[0].couv >= 0.6) {
        m = reponseQr(qr[0].e.q);
        const autres = qr.slice(1, 3).filter((x) => x.couv >= 0.5);
        if (autres.length) m.appendChild(suggestions(autres, 'Voir aussi :'));
        if (sig.length) {
          const cherche = el('div', 'as-liens');
          cherche.appendChild(bouton('Chercher « ' + texte + ' » dans les pages', 'as-lien as-lien-2', () => { ajouter(reponseTextes(texte, sig, chercherTextes(sig))); }));
          m.appendChild(cherche);
        }
      } else {
        const res = sig.length ? chercherTextes(sig) : [];
        m = reponseTextes(texte, sig.length ? sig : tous, res);
        const proches = qr.filter((x) => x.couv >= 0.35).slice(0, 3);
        if (proches.length && !res.length) m.appendChild(suggestions(proches, 'Vouliez-vous dire :'));
      }
    }
    ajouter(m); // la réponse, puis la question au-dessus d'elle (le plus récent en haut)
    ajouter(bulleQuestion(texte));
  }

  /* ---------- Ouverture et fermeture ---------- */
  const ouvert = () => !panneau.hidden;
  function ouvrir() {
    if (typeof swOuvert === 'function' && swOuvert() && typeof swFermer === 'function') swFermer(false); // un seul volet flottant à la fois
    panneau.hidden = false;
    bulle.setAttribute('aria-expanded', 'true');
    champ.focus();
  }
  function fermer(rendreFocus) {
    panneau.hidden = true;
    bulle.setAttribute('aria-expanded', 'false');
    if (rendreFocus) bulle.focus();
  }
  bulle.addEventListener('click', () => { if (ouvert()) fermer(true); else ouvrir(); });
  $a('#asX').addEventListener('click', () => fermer(true));
  racine.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouvert()) { e.stopPropagation(); fermer(true); } });
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = champ.value; champ.value = ''; poser(t); champ.focus(); });
  const tabSw = document.getElementById('swTab');
  if (tabSw) tabSw.addEventListener('click', () => { if (ouvert()) fermer(false); }); // l'ouverture du sommaire flottant referme l'assistant
  // changement de mode (Livret / Web) : l'assistant reste, le panneau se referme pour ne pas masquer la page
  document.addEventListener('mode-change', () => { if (ouvert()) fermer(false); });
})();
