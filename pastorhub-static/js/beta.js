/* ============================================================
   Beta fechado (F6.1) — lista de espera do site.
   Envia para a Edge pública `beta` (sem segredos no cliente).
   Sem Supabase configurado, orienta contato direto.
   ============================================================ */
(function () {
  'use strict';

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function urlDaEdge() {
    var cfg = window.SUPABASE_CONFIG || {};
    if (!cfg.url) return '';
    return String(cfg.url).replace(/\/+$/, '') + '/functions/v1/beta';
  }

  function mensagem(el, texto, ok) {
    el.textContent = texto;
    el.className = 'beta-status ' + (ok ? 'ok' : 'erro');
  }

  function ligar() {
    var form = document.getElementById('beta-form');
    if (!form) return;
    var status = document.getElementById('beta-status');
    var botao = document.getElementById('beta-enviar');

    form.addEventListener('submit', function (evento) {
      evento.preventDefault();
      var nome = form.nome.value.trim();
      var email = form.email.value.trim().toLowerCase();
      var igreja = form.igreja.value.trim();
      var cidade = form.cidade.value.trim();

      if (nome.length < 2) { mensagem(status, 'Informe seu nome.', false); return; }
      if (!EMAIL_RE.test(email)) { mensagem(status, 'Informe um e-mail válido.', false); return; }

      var url = urlDaEdge();
      if (!url) {
        mensagem(status, 'Backend não configurado neste ambiente. Fale com a equipe pelo WhatsApp.', false);
        return;
      }

      botao.disabled = true;
      mensagem(status, 'Enviando…', true);
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nome,
          email: email,
          igreja: igreja || undefined,
          cidade: cidade || undefined,
          site: form.site ? form.site.value : '',
          origem: 'site',
        }),
      })
        .then(function (resposta) { return resposta.json(); })
        .then(function (dados) {
          if (!dados || dados.ok !== true) {
            mensagem(status, (dados && dados.erro) || 'Não foi possível agora. Tente novamente.', false);
            return;
          }
          mensagem(
            dados.duplicado
              ? 'Este e-mail já está na lista. Em breve entraremos em contato.'
              : 'Inscrição recebida! Entraremos em contato por e-mail.',
            true,
          );
          form.reset();
        })
        .catch(function () {
          mensagem(status, 'Falha de conexão. Tente novamente ou fale com a equipe.', false);
        })
        .then(function () { botao.disabled = false; });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ligar);
  } else {
    ligar();
  }
})();
