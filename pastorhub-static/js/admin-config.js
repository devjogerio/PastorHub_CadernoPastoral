/* Painel admin · Notificações e Configurações do painel */
(function () {
  'use strict';
  const { VIEWS, state, render, modal, toast, kpi, panel, esc, statusTag, switchBox } = window.AdminAPI;
  const ic = (n, c) => window.icon(n, c);
  const Actions = window.Actions;
  /* ============ Notificações ============ */
  VIEWS.notificacoes = function () {
    const tpl = state.templates.map((t) =>
      '<tr><td><b style="color:var(--navy)">' + esc(t.nome) + '</b></td><td>' + esc(t.canal) + '</td>' +
      '<td style="text-align:center">' + t.usos.toLocaleString('pt-BR') + '</td>' +
      '<td style="text-align:center">' + switchBox(t.ativo, 'tpl-' + t.nome) + '</td>' +
      '<td><div class="row-actions"><button class="icon-btn" data-action="edit-template" data-id="' + esc(t.nome) + '" title="Editar">' + ic('edit') + '</button></div></td></tr>').join('');

    const automacoes = [
      { n: 'Atendimento próximo', d: 'Dispara 30 min antes do atendimento', on: true },
      { n: 'Novo agendamento', d: 'Notificação instantânea ao criar evento', on: true },
      { n: 'Palestra agendada', d: 'Avisa 1 dia antes', on: true },
      { n: 'Sincronização', d: 'Relatório diário de sincronização', on: false },
      { n: 'Resumo diário', d: 'Resumo enviado às 8h', on: true },
      { n: 'Horário silencioso', d: 'Silencia entre 22h e 7h', on: false },
    ];

    return '<div class="kpi-grid">' +
      kpi('Notificações (mês)', 18420, '+14% vs. outubro', 'bell', 'b-navy') +
      kpi('Taxa de abertura', '68%', '+3,2 p.p.', 'activity', 'b-lime') +
      kpi('Falhas de entrega', 96, '0,5% do total', 'alert-circle', 'b-red') +
      kpi('Templates ativos', state.templates.filter((t) => t.ativo).length, 'de ' + state.templates.length, 'file-text', 'b-blue') +
      '</div>' +

      '<div class="grid-2">' +
        panel('Templates de notificação', '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Template</th><th>Canal</th><th style="text-align:center">Envios</th><th style="text-align:center">Ativo</th><th></th>' +
          '</tr></thead><tbody>' + tpl + '</tbody></table></div>', { flush: true }) +
        panel('Automações', automacoes.map((a) =>
          '<div class="setting-row"><div><b>' + esc(a.n) + '</b><span>' + esc(a.d) + '</span></div>' +
          switchBox(a.on, 'auto-' + a.n) + '</div>').join(''), { sub: 'Regras automáticas do sistema' }) +
      '</div>' +

      panel('Campanhas recentes', '<div class="grid-3" style="margin:0">' +
        [
          { n: 'Semana de Advento', s: 'Enviada', d: '12 a 19 de dez', r: '12.400 envios' },
          { n: 'Novembro — Gratidão', s: 'Enviada', d: '01 a 30 de nov', r: '28.900 envios' },
          { n: 'Lançamento app 2.0', s: 'Agendada', d: '05 de dez', r: '9.800 contatos' },
        ].map((c) =>
          '<div style="border:1px solid var(--line);border-radius:12px;padding:16px">' +
            '<b style="color:var(--navy)">' + esc(c.n) + '</b>' +
            '<div style="font-size:.8rem;color:var(--muted);margin:4px 0 10px">' + esc(c.d) + '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between">' +
              statusTag(c.s) + '<span style="font-size:.78rem;color:var(--muted)">' + esc(c.r) + '</span></div>' +
          '</div>').join('') + '</div>');
  };
  /* ============ Configurações ============ */
  /* ---------- Configurações ---------- */
  const CFG_KEY = 'pastorhub_config_admin';

  function carregarConfig() {
    const padrao = {
      nome: 'PastorHub · Caderno do Pastor',
      cores: '#002645 · #3261AB · #95C121',
      email: 'contato@pastorhub.app',
      dominio: 'pastorhub.app',
      link: 'pastorhub.app/app',
    };
    try {
      const s = JSON.parse(localStorage.getItem(CFG_KEY));
      return s ? Object.assign({}, padrao, s) : padrao;
    } catch (e) { return padrao; }
  }

  function salvarConfig(cfg) {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  VIEWS.configuracoes = function () {
    const cfg = carregarConfig();
    return '<div class="grid-2">' +
      panel('Aparência do painel', [
        { n: 'Tema escuro', v: 'Alterna a interface do painel administrativo' },
        { n: 'Densidade da interface', v: 'Confortável (padrão)' },
        { n: 'Idioma', v: 'Português (BR)' },
      ].map((r, i) =>
        '<div class="setting-row"><div><b>' + esc(r.n) + '</b><span>' + esc(r.v) + '</span></div>' +
        (i === 0
          ? '<span class="switch"><input type="checkbox" data-admin-tema' + (document.body.classList.contains('theme-dark') ? ' checked' : '') + '><span class="track"></span><span class="thumb"></span></span>'
          : '<span class="tag tag-gray">' + (i === 1 ? 'Confortável' : 'PT-BR') + '</span>') +
        '</div>').join(''),
        { sub: 'Preferências visuais do painel' }) +

      panel('Identidade da plataforma', [
        { chave: 'nome', n: 'Nome do produto', v: cfg.nome },
        { chave: 'cores', n: 'Cores da marca', v: cfg.cores },
        { chave: 'email', n: 'E-mail de suporte', v: cfg.email },
        { chave: 'dominio', n: 'Domínio do site', v: cfg.dominio },
        { chave: 'link', n: 'Link do aplicativo', v: cfg.link },
      ].map((r) =>
        '<div class="setting-row"><div><b>' + esc(r.n) + '</b><span>' + esc(r.v) + '</span></div>' +
        '<button class="btn btn-outline btn-sm" data-action="edit-config" data-key="' + r.chave + '" data-label="' + esc(r.n) + '" type="button">' + ic('edit') + ' Editar</button></div>').join(''),
        { sub: 'Dados exibidos no app e no site' }) +
      panel('Segurança', [
        { n: 'Exigir verificação de e-mail', v: 'Ativo para novos cadastros' },
        { n: 'Autenticação em duas etapas', v: 'Disponível para administradores' },
        { n: 'Sessões simultâneas', v: '3 dispositivos por conta' },
        { n: 'Exclusão de conta', v: 'Automatizada em 30 dias' },
        { n: 'Registros de acesso', v: 'Retenção de 180 dias' },
      ].map((r) =>
        '<div class="setting-row"><div><b>' + esc(r.n) + '</b><span>' + esc(r.v) + '</span></div>' +
        '<span class="tag tag-green">Ativo</span></div>').join(''),
        { sub: 'Controles de acesso e privacidade' }) +
      '</div>' +

      panel('Feature flags', state.flags.map((f) =>
        '<div class="setting-row"><div><b>' + esc(f.chave) + '</b><span>' + esc(f.desc) + '</span></div>' +
        switchBox(f.on, 'flag-' + f.chave) + '</div>').join(''),
        { sub: 'Ative ou desative módulos para toda a plataforma' }) +

      panel('Backup e dados', '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
        '<button class="btn btn-primary btn-sm" data-action="backup">' + ic('download') + 'Exportar backup completo</button>' +
        '<button class="btn btn-outline btn-sm" data-action="toast" data-msg="Importação de backup iniciada">' + ic('upload') + 'Importar backup</button>' +
        '<button class="btn btn-outline btn-sm" data-action="toast" data-msg="Logs limpos com sucesso">' + ic('trash-2') + 'Limpar logs antigos</button>' +
        '<button class="btn btn-danger btn-sm" data-action="toast" data-msg="Cache global limpo">' + ic('refresh-cw') + 'Limpar cache</button>' +
        '</div>', { sub: 'Rotinas de manutenção da plataforma' });
  };

  Actions['edit-config'] = function (el) {
    const cfg = carregarConfig();
    const key = el.dataset.key;
    const label = el.dataset.label;
    const tipo = key === 'cores' ? 'text' : 'text';
    modal({
      title: 'Editar · ' + label,
      confirmLabel: 'Salvar alteração',
      body:
        '<div class="field"><label>' + esc(label) + '</label>' +
          '<input id="cfg-valor" type="' + tipo + '" value="' + esc(cfg[key]) + '"></div>' +
        (key === 'cores'
          ? '<div class="info-box blue" style="margin:0">'+icon('palette','icon-sm')+'<div>Informe as três cores separadas por “·”. Exemplo: <code>#002645 · #3261AB · #95C121</code></div></div>'
          : '') +
        '<div class="field" style="margin-bottom:0"><label>Pré-visualização</label>' +
          '<div id="cfg-preview" style="padding:12px 14px;border:1px solid var(--line);border-radius:9px;background:var(--soft);font-size:.87rem">' +
            esc(cfg[key]) + '</div></div>',
      onSave(root) {
        const valor = root.querySelector('#cfg-valor').value.trim();
        if (!valor) { toast('Informe um valor', 'err'); return false; }
        cfg[key] = valor;
        salvarConfig(cfg);
        toast(label + ' atualizado', 'ok');
        render();
      },
    });
    // pré-visualização ao digitar
    const input = document.getElementById('cfg-valor');
    const prev = document.getElementById('cfg-preview');
    if (input && prev) {
      input.addEventListener('input', () => { prev.textContent = input.value; });
      setTimeout(() => input.focus(), 60);
    }
  };


  window.AdminAPI.carregarConfig = carregarConfig;
})();
