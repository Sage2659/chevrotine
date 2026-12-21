// Isole les sources d'affichage et de son : garde(nom, fn) exécute fn ; une erreur est écrite dans la
// console la première fois seulement pour ce nom, et n'arrête ni la boucle ni les autres sources.
export function createGarde(journal = console.error) {
  const vues = new Set();
  return (nom, fn) => {
    try { fn(); }
    catch (e) { if (!vues.has(nom)) { vues.add(nom); journal(`${nom} : erreur (signalée une seule fois)`, e); } }
  };
}

// Boucle d'images : createBoucle(image, surPanne) → tour, à passer à requestAnimationFrame. Une erreur dans image(maintenant)
// arrête la boucle pour de bon et appelle surPanne(erreur) une fois : l'état du jeu n'est plus sûr, et la même erreur reviendrait
// à chaque image.
export function createBoucle(image, surPanne, demander = f => requestAnimationFrame(f)) {
  let arretee = false;
  return function tour(maintenant) {
    if (arretee) return;
    try { image(maintenant); } catch (e) { arretee = true; surPanne(e); return; }
    demander(tour);
  };
}

// Panneau d'erreur d'un jeu arrêté, avec un bouton pour recharger la page. Le clavier n'agit plus que sur lui.
// Renvoie la fonction qui rend le clavier (tests).
export function afficherPanne(el, e, recharger = () => location.reload(), journal = console.error) {
  journal('Le jeu s\'est arrêté :', e);
  const texte = document.createElement('div'), b = document.createElement('button');
  texte.textContent = `Le jeu s'est arrêté à cause d'une erreur : ${e && e.message || e}`;
  b.textContent = 'Recharger la page'; b.style.cssText = 'font: inherit; padding: 10px 22px; cursor: pointer';
  b.addEventListener('click', () => recharger());
  el.replaceChildren(texte, b);
  Object.assign(el.style, { display: 'flex', flexDirection: 'column', gap: '24px', zIndex: 20 });
  const isoler = ev => ev.stopImmediatePropagation();
  addEventListener('keydown', isoler, true); b.focus();
  return () => removeEventListener('keydown', isoler, true);
}
