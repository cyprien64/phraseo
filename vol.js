(function (root) {
  const MAX_LINK_LENGTH = 131072, MAX_MESSAGES = 60, MAX_TEXT_LENGTH = 400;
  const length = s => [...s].length;

  function read(hash) {
    if (!hash.startsWith('#vol=')) return { present: false };
    const encoded = hash.slice(5);
    if (!encoded || encoded.length > MAX_LINK_LENGTH || !/^[A-Za-z0-9_-]+$/.test(encoded) || encoded.length % 4 === 1)
      return { present: true, data: null };
    try {
      const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encoded.length % 4) % 4);
      const binary = atob(base64), bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
      const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      if (!value || value.v !== 1 || typeof value.titre !== 'string' || !length(value.titre) || length(value.titre) > 120
        || !Array.isArray(value.messages) || !value.messages.length || value.messages.length > MAX_MESSAGES
        || value.messages.some(m => !m || typeof m.phase !== 'string' || !length(m.phase) || length(m.phase) > 120
          || typeof m.freq !== 'string' || !length(m.freq) || length(m.freq) > 30
          || typeof m.texte !== 'string' || !m.texte.trim() || length(m.texte) > MAX_TEXT_LENGTH))
        return { present: true, data: null };
      return { present: true, data: { v: 1, titre: value.titre, messages: value.messages.map(({ phase, freq, texte }) => ({ phase, freq, texte })) } };
    } catch {
      return { present: true, data: null };
    }
  }

  const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function showError(card) {
    if (!card || card.parentElement.querySelector('.vol-error')) return;
    const note = document.createElement('p');
    note.className = 'vol-error';
    note.setAttribute('role', 'alert');
    note.textContent = 'Le lien d’entraînement au vol est incomplet ou invalide. Vous pouvez choisir un exercice depuis l’accueil.';
    card.before(note);
  }

  function start(card, data, tools = {}) {
    document.body.classList.add('vol-mode');
    let index = 0, stopListening = null;
    const revoir = [];
    const stopMic = () => { stopListening?.(); stopListening = null; };
    const finish = () => {
      stopMic();
      card.innerHTML = `<div class="radio"><span class="led"></span><span>Phraséo</span><strong>${escapeHTML(data.titre)}</strong></div>
        <h2 class="vol-title">Vol terminé</h2>
        ${revoir.length ? `<p>Messages à revoir :</p><ol class="vol-review">${revoir.map(i => `<li><strong>${escapeHTML(data.messages[i].phase)}</strong> · ${escapeHTML(data.messages[i].freq)}
          <br>${escapeHTML(data.messages[i].texte)}</li>`).join('')}</ol>` : '<p>Tous les messages ont été réussis.</p>'}
        <p class="vol-reminder">Messages types à adapter : les consignes de la VAC et du contrôleur font foi.</p>
        <div class="row"><button class="primary" id="volRestart">Recommencer</button></div>`;
      card.querySelector('#volRestart').addEventListener('click', () => { index = 0; revoir.length = 0; render(); });
    };
    const render = () => {
      stopMic();
      if (index >= data.messages.length) return finish();
      const message = data.messages[index];
      card.innerHTML = `<div class="radio"><span class="led"></span><span>VOL</span><strong>${escapeHTML(data.titre)}</strong>
        <span class="prog">${index + 1} / ${data.messages.length}</span></div>
        <div class="tags"><span class="tag">${escapeHTML(message.phase)}</span><span class="tag">${escapeHTML(message.freq)}</span></div>
        <p class="vol-reminder">Messages types à adapter : les consignes de la VAC et du contrôleur font foi.</p>
        <label class="vol-label" for="volAnswer">Votre message</label>
        <textarea id="volAnswer" aria-label="Votre message" placeholder="Dites ou écrivez votre message…"></textarea>
        <div class="row"><button class="primary" id="volCheck">Voir le modèle</button>
          <button id="volMic"${tools.listen ? '' : ' disabled'}>🎤 Parler</button>
          <button id="volHear">🔊 Écouter le modèle</button><span id="volStatus" class="muted" role="status"></span></div>
        <div id="volFeedback" role="status" aria-live="polite"></div>`;
      const answer = card.querySelector('#volAnswer'), check = card.querySelector('#volCheck');
      card.querySelector('#volMic').addEventListener('click', () => {
        if (!tools.listen) return;
        stopMic();
        card.querySelector('#volStatus').textContent = 'À vous…';
        stopListening = tools.listen(text => { answer.value = text; card.querySelector('#volStatus').textContent = ''; },
          error => { card.querySelector('#volStatus').textContent = error; });
      });
      card.querySelector('#volHear').addEventListener('click', () => tools.speak?.(message.texte));
      check.addEventListener('click', () => {
        const said = answer.value;
        if (!said.trim()) { card.querySelector('#volStatus').textContent = 'Dites ou écrivez votre message avant de voir le modèle.'; return; }
        stopMic();
        const callsign = message.texte.match(/\b[A-Z]-[A-Z]{2,4}\b/)?.[0].toLowerCase().replace('-', '');
        const accepted = tools.check ? tools.check(said, [message.texte], callsign ? [callsign] : []).pass : false;
        const notes = tools.diffWords ? tools.diffWords(said, message.texte, callsign ? [callsign] : []).notes : [];
        if (!accepted) revoir.push(index);
        const feedback = card.querySelector('#volFeedback');
        feedback.innerHTML = `<div class="fb ${accepted ? 'ok' : 'ko'}"><p><strong>${accepted ? '✅ Bien joué' : 'À revoir'}</strong></p>
          ${notes.length ? '<ul class="notes"></ul>' : ''}<p><strong>Modèle</strong> : <span class="vol-model"></span></p>
          <div class="row"><button class="primary" id="volNext">${index + 1 === data.messages.length ? 'Terminer' : 'Message suivant →'}</button></div></div>`;
        feedback.querySelector('.vol-model').textContent = message.texte;
        notes.forEach(note => { const li = document.createElement('li'); li.textContent = note; feedback.querySelector('.notes').append(li); });
        check.disabled = true;
        answer.disabled = true;
        card.querySelector('#volMic').disabled = true;
        card.querySelector('#volNext').addEventListener('click', () => { index++; render(); });
      });
      answer.focus();
    };
    render();
  }

  root.PhraseoVol = { read, escapeHTML, showError, start };
  if (typeof module !== 'undefined') module.exports = root.PhraseoVol;
})(typeof window !== 'undefined' ? window : globalThis);
