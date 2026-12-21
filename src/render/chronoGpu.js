// Durée du travail de la carte graphique (EXT_disjoint_timer_query_webgl2). Les résultats arrivent quelques images plus tard.
//   createChronoGpu(gl) → { disponible, debut(), fin(garder), relever(liste), attente() }
//   debut / fin entourent les dessins d'une image ; garder faux : image de mise en route, résultat jeté ;
//   relever : ajoute à la liste les durées (ms) arrivées ; attente : nombre de résultats encore attendus.
// Extension absente (selon le navigateur ou la carte) : disponible est faux et rien d'autre ne se passe.
export function createChronoGpu(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), file = [];
  let q = null;
  return {
    disponible: !!ext,
    debut() { if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } },
    fin(garder) { if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); file.push({ q, garder }); q = null; } },
    relever(liste) {
      if (!ext) return;
      const fausse = gl.getParameter(ext.GPU_DISJOINT_EXT);   // changement de fréquence ou mise en veille : tout ce qui attend est faux
      while (file.length && (fausse || gl.getQueryParameter(file[0].q, gl.QUERY_RESULT_AVAILABLE))) {
        const f = file.shift();
        if (f.garder && !fausse) liste.push(gl.getQueryParameter(f.q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(f.q);
      }
    },
    attente: () => file.length,
  };
}
