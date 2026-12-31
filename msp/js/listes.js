/* ==========================================================================
   Concepteur MSP : listes d’officiers-élèves importées (fichier CSV)
   Une liste = une session de formation : { formation (sigle), libelle, code, stagiaires[] }.
   Stockage : localStorage (clé concepteur_msp.listes), propre à ce navigateur. Les listes intégrées de data-portail.js
   restent statiques ; leur masquage est enregistré ici (clé « masquees »). Une liste importée masquée porte le champ masquee: true
   (dans son propre document, donc sans collision avec une liste intégrée de même formation et même code).
   Format du CSV : sans en-tête (un en-tête « GRADE » est toléré), trois colonnes GRADE, PRÉNOM, NOM ; séparateur
   point-virgule, virgule ou tabulation ; UTF-8 (avec ou sans BOM) ou Windows-1252 (Excel).
   Stockage central : les modifications faites ici (ajouter, supprimer, masquer, reafficher) déclenchent MSP.synchro.planifier()
   (js/synchro.js, chargé après ce fichier) ; pourSynchro() et appliquerDistante() sont les deux points d'entrée de ce module.
   Aucune dépendance. Utilisé par : data-portail.js (menus et sélection), modale-listes.js (fenêtre « +/- Liste officiers-élèves »).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var CLE = 'concepteur_msp.listes';
  var VERSION = 1;
  var MAX_STAGIAIRES = 1000;   // par liste
  var MAX_LISTES = 200;
  var MAX_CHAMP = 60;          // longueur d'un prénom ou d'un nom

  /* Grades reconnus : code du CSV -> libellé affiché dans les MSP. Un grade absent de la table est conservé tel quel. */
  var GRADES = {
    LTN: 'Lieutenant(e)',
    CNE: 'Capitaine'
  };

  /* Grades accordés selon le sexe déduit du prénom (sexePrenom) : code du CSV -> { f: féminin, m: masculin }.
     Prénom inconnu ou mixte : libellé neutre de GRADES (« Lieutenant(e) »). Grade absent de cette table : invariable. */
  var GRADES_ACCORD = {
    LTN: { f: 'Lieutenante', m: 'Lieutenant' }
  };

  /* Prénoms usuels (minuscules, sans accent) : liste établie à la main, non exhaustive, ni issue d'un fichier officiel.
     Les prénoms mixtes (Camille, Dominique, Claude, Alix, Sacha, Morgan, Charlie, Andrea, Lou...) sont volontairement absents :
     ils restent en « Lieutenant(e) ». Un prénom absent des deux listes est traité comme inconnu. */
  function ensemblePrenoms(txt) {
    var o = {};
    txt.split(/\s+/).forEach(function (p) { if (p) o[p] = true; });
    return o;
  }
  var PRENOMS_F = ensemblePrenoms(
    'adeline adele agathe alexandra alice amandine amelie anais andree angelique anne annie apolline audrey aude aurelie ' +
    'barbara beatrice benedicte bernadette brigitte capucine carine carole caroline cassandre catherine cecile celine chantal charlotte chloe ' +
    'christelle christiane christine cindy claire clara clemence clementine colette coralie corinne cynthia danielle delphine denise diane dorothee ' +
    'edith eliane elisa elisabeth elise elodie eloise elsa emeline emilie emma emmanuelle estelle eugenie eva eve fabienne fanny fatima ' +
    'flavie flore florence francoise frederique gabrielle gaelle genevieve geraldine germaine ghislaine ginette gisele gwenaelle ' +
    'helene heloise henriette hortense huguette ines ingrid irene isabelle jacqueline jeanne jeannine jennifer jessica jocelyne joelle josephine josette josiane ' +
    'julia julie juliette justine karima karine katia laetitia laura laure laurence lauriane lea leila lena leonie line lisa lola lorraine louise ' +
    'lucette lucie lucile ludivine lydie madeleine maelle maeva magali manon marcelle margaux margot marguerite marie marine marion marlene martine maryse ' +
    'mathilde maud melanie melissa melodie michele michelle micheline mireille monique morgane muriel mylene nadege nadia nadine natacha nathalie nelly ' +
    'nicole nicolette noelle noemie oceane odette odile olivia ophelie oriane pascale patricia paule paulette pauline perrine philippine priscilla ' +
    'rachel raphaelle rebecca regine renee rosalie rose roxane sabine sabrina samira sandra sandrine sarah severine sidonie simone solange solene sonia sophie ' +
    'stephanie suzanne sylvaine sylvette sylviane sylvie therese tiphaine ursula valerie vanessa veronique victoria virginie viviane yasmine yolande yvette yvonne zoe'
  );
  var PRENOMS_M = ensemblePrenoms(
    'adrien ahmed alain alexandre alexis alfred andre anthony antoine arnaud arthur aurelien axel aymeric ' +
    'baptiste bastien benjamin benoit bernard bertrand brian brice bruno bryan cedric charles christian christophe clement cyril cyrille ' +
    'damien daniel david denis didier dimitri dylan eddy edouard eloi emmanuel emilien eric etienne fabien fabrice florent florian francis franck francois frederic ' +
    'gabriel gael gaetan gauthier georges gerard gilbert gilles gregoire gregory guillaume guy gwenael henri herve hugo jacques jean jeremy jerome jimmy joel johan jonathan jordan joseph julien justin ' +
    'karim kevin kilian laurent leo leon lilian lionel loic louis luc lucas lucien ludovic marc marcel mario mathieu mathis matthieu maurice max maxence maxime mehdi mickael michel mohamed ' +
    'nathan nicolas noel nolan olivier oscar pablo pascal patrice patrick paul philippe pierre quentin rachid raphael regis remi remy renaud rene richard robert rodolphe rodrigue roger roland romain ronan rudy ' +
    'samuel sebastien serge simon sofiane stephane steve sylvain teddy theo thibault thibaut thierry thomas tom tony tristan valentin victor vincent vivien wilfried xavier yann yannick yoann yohan youssef yves'
  );

  /* Sexe déduit du prénom : 'f', 'm' ou '' (inconnu ou mixte). Seul le premier prénom compte (Jean-Marie : jean, Marie-Claire : marie). */
  function sexePrenom(prenom) {
    var p = sansAccent(String(prenom || '').trim()).split(/[\s'’-]+/)[0];
    if (!p) return '';
    if (Object.prototype.hasOwnProperty.call(PRENOMS_F, p)) return 'f';
    if (Object.prototype.hasOwnProperty.call(PRENOMS_M, p)) return 'm';
    return '';
  }

  /* Sigle de formation et code de session : ASCII sans point (le point sépare les parties de la clé des sauvegardes
     automatiques : concepteur_msp.autosave.<formation>.<code>.<identifiant>) */
  var RE_SIGLE = /^[A-Z0-9_-]{1,20}$/;
  var RE_CODE = /^[A-Za-z0-9_-]{1,40}$/;

  var etat = { listes: [], masquees: [] };

  function ligne(v, max) {
    return typeof v === 'string' ? v.replace(/[\u0000-\u001f ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
  }
  function cle(f, c) { return f + '|' + c; }
  /* Libellé du grade ; prenom (facultatif) sert à accorder le grade au sexe déduit (GRADES_ACCORD) */
  function gradeLibelle(g, prenom) {
    var k = String(g || '').trim().toUpperCase();
    if (Object.prototype.hasOwnProperty.call(GRADES_ACCORD, k)) {
      var accorde = GRADES_ACCORD[k][sexePrenom(prenom)];
      if (accorde) return accorde;
    }
    return Object.prototype.hasOwnProperty.call(GRADES, k) ? GRADES[k] : String(g || '').trim();
  }
  function gradeConnu(g) { return Object.prototype.hasOwnProperty.call(GRADES, String(g || '').trim().toUpperCase()); }
  function sigleValide(s) { var v = String(s || '').trim().toUpperCase(); return RE_SIGLE.test(v) ? v : ''; }
  function codeValide(c) { var v = String(c || '').trim(); return RE_CODE.test(v) ? v : ''; }

  /* Identifiant « NOM Prénom » (clé de sauvegarde, même forme que les stagiaires intégrés) et identité « Grade Prénom NOM » */
  function decorer(s) {
    return {
      grade: s.grade, prenom: s.prenom, nom: s.nom,
      id: s.nom + ' ' + s.prenom,
      identite: [gradeLibelle(s.grade, s.prenom), s.prenom, s.nom].filter(Boolean).join(' ')
    };
  }

  function stagiaireValide(o) {
    if (!o || typeof o !== 'object') return null;
    var s = { grade: ligne(o.grade, 10), prenom: ligne(o.prenom, MAX_CHAMP), nom: ligne(o.nom, MAX_CHAMP) };
    return (s.prenom && s.nom) ? s : null;
  }
  function listeValide(o) {
    if (!o || typeof o !== 'object') return null;
    var f = sigleValide(o.formation), c = codeValide(o.code);
    if (!f || !c || !Array.isArray(o.stagiaires)) return null;
    var vus = {}, st = [];
    o.stagiaires.slice(0, MAX_STAGIAIRES).forEach(function (x) {
      var s = stagiaireValide(x);
      if (!s || vus[s.nom + ' ' + s.prenom]) return;
      vus[s.nom + ' ' + s.prenom] = true;
      st.push(decorer(s));
    });
    if (!st.length) return null;
    var l = { formation: f, libelle: ligne(o.libelle, 100) || f, code: c, creeLe: ligne(o.creeLe, 40), stagiaires: st };
    if (o.masquee === true) l.masquee = true;   // champ présent seulement si vrai : texte inchangé pour les listes visibles
    return l;
  }

  /* ----- Stockage ----- */
  function charger() {
    var e = { listes: [], masquees: [] };
    try {
      var brut = localStorage.getItem(CLE);
      var o = brut ? JSON.parse(brut) : null;
      if (o && typeof o === 'object') {
        var vus = {};
        (Array.isArray(o.listes) ? o.listes : []).slice(0, MAX_LISTES).forEach(function (x) {
          var l = listeValide(x);
          if (l && !vus[cle(l.formation, l.code)]) { vus[cle(l.formation, l.code)] = true; e.listes.push(l); }
        });
        (Array.isArray(o.masquees) ? o.masquees : []).slice(0, 500).forEach(function (m) {
          if (typeof m === 'string' && /^[A-Z0-9_-]{1,20}\|[A-Za-z0-9_-]{1,40}$/.test(m) && e.masquees.indexOf(m) < 0) e.masquees.push(m);
        });
      }
    } catch { /* stockage indisponible ou contenu illisible : aucune liste importée */ }
    etat = e;
  }

  function ecrire() {
    try {
      localStorage.setItem(CLE, JSON.stringify({
        v: VERSION,
        listes: etat.listes.map(function (l) {
          var o = {
            formation: l.formation, libelle: l.libelle, code: l.code, creeLe: l.creeLe,
            stagiaires: l.stagiaires.map(function (s) { return { grade: s.grade, prenom: s.prenom, nom: s.nom }; })
          };
          if (l.masquee) o.masquee = true;
          return o;
        }),
        masquees: etat.masquees
      }));
      return true;
    } catch { return false; }
  }

  /* Applique une modification à l'état puis l'écrit ; l'état précédent est rétabli si l'écriture échoue */
  function modifier(fn) {
    var avant = { listes: etat.listes.slice(), masquees: etat.masquees.slice() };
    fn();
    if (ecrire()) return true;
    etat = avant;
    return false;
  }

  /* ----- Lecture ----- */
  function toutes() { return etat.listes.slice(); }
  function trouver(f, c) {
    for (var i = 0; i < etat.listes.length; i++) if (etat.listes[i].formation === f && etat.listes[i].code === c) return etat.listes[i];
    return null;
  }
  function formationsImportees() {
    var res = [], vus = {};
    etat.listes.forEach(function (l) {
      if (!vus[l.formation]) { vus[l.formation] = true; res.push({ sigle: l.formation, libelle: l.libelle }); }
    });
    return res;
  }
  /* Libellé d'une formation créée par import (celui de la première liste importée), '' si inconnue */
  function libelleImporte(sigle) {
    var f = formationsImportees().filter(function (x) { return x.sigle === sigle; })[0];
    return f ? f.libelle : '';
  }
  function masquee(f, c) { return etat.masquees.indexOf(cle(f, c)) >= 0; }

  /* ----- Écriture (valeur de retour : true si enregistré) ----- */
  /* Après une modification locale réussie : envoi au stockage central (js/synchro.js, absent = sans effet) */
  function notifier(ok) {
    if (ok && MSP.synchro && typeof MSP.synchro.planifier === 'function') MSP.synchro.planifier();
    return ok;
  }
  function ajouter(o) {
    var l = listeValide(o);
    if (!l) return false;
    l.creeLe = new Date().toISOString();
    /* un libellé déjà connu pour ce sigle (autre liste importée) reste celui de la formation */
    var lib = libelleImporte(l.formation);
    if (lib) l.libelle = lib;
    return notifier(modifier(function () {
      var i = -1;
      etat.listes.forEach(function (x, k) { if (x.formation === l.formation && x.code === l.code) i = k; });
      if (i >= 0) etat.listes[i] = l; else etat.listes.push(l);
    }));
  }
  function supprimer(f, c) {
    return notifier(modifier(function () {
      etat.listes = etat.listes.filter(function (x) { return !(x.formation === f && x.code === c); });
    }));
  }
  function masquer(f, c) {
    return notifier(modifier(function () { if (etat.masquees.indexOf(cle(f, c)) < 0) etat.masquees.push(cle(f, c)); }));
  }
  function reafficher(f, c) {
    return notifier(modifier(function () { etat.masquees = etat.masquees.filter(function (m) { return m !== cle(f, c); }); }));
  }
  /* Liste importée : masquée (oui = true) ou réaffichée. Objet remplacé, jamais modifié en place (retour arrière de modifier()) */
  function masquerImportee(f, c, oui) {
    var i = -1;
    etat.listes.forEach(function (x, k) { if (x.formation === f && x.code === c) i = k; });
    if (i < 0) return false;
    return notifier(modifier(function () {
      var l = Object.assign({}, etat.listes[i]);
      if (oui) l.masquee = true; else delete l.masquee;
      etat.listes[i] = l;
    }));
  }

  /* ----- Stockage central (js/synchro.js) ----- */
  /* État à envoyer : listes importées (sans champs calculés) et listes intégrées masquées */
  function pourSynchro() {
    return {
      listes: etat.listes.map(function (l) {
        var o = {
          formation: l.formation, libelle: l.libelle, code: l.code, creeLe: l.creeLe,
          stagiaires: l.stagiaires.map(function (s) { return { grade: s.grade, prenom: s.prenom, nom: s.nom }; })
        };
        if (l.masquee) o.masquee = true;
        return o;
      }),
      masquees: etat.masquees.slice()
    };
  }
  /* Applique un document reçu du serveur, après la même validation qu'un import : { liste } | { retirer: [formation, code] } | { masquees: [...] }.
     N'envoie rien au serveur (ce n'est pas une modification locale). Renvoie vrai si l'état est maintenant celui demandé. */
  function appliquerDistante(o) {
    if (!o || typeof o !== 'object') return false;
    charger();   // état relu : une autre fenêtre du navigateur a pu modifier les listes
    if (o.liste) {
      var l = listeValide(o.liste);
      if (!l) return false;
      return modifier(function () {
        var i = -1;
        etat.listes.forEach(function (x, k) { if (x.formation === l.formation && x.code === l.code) i = k; });
        if (i >= 0) etat.listes[i] = l; else etat.listes.push(l);
        if (etat.listes.length > MAX_LISTES) etat.listes = etat.listes.slice(-MAX_LISTES);
      });
    }
    if (Array.isArray(o.retirer) && o.retirer.length === 2) {
      return modifier(function () {
        etat.listes = etat.listes.filter(function (x) { return !(x.formation === o.retirer[0] && x.code === o.retirer[1]); });
      });
    }
    if (Array.isArray(o.masquees)) {
      var m = [];
      o.masquees.slice(0, 500).forEach(function (x) {
        if (typeof x === 'string' && /^[A-Z0-9_-]{1,20}\|[A-Za-z0-9_-]{1,40}$/.test(x) && m.indexOf(x) < 0) m.push(x);
      });
      return modifier(function () { etat.masquees = m; });
    }
    return false;
  }

  /* ----- Lecture du fichier CSV ----- */
  /* Octets -> texte : UTF-8 strict (BOM retiré), à défaut Windows-1252 (enregistrement « CSV » d'Excel en français) */
  function decoder(buf) {
    var u8 = new Uint8Array(buf);
    var txt;
    try { txt = new TextDecoder('utf-8', { fatal: true }).decode(u8); }
    catch { txt = new TextDecoder('windows-1252').decode(u8); }
    return txt.replace(/^﻿/, '');
  }

  /* Séparateur : le plus fréquent entre « ; », « , » et tabulation sur la première ligne non vide (« ; » en cas d'égalité) */
  function separateur(txt) {
    var l = txt.split(/\r\n|\n|\r/).filter(function (x) { return x.trim() !== ''; })[0] || '';
    var best = ';', max = -1;
    [';', ',', '\t'].forEach(function (s) {
      var n = l.split(s).length - 1;
      if (n > max) { max = n; best = s; }
    });
    return best;
  }

  /* Lignes -> cellules, avec guillemets (RFC 4180 simplifié : "" pour un guillemet, saut de ligne autorisé entre guillemets) */
  function lignesCsv(txt, sep) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt.charAt(i);
      if (q) {
        if (c === '"') {
          if (txt.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false;
        } else cell += c;
      } else if (c === '"' && cell.trim() === '') { q = true; cell = ''; }
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && txt.charAt(i + 1) === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (q) throw new Error('guillemet non fermé dans le fichier');
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function sansAccent(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /* Prénom écrit tout en majuscules ou tout en minuscules : première lettre de chaque partie en capitale (Jean-Laurent) */
  function titre(s) {
    if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
    return s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
  }

  /**
   * @param {ArrayBuffer} buf contenu du fichier
   * @returns {{ stagiaires: Array, inconnus: string[] }} stagiaires triés (nom, prénom) ; inconnus : grades absents de la table
   * @throws {Error} message destiné à l'utilisateur (toutes les lignes en défaut sont listées, 5 au plus)
   */
  function analyserCsv(buf) {
    var txt = decoder(buf);
    var rows = lignesCsv(txt, separateur(txt));
    var erreurs = [], res = [], vus = {}, inconnus = [], premiere = true;
    rows.forEach(function (r, i) {
      var cells = r.map(function (x) { return ligne(x, 200); });
      while (cells.length && cells[cells.length - 1] === '') cells.pop();
      if (!cells.length) return;
      var n = i + 1;
      if (premiere) {
        premiere = false;
        if (sansAccent(cells[0]) === 'grade') return;   // en-tête facultatif
      }
      if (cells.length !== 3 || cells.some(function (x) { return x === ''; })) {
        erreurs.push('ligne ' + n + ' : 3 colonnes renseignées attendues (GRADE, PRÉNOM, NOM), ' + cells.length + ' trouvée' + (cells.length > 1 ? 's' : ''));
        return;
      }
      if (cells[1].length > MAX_CHAMP || cells[2].length > MAX_CHAMP || cells[0].length > 10) {
        erreurs.push('ligne ' + n + ' : champ trop long');
        return;
      }
      var s = { grade: cells[0].toUpperCase(), prenom: titre(cells[1]), nom: cells[2].toLocaleUpperCase('fr') };
      var k = sansAccent(s.nom + ' ' + s.prenom);
      if (vus[k]) { erreurs.push('ligne ' + n + ' : doublon de la ligne ' + vus[k].ligne + ' (' + s.nom + ' ' + s.prenom + ')'); return; }
      vus[k] = { ligne: n };
      if (!gradeConnu(s.grade) && inconnus.indexOf(s.grade) < 0) inconnus.push(s.grade);
      res.push(s);
    });
    if (erreurs.length) {
      throw new Error('import refusé, ' + erreurs.slice(0, 5).join(' ; ') + (erreurs.length > 5 ? ' ; … (' + erreurs.length + ' lignes en défaut)' : ''));
    }
    if (!res.length) throw new Error('aucun officier-élève trouvé dans le fichier');
    if (res.length > MAX_STAGIAIRES) throw new Error('trop d’officiers-élèves (' + MAX_STAGIAIRES + ' au maximum)');
    res.sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'); });
    return { stagiaires: res, inconnus: inconnus };
  }

  charger();

  MSP.listes = {
    charger: charger,
    toutes: toutes,
    trouver: trouver,
    formationsImportees: formationsImportees,
    libelleImporte: libelleImporte,
    masquee: masquee,
    ajouter: ajouter,
    supprimer: supprimer,
    masquer: masquer,
    reafficher: reafficher,
    masquerImportee: masquerImportee,
    analyserCsv: analyserCsv,
    pourSynchro: pourSynchro,
    appliquerDistante: appliquerDistante,
    sigleValide: sigleValide,
    codeValide: codeValide
  };
})(window.MSP = window.MSP || {});
