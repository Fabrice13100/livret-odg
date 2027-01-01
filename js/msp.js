/* ==========================================================================
   Page « Mise en situation professionnelle » (MSP) : dépôt de la pièce jointe (compte rendu) du stagiaire.
   Reprise de js/pages.js du livret ODG actuel (initMsp), adaptée au livret v2 à pages A4.
   Dépend de js/config.js (window.LF). Exposé : window.Msp { init, refresh, supprimer }.
   Stockage : le fichier dans IndexedDB (base lfodg_fichiers), ses métadonnées (nom, taille, date) dans
   localStorage (clés LF.key("msp_pj_*")). Le fichier n'est pas dans l'export JSON ni dans le PDF :
   la page imprimée n'indique que son nom, sa taille et la date de dépôt.
   Le RP voit et télécharge la pièce seulement dans le navigateur où le stagiaire l'a déposée (même poste, même profil du navigateur).
   ========================================================================== */
(function () {
  "use strict";
  if (!window.LF) return;

  const DB_NAME = "lfodg_fichiers", STORE = "fichiers";
  const MAX_MO = 5; // limite annoncée dans la zone de dépôt, l'aide et l'assistant
  const FORMATS = /\.(docx?|pdf|jpe?g)$/i; // Word, PDF, Jpeg (contrôle sur l'extension : le glisser-déposer ignore « accept »)
  const el = (id) => document.getElementById(id);

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("IndexedDB indisponible")); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function dbTx(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = function () { db.close(); resolve(req && req.result); };
        tx.onerror = tx.onabort = function () { db.close(); reject(tx.error); };
      });
    });
  }
  const Files = {
    put: function (k, file) { return dbTx("readwrite", function (s) { return s.put(file, k); }); },
    get: function (k) { return dbTx("readonly", function (s) { return s.get(k); }); },
    del: function (k) { return dbTx("readwrite", function (s) { return s.delete(k); }); }
  };

  const fileKey = () => LF.key("msp_pj");
  const canEdit = () => LF.getRoleId() === "stagiaire";

  function say(text, isError) {
    const msg = el("mspMsg");
    if (!msg) return;
    msg.textContent = text || "";
    msg.classList.toggle("is-error", !!isError);
  }

  /* Affiche les métadonnées de la pièce jointe (écran et PDF) */
  function refresh() {
    const box = el("mspFile");
    if (!box) return;
    const nom = LF.read(LF.key("msp_pj_nom"));
    box.hidden = !nom;
    const none = el("mspNone");
    if (none) none.hidden = !!nom;
    if (!nom) return;
    el("mspNom").textContent = nom;
    const taille = Number(LF.read(LF.key("msp_pj_taille")) || 0);
    const date = LF.read(LF.key("msp_pj_date")) || "";
    el("mspInfo").textContent = (taille ? (taille >= 1048576 ? (taille / 1048576).toFixed(2).replace(".", ",") + " Mo" : Math.max(1, Math.round(taille / 1024)) + " Ko") : "") +
      (date ? " · déposé le " + new Date(date).toLocaleString("fr-FR") : "");
  }

  function store(file) {
    if (!file) return;
    if (!FORMATS.test(file.name)) { say("Format non accepté : déposez un fichier Word, PDF ou Jpeg.", true); return; }
    if (file.size > MAX_MO * 1048576) { say("Fichier trop volumineux (maximum " + MAX_MO + " Mo).", true); return; }
    const zone = el("mspDrop");
    if (zone && zone.classList.contains("is-loading")) return; // un dépôt est déjà en cours
    say("Enregistrement en cours…");
    // cercle de progression (js/depot.js) : lecture du fichier, puis enregistrement dans IndexedDB
    (window.Depot && zone ? window.Depot.lire(zone, file) : Promise.resolve()).then(function () {
      return Files.put(fileKey(), file);
    }).then(function () {
      if (window.Depot) window.Depot.fin(zone);
      LF.write(LF.key("msp_pj_nom"), file.name);
      LF.write(LF.key("msp_pj_taille"), String(file.size));
      LF.write(LF.key("msp_pj_date"), new Date().toISOString());
      say("Pièce jointe enregistrée dans ce navigateur.");
      refresh();
      document.dispatchEvent(new CustomEvent("msp-change"));
    }).catch(function () {
      if (window.Depot) window.Depot.fin(zone);
      say("Enregistrement impossible : stockage du navigateur indisponible ou plein.", true);
    });
  }

  /* silencieux = true : sans confirmation ni message (utilisé par « Tout effacer », déjà confirmé) */
  function supprimer(silencieux) {
    if (!silencieux && !window.confirm("Supprimer la pièce jointe déposée ?")) return Promise.resolve();
    return Files.del(fileKey()).catch(function () { /* fichier déjà absent */ }).then(function () {
      ["msp_pj_nom", "msp_pj_taille", "msp_pj_date"].forEach(function (s) { LF.remove(LF.key(s)); });
      if (!silencieux) say("Pièce jointe supprimée.");
      refresh();
      document.dispatchEvent(new CustomEvent("msp-change"));
    });
  }

  function init() {
    const box = el("mspFile");
    if (!box) return; // page absente de ce livret (rôle sans dépôt)
    const input = el("mspInput");
    const drop = el("mspDrop");
    const edit = canEdit();
    const role = LF.getRoleId();
    if (!edit) {
      if (drop) drop.hidden = true;
      if (el("mspSuppr")) el("mspSuppr").hidden = true; // RP et FORACC : Télécharger seulement (Supprimer reste réservé au stagiaire)
    }
    // Rôle RP : le texte de dépôt (adressé au stagiaire) devient une simple mention
    const texte = el("mspTexte");
    if (role === "rp" && texte && texte.dataset.texteRp) texte.textContent = texte.dataset.texteRp;
    if (edit && input && drop) {
      input.addEventListener("change", function () { store(input.files && input.files[0]); input.value = ""; });
      drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("is-over"); });
      drop.addEventListener("dragleave", function () { drop.classList.remove("is-over"); });
      drop.addEventListener("drop", function (e) {
        e.preventDefault();
        drop.classList.remove("is-over");
        store(e.dataTransfer.files && e.dataTransfer.files[0]);
      });
    }
    el("mspOuvrir").addEventListener("click", function () {
      Files.get(fileKey()).then(function (file) {
        if (!file) { say("Fichier introuvable dans ce navigateur.", true); return; }
        const url = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = url;
        a.download = LF.read(LF.key("msp_pj_nom")) || "compte_rendu";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      }).catch(function () { say("Lecture impossible.", true); });
    });
    el("mspSuppr").addEventListener("click", function () { supprimer(false); });
    document.addEventListener("msp-change", function () { if (window.majProgression) window.majProgression(); });
    refresh();
  }

  window.Msp = { init: init, refresh: refresh, supprimer: supprimer };
})();
