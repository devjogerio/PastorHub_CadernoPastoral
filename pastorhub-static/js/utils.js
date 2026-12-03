/* ============================================================
   Utilitários compartilhados (fonte única)
   · escapeHtml: única implementação de escape no projeto.
     Carregue este arquivo ANTES de qualquer módulo que use esc/escapeHtml.
   ============================================================ */
(function () {
  'use strict';

  window.escapeHtml = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  // Alias para os módulos que usam `esc` localmente.
  window.esc = window.escapeHtml;
})();
