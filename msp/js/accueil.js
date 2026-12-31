/* ==========================================================================
   Concepteur MSP : écran d'accueil (carte « Évaluer un officier-élève »)
   Évaluation : quatre menus en cascade (formation, code, stagiaire, situation). Le choix d’un officier-élève actif active le menu « Situation »
   (catégorie des MSP, ou toutes) ; la liste des MSP correspondantes s'affiche, puis « VALIDER » ouvre toutes les MSP du stagiaire dans
   l'éditeur, positionné sur la MSP choisie (MSP.app.ouvrirEvaluation). La création de fiches passe par le bouton « + Créer une MSP » du header (app.js).
   Le bouton « Fermer » masque la carte ; elle est réaffichée par afficher() (bouton « Évaluer un officier-élève » du header) et par reinitialiser() (retour à l'accueil).
   Le nombre de MSP annoncé vient de la bibliothèque (MSP.biblio). Données et règles d'activation : data-portail.js (MSP.portail).
   Les listes importées (bouton « +/- Liste officiers-élèves », modale-listes.js) sont proposées comme les listes intégrées ; rafraichir() repeuple les menus.
   Dépend de : data-portail.js. Les appels vers MSP.app se font à l'action de l'utilisateur (app.js est chargé après).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var P = MSP.portail;
  var el = {};

  function option(valeur, texte, actif) {
    var o = document.createElement('option');
    o.value = valeur;
    o.textContent = texte;
    o.disabled = !actif;
    return o;
  }

  /* Réinitialise un menu : seule l'option d'invite, non sélectionnable, reste */
  function vider(sel, invite, desactiver) {
    var o = document.createElement('option');
    o.value = '';
    o.textContent = invite;
    o.disabled = true;
    o.selected = true;
    sel.replaceChildren(o);
    sel.disabled = !!desactiver;
  }

  function viderCode() { vider(el.code, 'Sélectionner un code', true); }
  function viderStagiaire() { vider(el.stagiaire, 'Sélectionner un officier-élève', true); }

  /* ----- Situation, liste des MSP et bouton VALIDER ----- */
  var TOUTES = 'all', AUCUNE = 'none';   // valeurs du menu : toutes les MSP, MSP non classées
  var courant = null;   // stagiaire choisi (résultat de P.resoudre), null tant qu'aucun officier-élève actif n'est choisi
  var pagesSel = [];    // MSP proposées pour sa formation (MSP.biblio.pagesEvaluation)

  function libelleCategorie(id) {
    var lib = 'Non classée';
    MSP.model.CATEGORIES.forEach(function (c) { if (c.id === id) lib = c.libelle; });
    return lib;
  }

  /* Remet à zéro le menu Situation, la liste des MSP et VALIDER (aucun stagiaire actif choisi) */
  function viderSituation() {
    courant = null;
    pagesSel = [];
    if (!el.situation) return;
    vider(el.situation, 'Sélectionner une situation', true);
    el.liste.replaceChildren();
    el.zoneMsp.hidden = true;
    el.valider.disabled = true;
  }

  /* Menu Situation d'un stagiaire : « Voir toutes les MSP » en tête, puis les catégories qui comptent au moins une MSP, « Non classée » si besoin */
  function peuplerSituations(sel) {
    viderSituation();
    courant = sel;
    pagesSel = MSP.biblio.pagesEvaluation(sel.formation);
    if (!pagesSel.length) { vider(el.situation, 'Aucune MSP disponible', true); return; }
    var nb = {}, sans = 0;
    pagesSel.forEach(function (p) { if (p.categorie) nb[p.categorie] = (nb[p.categorie] || 0) + 1; else sans++; });
    vider(el.situation, 'Sélectionner une situation', false);
    el.situation.appendChild(option(TOUTES, 'Voir toutes les MSP (' + pagesSel.length + ')', true));   // en tête de liste
    MSP.model.CATEGORIES.forEach(function (c) {
      if (nb[c.id]) el.situation.appendChild(option(c.id, c.libelle + ' (' + nb[c.id] + ')', true));
    });
    if (sans) el.situation.appendChild(option(AUCUNE, 'Non classée (' + sans + ')', true));
  }

  function carteMsp(p) {
    var li = document.createElement('li');
    var lab = document.createElement('label');
    lab.className = 'ac-msp-opt';
    var inp = document.createElement('input');
    inp.type = 'radio'; inp.name = 'acMspChoix'; inp.value = p.ref;
    var carte = document.createElement('span'); carte.className = 'ac-msp-carte';
    var num = document.createElement('span'); num.className = 'ac-msp-num'; num.textContent = 'MSP N° ' + MSP.texteBrut(p.numero);
    var txt = document.createElement('span'); txt.className = 'ac-msp-txt';
    var titre = document.createElement('span'); titre.className = 'ac-msp-titre'; titre.textContent = MSP.texteBrut(p.titre) || 'Sans titre';
    var cat = document.createElement('span'); cat.className = 'ac-msp-cat'; cat.textContent = libelleCategorie(p.categorie);
    txt.appendChild(titre); txt.appendChild(cat);
    carte.appendChild(num); carte.appendChild(txt);
    lab.appendChild(inp); lab.appendChild(carte);
    li.appendChild(lab);
    return li;
  }

  /* Fondu en bas de la liste des MSP, tant qu'il reste des MSP à faire défiler (la classe n'a d'effet qu'en version web : css/accueil.css) */
  function majFondu() {
    var l = el.liste;
    if (!l) return;
    l.classList.toggle('ac-fondu', l.scrollHeight - l.clientHeight > 1 && l.scrollTop + l.clientHeight < l.scrollHeight - 2);
  }

  /* Liste des MSP de la situation choisie (contenu écrit en textContent : aucun HTML injecté) ; VALIDER reste inactif tant qu'aucune MSP n'est cochée */
  function afficherMsp(valeur) {
    var l = pagesSel.filter(function (p) {
      return valeur === TOUTES || (valeur === AUCUNE ? !p.categorie : p.categorie === valeur);
    });
    el.liste.replaceChildren();
    l.forEach(function (p) { el.liste.appendChild(carteMsp(p)); });
    el.nbMsp.textContent = String(l.length);
    el.zoneMsp.hidden = false;
    el.valider.disabled = true;
    majFondu();
  }

  function surSituation() { if (el.situation.value) afficherMsp(el.situation.value); }
  function surChoixMsp() { el.valider.disabled = !el.liste.querySelector('input:checked'); }

  function valider() {
    var r = el.liste.querySelector('input:checked');
    if (!courant || !r) return;
    MSP.app.ouvrirEvaluation(courant, r.value);
  }

  function peuplerFormations() {
    vider(el.formation, 'Sélectionner une formation', false);
    P.formations().forEach(function (f) {
      el.formation.appendChild(option(f.sigle, f.libelle, P.formationActive(f.sigle)));
    });
  }

  /* Le choix du type de formation n'est plus affiché (programme ODG seul) : la formation active est présélectionnée et ses codes proposés.
     Les clés de sauvegarde (formation.code.officier) et le code de session ne changent pas. */
  function preselectionFormation() {
    var actives = P.formations().filter(function (f) { return P.formationActive(f.sigle); });
    if (actives.length !== 1) return;
    el.formation.value = actives[0].sigle;
    peuplerCodes(actives[0].sigle);
  }

  function peuplerCodes(sigle) {
    vider(el.code, 'Sélectionner un code', false);
    P.codes(sigle).forEach(function (c) {
      el.code.appendChild(option(c, c, P.codeActif(sigle, c)));
    });
  }

  function peuplerStagiaires(sigle, code) {
    vider(el.stagiaire, 'Sélectionner un officier-élève', false);
    P.stagiaires(sigle, code).forEach(function (nom, i) {
      el.stagiaire.appendChild(option(nom, nom, P.stagiaireActif(sigle, code, i)));
    });
  }

  function surFormation() {
    viderSituation();
    viderStagiaire();
    if (el.formation.value) peuplerCodes(el.formation.value); else viderCode();
  }

  function surCode() {
    viderSituation();
    if (el.code.value) peuplerStagiaires(el.formation.value, el.code.value); else viderStagiaire();
  }

  function surStagiaire() {
    var sel = P.resoudre(el.formation.value, el.code.value, el.stagiaire.value);
    if (!sel) { viderSituation(); return; }   // seule une sélection active permet de choisir une situation
    if (!el.situation) { MSP.app.ouvrirEvaluation(sel); return; }   // page sans menu Situation : ouverture directe
    peuplerSituations(sel);
  }

  /* Carte masquée (bouton Fermer) ou réaffichée : le bouton « Évaluer un officier-élève » du header est grisé tant que la carte est affichée
     (accueil uniquement ; hors accueil, majMode() de app.js le réactive) */
  function majBoutonEvaluer() {
    var b = document.getElementById('btnEvaluer');
    if (b && el.carte) b.disabled = !el.carte.hidden;
  }
  function afficher() {
    if (!el.carte) return;
    el.carte.hidden = false;
    majBoutonEvaluer();
  }
  function fermer() {
    if (!el.carte) return;
    el.carte.hidden = true;
    majBoutonEvaluer();   // réactivé avant de recevoir le focus
    var h = document.getElementById('btnEvaluer');   // le focus ne reste pas sur un élément masqué
    if (h) h.focus();
  }

  /* Menus remis à zéro : à chaque retour à l'accueil, aucun choix précédent n'est conservé */
  function reinitialiser() {
    if (!el.formation) return;
    afficher();
    peuplerFormations();
    viderCode();
    preselectionFormation();
    viderStagiaire();
    viderSituation();
    appliquerContexte();
  }

  /* Mode d'évaluation selon le contexte transmis par le livret (contexte.js) :
     - verrouillé : officier-élève imposé, aucun menu de choix de formation, de code ni d'officier-élève ; Situation et liste des MSP restent proposées ;
     - bloqué : msp ouvert directement, aucune évaluation possible (« Ouvre les MSP depuis le livret d'un officier-élève ») ; la conception reste disponible par le header. */
  function appliquerContexte() {
    if (!el.carte || !el.verrou) return;
    var ctx = MSP.contexte;
    var sel = ctx ? ctx.selection() : null;
    el.carte.classList.toggle('ac-verrouille', !!sel);
    el.carte.classList.toggle('ac-bloque', !sel);
    el.verrou.hidden = false;
    el.verrou.classList.toggle('ac-verrou-bloque', !sel);
    el.verrou.replaceChildren();
    function ligne(classe, texte, gras) {
      var p = document.createElement('p');
      p.className = classe;
      if (gras) { var b = document.createElement('b'); b.textContent = gras; p.appendChild(b); }
      p.appendChild(document.createTextNode(texte));
      el.verrou.appendChild(p);
    }
    if (!sel) {
      ligne('ac-verrou-t', 'Ouvre les MSP depuis le livret d\u2019un officier-\u00e9l\u00e8ve.');
      ligne('ac-verrou-s', 'La saisie est bloqu\u00e9e : aucun officier-\u00e9l\u00e8ve n\u2019est s\u00e9lectionn\u00e9. Dans le livret, page \u00ab Mise en situation professionnelle \u00bb, le bouton ouvre msp sur l\u2019officier-\u00e9l\u00e8ve choisi.');
      return;
    }
    var fo = ctx.formateur();
    ligne('ac-verrou-t', sel.identite, 'Officier-\u00e9l\u00e8ve : ');
    ligne('ac-verrou-s', fo.nom + ' (' + fo.libelle + ')', 'Formateur : ');
    ligne('ac-verrou-s', 'Officier-\u00e9l\u00e8ve verrouill\u00e9 : pour en \u00e9valuer un autre, retourner dans le livret.');
    try { peuplerSituations(sel); } catch (e) { /* bibliothèque pas encore chargée au premier appel : app.js rappelle reinitialiser() une fois prête */ }
  }

  /* Menus repeuplés après une modification des listes (fenêtre « +/- Liste stagiaires ») : sans réafficher la carte si elle a été fermée */
  function rafraichir() {
    if (!el.formation) return;
    peuplerFormations();
    viderCode();
    preselectionFormation();
    viderStagiaire();
    viderSituation();
    appliquerContexte();
  }

  function init() {
    if (!P) return;   // data-portail.js absent : cartes inertes
    el.formation = document.getElementById('acFormation');
    el.code = document.getElementById('acCode');
    el.stagiaire = document.getElementById('acStagiaire');
    el.carte = document.getElementById('acCarte');
    el.fermer = document.getElementById('acFermer');
    el.situation = document.getElementById('acSituation');
    el.zoneMsp = document.getElementById('acMsp');
    el.liste = document.getElementById('acMspListe');
    el.nbMsp = document.getElementById('acMspNb');
    el.valider = document.getElementById('acValider');
    el.verrou = document.getElementById('acVerrou');
    if (!el.zoneMsp || !el.liste || !el.nbMsp || !el.valider) el.situation = null;   // blocs absents : ouverture directe (surStagiaire)
    if (!el.formation || !el.code || !el.stagiaire) return;
    reinitialiser();
    el.formation.addEventListener('change', surFormation);
    el.code.addEventListener('change', surCode);
    el.stagiaire.addEventListener('change', surStagiaire);
    if (el.situation) {
      el.situation.addEventListener('change', surSituation);
      el.liste.addEventListener('change', surChoixMsp);
      el.valider.addEventListener('click', valider);
      el.liste.addEventListener('scroll', majFondu, { passive: true });
      window.addEventListener('resize', majFondu);
      if (window.ResizeObserver) new ResizeObserver(majFondu).observe(el.liste);   // hauteur de la liste liée à celle de la fenêtre
    }
    if (el.fermer) el.fermer.addEventListener('click', fermer);
  }

  /* Tiroir « Application mobile » (QR code) : livré fermé, ouvert avec rebond après le premier affichage ; la croix le ferme, la poignée le rouvre.
     Indépendant des menus (pas de dépendance à data-portail.js) ; l'état n'est pas conservé entre deux chargements. */
  function initTiroir() {
    var tiroir = document.getElementById('acTiroir');
    var fermer = document.getElementById('acTiroirFermer');
    var poignee = document.getElementById('acTiroirPoignee');
    if (!tiroir || !fermer || !poignee) return;
    function regler(ouvert, focus) {
      tiroir.setAttribute('data-ouvert', ouvert ? 'true' : 'false');
      poignee.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
      if (focus) (ouvert ? fermer : poignee).focus();   // le focus passe à la commande qui reste visible
    }
    fermer.addEventListener('click', function () { regler(false, true); });
    poignee.addEventListener('click', function () { regler(true, true); });
    window.setTimeout(function () { regler(true, false); }, 400);
  }

  /* Fenêtre « Installer la version mobile » (lien sous le QR code du tiroir) : deux onglets, Android et iPhone / iPad.
     Clavier : flèches gauche et droite, Début, Fin ; Échap, la croix et le clic sur le fond ferment la fenêtre (showModal natif).
     Indépendante des menus (pas de dépendance à data-portail.js). */
  function initInstall() {
    var dlg = document.getElementById('dlgInstall');
    var ouvrir = document.getElementById('acInstallBtn');
    var croix = document.getElementById('insFermer');
    if (!dlg || !ouvrir || !croix || typeof dlg.showModal !== 'function') return;
    var onglets = Array.prototype.slice.call(dlg.querySelectorAll('[role="tab"]'));

    function choisir(onglet, focus) {
      onglets.forEach(function (o) {
        var actif = (o === onglet);
        var pan = document.getElementById(o.getAttribute('aria-controls'));
        o.setAttribute('aria-selected', actif ? 'true' : 'false');
        o.tabIndex = actif ? 0 : -1;
        if (pan) pan.hidden = !actif;
      });
      if (focus) onglet.focus();
    }
    onglets.forEach(function (o, i) {
      o.addEventListener('click', function () { choisir(o, false); });
      o.addEventListener('keydown', function (e) {
        var n = onglets.length, j = null;
        if (e.key === 'ArrowRight') j = (i + 1) % n;
        else if (e.key === 'ArrowLeft') j = (i - 1 + n) % n;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = n - 1;
        if (j !== null) { e.preventDefault(); choisir(onglets[j], true); }
      });
    });

    ouvrir.addEventListener('click', function () { if (!dlg.open) dlg.showModal(); });
    croix.addEventListener('click', function () { dlg.close(); });
    /* Clic sur le fond : ferme (un clic dans le contenu a pour cible un descendant, pas le <dialog> lui-même) */
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }

  function demarrer() { init(); initTiroir(); initInstall(); }

  MSP.accueil = { reinitialiser: reinitialiser, afficher: afficher, rafraichir: rafraichir };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})(window.MSP = window.MSP || {});
