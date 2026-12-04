/* ============================================================
   Planos demo (F4) — vitrine de preços + Pix local (EMV).
   Usa window.PastorPag (js/pagamentos.js) para gerar o BR Code.
   Checkout real (Asaas/Mercado Pago) fica no app via Edge
   `pagamentos` quando o servidor é configurado.
   ============================================================ */
(function () {
  'use strict';

  var TABELA = [
    {
      id: 'offline', nome: 'Offline', preco: 0, cor: '#64748b', destaque: false,
      desc: 'Uso local e gratuito — porta de entrada',
      recursos: ['Dados salvos no dispositivo', 'Caderno do Pastor completo', 'Exportação TXT e PDF', 'Agenda e atendimentos locais']
    },
    {
      id: 'premium', nome: 'Premium', mensal: 49.9, anual: 598.8, cor: '#95C121', destaque: true,
      desc: 'Pro — para o pastor individual',
      recursos: ['Tudo do Offline', 'Sermões com IA (fair-use)', 'Biblioteca + versículos', 'Meet AI com relatórios (2/dia)', 'Lembretes via WhatsApp', 'Backup na nuvem']
    },
    {
      id: 'igreja', nome: 'Igreja', mensal: 149.9, anual: 1499, cor: '#3261AB', destaque: false,
      desc: 'Multi-usuário para toda a igreja',
      recursos: ['Tudo do Premium para cada pastor', 'Até 10 assentos de pastor', 'Painel administrativo da igreja', 'Meet AI com relatórios (5/dia)', 'Suporte prioritário', 'Onboarding assistido']
    }
  ];

  var ciclo = 'mensal';
  var esc = function (v) { return window.escapeHtml ? window.escapeHtml(v) : String(v || ''); };
  var fmt = function (v) {
    if (!v) return 'Grátis';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
  };

  function precoDo(plano) {
    if (plano.id === 'offline') return 0;
    return ciclo === 'anual' ? plano.anual : plano.mensal;
  }

  function renderPlanos() {
    var alvo = document.getElementById('planos');
    alvo.innerHTML = TABELA.map(function (plano) {
      var preco = precoDo(plano);
      var suffixo = preco > 0 ? (ciclo === 'anual' ? ' /ano' : ' /mês') : '';
      var botao = plano.id === 'offline'
        ? '<button type="button" class="btn outline" disabled>Continuar grátis</button>'
        : '<button type="button" class="btn ' + (plano.destaque ? 'lime' : 'navy') + '" data-plano="' + esc(plano.id) + '" data-nome="' + esc(plano.nome) + '" data-valor="' + preco + '">Assinar ' + esc(plano.nome) + '</button>';
      return '<article class="plano' + (plano.destaque ? ' destaque' : '') + '">' +
        (plano.destaque ? '<span class="lab-badge lime">Recomendado</span>' : '') +
        '<h3 style="color:' + esc(plano.cor) + '">' + esc(plano.nome) + '</h3>' +
        '<p class="lab-sub">' + esc(plano.desc) + '</p>' +
        '<p class="preco">' + fmt(preco) + '<small>' + suffixo + '</small></p>' +
        (ciclo === 'anual' && plano.mensal ? '<span class="lab-badge ok">economize ' + fmt(plano.mensal * 12 - plano.anual) + '</span>' : '') +
        '<ul>' + plano.recursos.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' +
        botao + '</article>';
    }).join('');
    document.getElementById('resumo-ciclo').textContent =
      ciclo === 'anual' ? 'Preços por ano' : 'Preços por mês';
  }

  function abrirPix(botao) {
    var idPlano = botao.getAttribute('data-plano');
    var nome = botao.getAttribute('data-nome');
    var valor = Number(botao.getAttribute('data-valor') || 0);
    var Pag = window.PastorPag || {};
    var pix = Pag.pixPayload || PastorPixFallback;
    var codigo = pix({ chave: 'pastorhub@demo.app', nome: 'PASTORHUB', cidade: 'SAO PAULO', valor: valor });

    document.getElementById('pix-plano').textContent = nome;
    document.getElementById('pix-detalhe').textContent =
      'Ciclo ' + ciclo + ' · ' + fmt(valor) + ' · código gerado localmente (EMV/CRC16 válido)';
    document.getElementById('pix-codigo').value = codigo;
    document.getElementById('pix-status').textContent = '';
    document.getElementById('dialog-pix').showModal();
  }

  /* Fallback idêntico a pagamentos.js caso o módulo não carregue. */
  function PastorPixFallback(p) {
    function emv(id, v) { return id + String(v.length).padStart(2, '0') + v; }
    function crc16(str) {
      var crc = 0xFFFF;
      for (var i = 0; i < str.length; i++) {
        crc ^= str.charCodeAt(i) << 8;
        for (var j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xFFFF;
      }
      return crc.toString(16).toUpperCase().padStart(4, '0');
    }
    var s = emv('00', '01') + emv('26', emv('00', 'BR.GOV.BCB.PIX') + emv('01', p.chave));
    if (p.valor > 0) s += emv('52', '0000') + emv('53', '986') + emv('54', Number(p.valor).toFixed(2));
    s += emv('58', 'BR') + emv('59', String(p.nome || 'PASTORHUB').toUpperCase().slice(0, 25)) +
      emv('60', String(p.cidade || 'SAO PAULO').toUpperCase().slice(0, 15)) + emv('62', emv('05', '***'));
    s += '6304';
    return s + crc16(s);
  }

  function ligar() {
    renderPlanos();

    document.querySelectorAll('.toggle-ciclo button').forEach(function (botao) {
      botao.addEventListener('click', function () {
        ciclo = botao.getAttribute('data-ciclo');
        document.querySelectorAll('.toggle-ciclo button').forEach(function (b) { b.classList.remove('ativo'); });
        botao.classList.add('ativo');
        renderPlanos();
      });
    });

    document.getElementById('planos').addEventListener('click', function (ev) {
      var botao = ev.target.closest && ev.target.closest('[data-plano]');
      if (botao) abrirPix(botao);
    });

    document.getElementById('copiar-pix').addEventListener('click', function () {
      var codigo = document.getElementById('pix-codigo').value;
      var status = document.getElementById('pix-status');
      function ok() { status.textContent = 'Código Pix copiado.'; status.className = 'lab-status ok'; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(codigo).then(ok, function () { fallback(); });
      } else fallback();
      function fallback() {
        var campo = document.getElementById('pix-codigo');
        campo.select();
        try { document.execCommand('copy'); ok(); }
        catch (e) { status.textContent = 'Não foi possível copiar — selecione o texto manualmente.'; status.className = 'lab-status erro'; }
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar);
  else ligar();
})();
