/* Persistance des saisies : un JSON par stagiaire (clé propre à chaque agent).
   Pilote par défaut : localStorage (repli mémoire si indisponible ou saturé).
   Branchement serveur ultérieur : remplacer le pilote via Store.use({ read, write, clear })
   (les méthodes peuvent renvoyer une Promise : app.js les attend avec await).
   Dépend de js/config.js (window.LF) pour l'identifiant du stagiaire. */
const Store = (function () {
  'use strict';

  const cle = () => 'livret.odg.v1.' + ((window.LF && LF.getAgentId()) || 'anonyme');
  let memoire = {};

  const local = {
    read() {
      try {
        const brut = localStorage.getItem(cle());
        return brut ? JSON.parse(brut) : {};
      } catch (e) {
        return memoire;
      }
    },
    write(data) {
      memoire = data;
      try {
        localStorage.setItem(cle(), JSON.stringify(data));
        return true;
      } catch (e) {
        return false; // quota dépassé ou stockage bloqué
      }
    },
    clear() {
      memoire = {};
      try { localStorage.removeItem(cle()); } catch (e) { /* sans effet */ }
    }
  };

  let pilote = local;

  return {
    cle,
    use(p) { pilote = p; },
    load() { return pilote.read(); },
    save(data) { return pilote.write(data); },
    clear() { return pilote.clear(); }
  };
})();
