/* ==========================================================================
   Concepteur MSP : enregistrement JSON et export PDF
   - Fenêtre native "Enregistrer sous" via showSaveFilePicker (Chrome, Edge).
   - Repli : téléchargement classique (Firefox, Safari).
   - PDF : chaque page est rendue à l'identique (html2canvas) puis assemblée en A4 paysage (jsPDF).
     Bibliothèques locales : js/lib/ (aucun accès réseau requis).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var ECHELLE_PDF = 2.5;     // 2,5 x la résolution écran, soit environ 240 dpi en A4
  var QUALITE_JPEG = 0.95;

  function nomFichier(base, ext) {
    var b = String(base || 'MSP').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'MSP';
    return b + '.' + ext;
  }

  function attendreAffichage() {
    return new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(ok); }); });
  }

  /* Le PDF est une image par page : chaque lien https de la page est repris par une zone cliquable jsPDF posée au même endroit (en mm).
     Un lien sur plusieurs lignes donne une zone par ligne ; la partie masquée par le cadre de la zone de texte (débordement) est exclue. */
  function poserLiens(sortie, page) {
    var cadre = page.getBoundingClientRect();
    if (!cadre.width || !cadre.height) return;
    var k = 297 / cadre.width;
    page.querySelectorAll('a[href]').forEach(function (a) {
      if (!/^https:\/\//i.test(a.href)) return;
      var zone = a.closest('.z-body');
      var lim = zone ? zone.getBoundingClientRect() : cadre;
      Array.prototype.forEach.call(a.getClientRects(), function (r) {
        var x0 = Math.max(r.left, lim.left), y0 = Math.max(r.top, lim.top);
        var x1 = Math.min(r.right, lim.right), y1 = Math.min(r.bottom, lim.bottom);
        if (x1 - x0 < 1 || y1 - y0 < 1) return;
        sortie.link((x0 - cadre.left) * k, (y0 - cadre.top) * k, (x1 - x0) * k, (y1 - y0) * k, { url: a.href });
      });
    });
  }

  /**
   * Ouvre la fenêtre "Enregistrer sous" AVANT de fabriquer le fichier : le sélecteur natif exige un geste
   * utilisateur récent, or la génération du PDF peut durer plusieurs secondes.
   * @returns {Promise<'ok'|'telecharge'|'annule'>}
   */
  function enregistrer(fabrique, nom, ext, description, mime) {
    var handle = null;
    var pret = Promise.resolve();
    if (typeof window.showSaveFilePicker === 'function') {
      var types = [{ description: description, accept: {} }];
      types[0].accept[mime] = ['.' + ext];
      pret = window.showSaveFilePicker({ suggestedName: nom, types: types }).then(function (h) { handle = h; }, function (e) {
        if (e && e.name === 'AbortError') throw e;
        handle = null;   // sélecteur indisponible (iframe, contexte non sécurisé) : repli téléchargement
      });
    }
    return pret.then(function () {
      return Promise.resolve(fabrique());
    }).then(function (blob) {
      if (handle) {
        return handle.createWritable().then(function (w) {
          /* échec d'écriture : le flux est abandonné (sinon le fichier reste verrouillé par un fichier temporaire) */
          return w.write(blob).then(function () { return w.close(); }, function (e) {
            return w.abort().then(function () { throw e; }, function () { throw e; });
          });
        }).then(function () { return 'ok'; });
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = nom;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      return 'telecharge';
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return 'annule';
      throw e;
    });
  }

  function json(doc) {
    var contenu = JSON.stringify(MSP.model.serialiser(doc), null, 2);
    return enregistrer(function () {
      return new Blob([contenu], { type: 'application/json' });
    }, nomFichier(doc.nom, 'json'), 'json', 'Fichier MSP (JSON)', 'application/json');
  }

  /* Conception : fichier des fiches créées (MSP.biblio.exporter), à importer sur un autre poste ou à conserver en sauvegarde */
  function jsonBiblio(obj) {
    var contenu = JSON.stringify(obj, null, 2);
    return enregistrer(function () {
      return new Blob([contenu], { type: 'application/json' });
    }, nomFichier('Fiches MSP', 'json'), 'json', 'Fiches MSP (JSON)', 'application/json');
  }

  /**
   * @param {object} doc
   * @param {function} [progression]  appelée avec (rang, nombre de pages exportées)
   * @param {number[]} [indices]      index (base 0) des pages à exporter ; absent : toutes les pages, en un seul fichier
   * @param {boolean}  [avecBilan]    true : la fiche Bilan (synthèse) est ajoutée en dernière page du même fichier
   */
  function pdf(doc, progression, indices, avecBilan) {
    if (typeof window.html2canvas !== 'function' || !window.jspdf || !window.jspdf.jsPDF) {
      return Promise.reject(new Error('bibliothèques PDF introuvables (dossier js/lib)'));
    }
    var racine = document.getElementById('export-root');
    var total = doc.pages.length;
    var liste = [];
    if (Array.isArray(indices)) {
      indices.forEach(function (k) { if (k >= 0 && k < total && liste.indexOf(k) < 0) liste.push(k); });
      if (!liste.length) return Promise.reject(new Error('page à exporter introuvable'));
    } else {
      for (var k = 0; k < total; k++) liste.push(k);
    }
    var bilan = !!avecBilan;
    var nMsp = liste.length;
    var n = nMsp + (bilan ? 1 : 0);   // pages du fichier : MSP puis, le cas échéant, le bilan
    var base = doc.nom || 'MSP';
    /* une seule page : son numéro de MSP (le rang peut différer : fiches archivées ou en brouillon) */
    var num = n === 1 ? MSP.texteBrut(doc.pages[liste[0]].numero || '') : '';
    var nom = bilan ? base + ' MSP évaluées et Bilan'
      : (n === 1 && total > 1) ? base + ' MSP ' + (num || (liste[0] + 1)) : base;

    function fabriquer() {
      var JsPDF = window.jspdf.jsPDF;
      var sortie = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
      sortie.setProperties({ title: doc.nom, creator: 'Concepteur MSP, ENSOSP' });
      var chaine = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      return chaine.then(function () {
        var i = 0;
        function suivante() {
          if (i >= n) return Promise.resolve();
          if (progression) progression(i + 1, n);
          var el = i < nMsp
            ? MSP.construirePage(doc.pages[liste[i]], { pageNo: liste[i] + 1, total: total, code: doc.stagiaire ? doc.stagiaire.code : '' })
            : MSP.synthese.construire(doc, {});   // dernière page : fiche Bilan, rendue comme pour pdfSynthese
          racine.replaceChildren(el);
          return attendreAffichage().then(function () {
            return window.html2canvas(el, {
              scale: ECHELLE_PDF, backgroundColor: '#ffffff', logging: false, useCORS: false, scrollX: 0, scrollY: 0
            });
          }).then(function (canvas) {
            if (i > 0) sortie.addPage('a4', 'landscape');
            sortie.addImage(canvas.toDataURL('image/jpeg', QUALITE_JPEG), 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
            poserLiens(sortie, el);
            i++;
            return suivante();
          });
        }
        return suivante();
      }).then(function () {
        racine.replaceChildren();
        return sortie.output('blob');
      }, function (e) {
        racine.replaceChildren();
        throw e;
      });
    }

    return enregistrer(fabriquer, nomFichier(nom, 'pdf'), 'pdf', 'Document PDF', 'application/pdf');
  }

  /* Synthèse (fiche « Bilan ») : JSON = dossier complet (stagiaire, MSP) + chiffres de la synthèse.
     Le bloc « synthese » est informatif : MSP.model.valider l'ignore à l'ouverture, les chiffres sont recalculés. */
  function jsonSynthese(doc) {
    var o = MSP.model.serialiser(doc);
    o.synthese = MSP.synthese.donnees(doc);
    var contenu = JSON.stringify(o, null, 2);
    return enregistrer(function () {
      return new Blob([contenu], { type: 'application/json' });
    }, nomFichier((doc.nom || 'MSP') + ' Synthèse', 'json'), 'json', 'Dossier MSP et synthèse (JSON)', 'application/json');
  }

  /* Synthèse : une page A4 paysage rendue comme les MSP (html2canvas puis jsPDF) */
  function pdfSynthese(doc) {
    if (typeof window.html2canvas !== 'function' || !window.jspdf || !window.jspdf.jsPDF) {
      return Promise.reject(new Error('bibliothèques PDF introuvables (dossier js/lib)'));
    }
    var racine = document.getElementById('export-root');
    var nom = (doc.nom || 'MSP') + ' Synthèse';

    function fabriquer() {
      var sortie = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
      sortie.setProperties({ title: nom, creator: 'Concepteur MSP, ENSOSP' });
      var chaine = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      return chaine.then(function () {
        var el = MSP.synthese.construire(doc, {});
        racine.replaceChildren(el);
        return attendreAffichage().then(function () {
          return window.html2canvas(el, {
            scale: ECHELLE_PDF, backgroundColor: '#ffffff', logging: false, useCORS: false, scrollX: 0, scrollY: 0
          });
        });
      }).then(function (canvas) {
        sortie.addImage(canvas.toDataURL('image/jpeg', QUALITE_JPEG), 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
        racine.replaceChildren();
        return sortie.output('blob');
      }, function (e) {
        racine.replaceChildren();
        throw e;
      });
    }

    return enregistrer(fabriquer, nomFichier(nom, 'pdf'), 'pdf', 'Document PDF', 'application/pdf');
  }

  MSP.export = { json: json, jsonBiblio: jsonBiblio, pdf: pdf, jsonSynthese: jsonSynthese, pdfSynthese: pdfSynthese, nomFichier: nomFichier };
})(window.MSP = window.MSP || {});
