/* Painel admin · Investimento, Meet AI e WhatsApp */
(function () {
  'use strict';
  const { VIEWS, state, render, modal, confirmAction, toast, kpi, panel, esc, initials, statusTag, switchBox, abrirPDF, areaChart, donutChart } = window.AdminAPI;
  const ic = (n, c) => window.icon(n, c);
  const Actions = window.Actions;
  /* ---------- Investimento & Financeiro ---------- */
  const INV = window.INVESTIDOR;
  const MRR_MESES = [
    { m: 'Dez', v: 9800 }, { m: 'Jan', v: 12400 }, { m: 'Fev', v: 15100 }, { m: 'Mar', v: 18200 },
    { m: 'Abr', v: 21400 }, { m: 'Mai', v: 24600 }, { m: 'Jun', v: 27300 }, { m: 'Jul', v: 29800 },
    { m: 'Ago', v: 32100 }, { m: 'Set', v: 34900 }, { m: 'Out', v: 37200 }, { m: 'Nov', v: 39900 },
  ];
  const FUNIL = [
    { label: 'Visitantes no site', v: 42000, pct: '100%' },
    { label: 'Cadastros (conta criada)', v: 8000, pct: '19%' },
    { label: 'Ativação (1º sermão)', v: 5400, pct: '67%' },
    { label: 'Uso semanal (MAU)', v: 3100, pct: '57%' },
    { label: 'Conversão para Pro', v: 600, pct: '19%' },
  ];

  VIEWS.investimento = function () {
    const fin = INV.financeiro;
    const tabelaFin = '<div class="table-wrap"><table class="data"><thead><tr><th>Indicador</th><th>Ano 1</th><th>Ano 2</th><th>Ano 3</th></tr></thead><tbody>' +
      fin.linhas.map((l) => '<tr><td><b style="color:var(--navy)">' + esc(l.indicador) + '</b></td><td>' + esc(l.ano1) + '</td><td>' + esc(l.ano2) + '</td><td>' + esc(l.ano3) + '</td></tr>').join('') +
      '</tbody></table></div>';

    const usoTranches = fin.uso.map((t) =>
      '<div style="border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:12px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px">' +
          '<b style="color:var(--navy)">' + esc(t.fase) + '</b>' +
          '<span class="tag tag-lime">' + esc(t.valor) + '</span></div>' +
        t.itens.map((i) =>
          '<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line);font-size:.85rem">' +
            '<div><b style="color:var(--navy)">' + esc(i.nome) + '</b><div style="color:var(--muted);font-size:.78rem">' + esc(i.obj) + '</div></div>' +
            '<b style="white-space:nowrap">' + esc(i.v) + '</b></div>').join('') +
      '</div>').join('');

    return '<div class="kpi-grid">' +
      kpi('MRR', 'R$ 39,9 mil', '+7,3% m/m', 'card', 'b-lime') +
      kpi('ARR projetado', 'R$ 478 mil', 'run-rate atual', 'chart', 'b-navy') +
      kpi('CAC', 'R$ 74', 'meta: R$ 60–90', 'activity', 'b-amber') +
      kpi('LTV', 'R$ 1.412', 'ticket R$ 240 × 5,9 anos', 'users', 'b-blue') +
      kpi('LTV / CAC', '19,8×', 'acima de 3× saudável', 'zap', 'b-purple') +
      kpi('Churn anual', '15,8%', 'baixo pelo lock-in', 'history', 'b-red') +
      '</div>' +

      '<div class="grid-2">' +
        panel('Crescimento do MRR (12 meses)', areaChart(MRR_MESES), {
          sub: 'Receita recorrente mensal · crescimento orgânico + tráfego pago',
          action: '<span class="tag tag-green">+307% no período</span>',
        }) +
        panel('Funil de conversão', '<div class="bar-list">' + FUNIL.map((f, i) =>
          '<div class="bar-item"><div class="bar-top"><b>' + esc(f.label) + '</b><span>' + f.v.toLocaleString('pt-BR') + ' · ' + f.pct + '</span></div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + ((f.v / FUNIL[0].v) * 100).toFixed(1) + '%;background:' + ['#002645', '#3261AB', '#95C121', '#a855f7', '#f97316'][i] + '"></div></div></div>').join('') +
          '</div>', { sub: 'Do visitante ao assinante pagante' }) +
      '</div>' +

      '<div class="grid-2-even">' +
        panel('Projeção financeira (3 anos)', tabelaFin, { flush: true, sub: 'Cenário base da rodada semente' }) +
        panel('Unit economics', INV.unitEconomics.map((u) =>
          '<div class="setting-row"><div><b>' + esc(u.item) + '</b></div><b style="color:var(--lime-dark)">' + esc(u.valor) + '</b></div>').join(''),
          { sub: 'Margem bruta projetada acima de 85%' }) +
      '</div>' +

      '<div class="grid-2">' +
        panel('Uso do investimento · R$ 50.000', usoTranches, { sub: 'Tranche 1 (R$ 15.000) destrava os gargalos técnicos; Tranche 2 (R$ 35.000) financia o motor de vendas' }) +
        panel('Condições da captação', fin.condicoes.map((c) =>
          '<div class="setting-row"><div><b>' + esc(c.cond) + '</b><span>' + esc(c.termo) + '</span></div></div>').join(''),
          { sub: 'Instrumento, conversão, liberação e governança' }) +
      '</div>' +

      panel('Premissas do modelo', '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px">' +
        fin.premissas.map((p) => '<div style="display:flex;gap:8px;align-items:flex-start;font-size:.86rem"><span style="color:var(--lime-dark);font-weight:700">▸</span><span>' + esc(p) + '</span></div>').join('') +
        '</div>', { sub: 'Conversão, churn, ticket blended e custo de IA' });
  };

  /* ---------- Meet AI ---------- */
  const SENTIMENTOS = [
    { label: 'Confiança', v: 38, cor: '#22c55e' },
    { label: 'Equilíbrio', v: 27, cor: '#3261AB' },
    { label: 'Ansiedade', v: 24, cor: '#f59e0b' },
    { label: 'Sofrimento', v: 11, cor: '#ef4444' },
  ];
  const SESSOES_MEET = [
    { nome: 'Maria Silva', pastor: 'Marcos Vieira', data: 'Hoje, 14:00', duracao: '32 min', sentimento: 'Ansiedade', score: 42, status: 'Agendada', linhas: [
      ['Pastor', 'Maria, obrigado por estar aqui hoje. Como você está se sentindo?'],
      ['Membro', 'Pastor, tem sido um tempo difícil. Sinto muita ansiedade com o trabalho e estou com medo de falhar com a minha família.'],
      ['Membro', 'A solidão. Sinto solidão dentro de casa, mesmo com a família por perto. Acordo cansado e com dor no peito.'],
      ['Pastor', 'Solidão dentro de casa é um peso real. Vamos lembrar que a Escritura diz que Deus não deixa o seu coração só.'],
      ['Membro', 'É verdade, pastor. A minha fé me dá esperança, e quando rezo eu sinto paz e força para recomeçar.'],
    ] },
    { nome: 'João Santos', pastor: 'Marcos Vieira', data: 'Ontem, 16:00', duracao: '41 min', sentimento: 'Confiança', score: 78, status: 'Relatório gerado', linhas: [
      ['Pastor', 'João, como você tem visto a recuperação depois da cirurgia?'],
      ['Membro', 'Melhor, pastor. A família está mais forte e eu voltei a trabalhar com alegria.'],
      ['Pastor', 'Que bom ouvir isso. Vamos manter o acompanhamento semanal.'],
    ] },
    { nome: 'Ana Costa', pastor: 'Patrícia Nogueira', data: '12 Nov, 18:00', duracao: '27 min', sentimento: 'Equilíbrio', score: 61, status: 'Relatório gerado', linhas: [
      ['Pastor', 'Ana, como está a sua vida de oração?'],
      ['Membro', 'Consistente. Tenho paz para decidir sobre a mudança de cidade.'],
    ] },
    { nome: 'Pedro Oliveira', pastor: 'Jonas Lima', data: '10 Nov, 15:30', duracao: '35 min', sentimento: 'Sofrimento', score: 31, status: 'Relatório gerado', linhas: [
      ['Pastor', 'Pedro, como você está lidando com a culpa?'],
      ['Membro', 'Ainda pesando. Sinto desespero e tristeza toda noite.'],
      ['Membro', 'Preciso de ajuda para sair dessa dor.'],
    ] },
    { nome: 'Carla Mendes', pastor: 'Camila Duarte', data: '09 Nov, 09:00', duracao: '29 min', sentimento: 'Confiança', score: 81, status: 'Relatório gerado', linhas: [
      ['Pastor', 'Carla, como vocês estão cuidando do casamento?'],
      ['Membro', 'Melhor do que nunca. Voltamos a orar juntos e a gratidão virou nossa palavra.'],
    ] },
  ];

  const PICO_POR_SESSAO = {
    'Maria Silva': ['ansiedade', 'medo', 'solidão', 'dor'],
    'João Santos': ['esperança', 'gratidão'],
    'Ana Costa': ['paz', 'esperança'],
    'Pedro Oliveira': ['culpa', 'desespero', 'tristeza'],
    'Carla Mendes': ['gratidão', 'amor'],
  };

  VIEWS.meetai = function () {
    const rows = SESSOES_MEET.map((s) =>
      '<tr><td><div class="cell-user"><span class="avatar">' + initials(s.nome) + '</span><div><b>' + esc(s.nome) + '</b><span>' + esc(s.pastor) + '</span></div></div></td>' +
      '<td>' + esc(s.data) + '</td><td>' + esc(s.duracao) + '</td>' +
      '<td><span class="tag ' + (s.score >= 70 ? 'tag-green' : s.score >= 55 ? 'tag-blue' : s.score >= 40 ? 'tag-amber' : 'tag-red') + '">' + esc(s.sentimento) + ' · ' + s.score + '%</span></td>' +
      '<td>' + statusTag(s.status) + '</td>' +
      '<td><div class="row-actions">' +
        '<button class="icon-btn" data-action="meet-transcript" data-id="' + esc(s.nome) + '" title="Ver transcrição">' + ic('file-text') + '</button>' +
        '<button class="icon-btn" data-action="meet-report" data-id="' + esc(s.nome) + '" title="Abrir relatório">' + ic('eye') + '</button>' +
        '<button class="icon-btn" data-action="meet-pdf" data-id="' + esc(s.nome) + '" title="Exportar em PDF">' + ic('file-text') + '</button>' +
        '<button class="icon-btn" data-action="meet-download" data-id="' + esc(s.nome) + '" title="Baixar relatório (.md)">' + ic('download') + '</button>' +
      '</div></td></tr>').join('');

    const relatorios = SESSOES_MEET.filter((s) => s.status === 'Relatório gerado');

    return '<div class="kpi-grid">' +
      kpi('Sessões (mês)', 412, '+18% vs. outubro', 'video', 'b-navy') +
      kpi('Horas de aconselhamento', 186, 'transcritas', 'clock', 'b-blue') +
      kpi('Relatórios gerados', 388, '92% das sessões', 'file-text', 'b-lime') +
      kpi('Custo por sessão', 'R$ 0,31', 'transcrição + análise', 'card', 'b-amber') +
      '</div>' +

      '<div class="grid-2-even">' +
        panel('Distribuição de sentiment', donutChart(SENTIMENTOS, 'sessões', '100%') +
          '<div class="chart-legend">' + SENTIMENTOS.map((s) => '<span><i class="legend-dot" style="background:' + s.cor + '"></i>' + esc(s.label) + ' · ' + s.v + '%</span>').join('') + '</div>',
          { sub: 'Leitura emocional do aconselhamento (IA)' }) +
        panel('Picos emocionais mais frequentes', barList([
          { label: 'Ansiedade', v: 184, cor: '#f59e0b' },
          { label: 'Solidão', v: 141, cor: '#a855f7' },
          { label: 'Culpa', v: 118, cor: '#ef4444' },
          { label: 'Medo do futuro', v: 96, cor: '#3261AB' },
          { label: 'Cansaço', v: 74, cor: '#94a3b8' },
        ], '#a855f7'), { sub: 'Temas que exigem acompanhamento contínuo' }) +
      '</div>' +

      panel('Sessões de aconselhamento', '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Membro</th><th>Quando</th><th>Duração</th><th>Sentimento</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>',
        { flush: true, sub: 'Use os botões para abrir a transcrição, revisar o relatório ou baixá-lo' }) +

      panel('Relatórios confidenciais gerados', '<div class="module-grid">' +
        relatorios.map((s) =>
          '<div class="module-card"><div class="m-top">' +
            '<span class="m-icon">' + ic('file-text') + '</span>' +
            '<div><b>' + esc(s.nome) + '</b><span>' + esc(s.data) + ' · ' + esc(s.duracao) + '</span></div></div>' +
            '<div class="m-foot"><span class="tag ' + (s.score >= 70 ? 'tag-green' : s.score >= 40 ? 'tag-amber' : 'tag-red') + '">' + esc(s.sentimento) + ' · ' + s.score + '%</span>' +
            '<span style="display:flex;gap:5px">' +
              '<button class="icon-btn" data-action="meet-report" data-id="' + esc(s.nome) + '" title="Ver relatório">' + ic('eye') + '</button>' +
              '<button class="icon-btn" data-action="meet-pdf" data-id="' + esc(s.nome) + '" title="Exportar em PDF">' + ic('file-text') + '</button>' +
              '<button class="icon-btn" data-action="meet-download" data-id="' + esc(s.nome) + '" title="Baixar (.md)">' + ic('download') + '</button>' +
            '</span></div></div>').join('') +
        '</div>', { sub: 'Documentos cifrados — acesso restrito ao pastor titular' }) +

      panel('Privacidade e LGPD (Meet AI)', [
        { n: 'Relatórios cifrados', v: 'AES-256 em repouso na nuvem' },
        { n: 'Anonimização', v: 'Relatórios identificados apenas pelo pastor titular' },
        { n: 'Consentimento', v: 'Registro de aceite antes de iniciar a sessão' },
        { n: 'Portabilidade', v: 'Exportação e exclusão a qualquer momento pelo app' },
        { n: 'Retenção', v: 'Exclusão automática em 90 dias sem atividade' },
      ].map((r) => '<div class="setting-row"><div><b>' + esc(r.n) + '</b><span>' + esc(r.v) + '</span></div><span class="tag tag-green">Ativo</span></div>').join(''),
        { sub: 'Dado de saúde/crença tratado com o maior cuidado' });
  };

  /* ---------- Ações do Meet AI ---------- */
  function meetSessao(nome) {
    return SESSOES_MEET.find((s) => s.nome === nome);
  }

  function meetRelatorioTexto(s) {
    const picos = PICO_POR_SESSAO[s.nome] || [];
    return [
      '# Relatório confidencial — ' + s.nome,
      '',
      '- **Pastor:** ' + s.pastor,
      '- **Data:** ' + s.data,
      '- **Duração:** ' + s.duracao,
      '- **Sentimento geral:** ' + s.sentimento + ' (' + s.score + '% de confiança)',
      '- **Angústias detectadas:** ' + (picos.join(', ') || '—'),
      '',
      '## 1. Transcrição integral',
      '',
      s.linhas.map((l) => '**' + l[0] + ':** ' + l[1]).join('\n\n'),
      '',
      '## 2. Picos emocionais',
      '',
      picos.length ? picos.map((p) => '- ' + p).join('\n') : '- Nenhum pico relevante.',
      '',
      '## 3. Orientações pastorais sugeridas',
      '',
      '- Manter contato semanal entre os encontros',
      '- Trabalhar o versículo combinado durante a semana',
      '- Incluir a família no plano de cuidado',
      '- Registrar a evolução na próxima sessão',
      '',
      '---',
      'PastorHub · Conselho (Meet AI) · documento privado do pastor · LGPD',
    ].join('\n');
  }

  Actions['meet-transcript'] = function (el) {
    const s = meetSessao(el.dataset.id);
    if (!s) return;
    modal({
      title: 'Transcrição · ' + s.nome,
      confirmLabel: 'Fechar',
      body:
        '<div class="info-box blue" style="margin:0 0 14px">'+icon('mic','icon-sm')+'<div><strong>' + esc(s.data) + ' · ' + esc(s.duracao) + '</strong> Transcrição automática do Google Meet, com identificação de turnos.</div></div>' +
        '<div style="max-height:340px;overflow:auto">' +
          s.linhas.map((l) =>
            '<div style="padding:9px 12px;border-radius:8px;margin-bottom:7px;background:' + (l[0] === 'Pastor' ? '#eef4ff' : '#f0fdf4') + '">' +
              '<b style="font-size:.78rem;color:' + (l[0] === 'Pastor' ? 'var(--blue)' : '#15803d') + '">' + esc(l[0]) + '</b>' +
              '<p style="font-size:.87rem;color:#33404f;margin-top:3px">' + esc(l[1]) + '</p></div>').join('') +
        '</div>',
    });
  };

  Actions['meet-report'] = function (el) {
    const s = meetSessao(el.dataset.id);
    if (!s) return;
    const picos = PICO_POR_SESSAO[s.nome] || [];
    modal({
      title: 'Relatório · ' + s.nome,
      confirmLabel: 'Baixar (.md)',
      body:
        '<span class="tag tag-red">Documento confidencial</span>' +
        '<h4 style="margin:10px 0 4px;font-size:1.1rem;color:var(--navy)">' + esc(s.nome) + '</h4>' +
        '<p style="font-size:.82rem;color:var(--muted);margin-bottom:14px">' + esc(s.data) + ' · ' + esc(s.duracao) + ' · ' + esc(s.pastor) + '</p>' +
        '<div class="setting-row" style="border:none;padding:6px 0"><div><b>Sentimento geral</b></div>' +
          '<span class="tag ' + (s.score >= 70 ? 'tag-green' : s.score >= 55 ? 'tag-blue' : s.score >= 40 ? 'tag-amber' : 'tag-red') + '">' + esc(s.sentimento) + ' · ' + s.score + '%</span></div>' +
        '<div class="setting-row" style="border:none;padding:6px 0"><div><b>Angústias detectadas</b></div><span>' + esc(picos.join(', ') || '—') + '</span></div>' +
        '<hr class="sep" style="margin:12px 0">' +
        '<h4 style="font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--navy);margin-bottom:8px">Transcrição</h4>' +
        '<div style="max-height:180px;overflow:auto;margin-bottom:14px">' +
          s.linhas.map((l) => '<p style="font-size:.85rem;margin-bottom:6px"><b style="color:' + (l[0] === 'Pastor' ? 'var(--blue)' : '#15803d') + '">' + esc(l[0]) + ':</b> ' + esc(l[1]) + '</p>').join('') +
        '</div>' +
        '<h4 style="font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--navy);margin-bottom:8px">Orientações pastorais</h4>' +
        '<ul style="font-size:.85rem;color:#33404f;padding-left:1.1rem">' +
          '<li>Manter contato semanal entre os encontros</li>' +
          '<li>Trabalhar o versículo combinado durante a semana</li>' +
          '<li>Incluir a família no plano de cuidado</li>' +
          '<li>Registrar a evolução na próxima sessão</li>' +
        '</ul>',
      onSave() {
        adminDownload(meetRelatorioTexto(s), 'relatorio-conselho-' + s.nome.toLowerCase().replace(/[^a-z0-9]/gi, '_') + '.md', 'text/markdown');
        toast('Relatório baixado', 'ok');
      },
    });
    const root = $('#admin-modal-root');
    const foot = root.querySelector('.modal-foot');
    if (foot) {
      const extra = document.createElement('button');
      extra.className = 'btn btn-outline';
      extra.textContent = 'Baixar (.txt)';
      extra.addEventListener('click', () => {
        adminDownload(meetRelatorioTexto(s).replace(/[#*]/g, ''), 'relatorio-conselho-' + s.nome.toLowerCase().replace(/[^a-z0-9]/gi, '_') + '.txt', 'text/plain');
        toast('Relatório baixado em TXT', 'ok');
      });
      foot.insertBefore(extra, foot.lastElementChild);
      const pdf = document.createElement('button');
      pdf.className = 'btn btn-primary';
      pdf.innerHTML = ic('file-text', 'icon-sm') + 'Exportar PDF';
      pdf.addEventListener('click', () => {
        if (abrirPdfRelatorio(s)) toast('Abrindo PDF do relatório de ' + s.nome, 'ok');
      });
      foot.insertBefore(pdf, foot.lastElementChild);
    }
  };

  function abrirPdfRelatorio(s) {
    const picos = PICO_POR_SESSAO[s.nome] || [];
    const corpo =
      '<div class="bloco"><table><tbody>' +
        '<tr><th style="width:30%">Membro</th><td>' + esc(s.nome) + '</td></tr>' +
        '<tr><th>Pastor responsável</th><td>' + esc(s.pastor) + '</td></tr>' +
        '<tr><th>Data e duração</th><td>' + esc(s.data) + ' · ' + esc(s.duracao) + '</td></tr>' +
        '<tr><th>Sentimento geral</th><td>' + esc(s.sentimento) + ' (' + s.score + '% de confiança)</td></tr>' +
        '<tr><th>Angústias detectadas</th><td>' + esc(picos.join(', ') || '—') + '</td></tr>' +
      '</tbody></table></div>' +
      '<div class="bloco"><h2>1. Transcrição integral</h2>' +
        s.linhas.map((l) => '<p><b>' + esc(l[0]) + ':</b> ' + esc(l[1]) + '</p>').join('') + '</div>' +
      '<div class="bloco"><h2>2. Picos emocionais</h2><ul>' +
        (picos.length ? picos.map((p) => '<li>' + esc(p) + '</li>').join('') : '<li>Nenhum pico relevante.</li>') +
      '</ul></div>' +
      '<div class="bloco"><h2>3. Orientações pastorais sugeridas</h2><ul>' +
        '<li>Manter contato semanal entre os encontros</li>' +
        '<li>Trabalhar o versículo combinado durante a semana</li>' +
        '<li>Incluir a família no plano de cuidado</li>' +
        '<li>Registrar a evolução na próxima sessão</li>' +
      '</ul></div>';
    return abrirPDF('Relatório confidencial · ' + s.nome, 'Conselho (Meet AI) · documento privado do pastor · LGPD', corpo);
  }

  Actions['meet-pdf'] = function (el) {
    const s = meetSessao(el.dataset.id);
    if (!s) return;
    if (abrirPdfRelatorio(s)) toast('Abrindo PDF do relatório de ' + s.nome, 'ok');
  };

  Actions['meet-download'] = function (el) {
    const s = meetSessao(el.dataset.id);
    if (!s) return;
    adminDownload(meetRelatorioTexto(s), 'relatorio-conselho-' + s.nome.toLowerCase().replace(/[^a-z0-9]/gi, '_') + '.md', 'text/markdown');
    toast('Relatório de ' + s.nome + ' baixado', 'ok');
  };

  /* ---------- WhatsApp (WPPConnect) ---------- */
  const WA_TEMPLATES_PADRAO = [
    { id: 'lembrete', nome: 'Lembrete de atendimento', corpo: 'Olá, {{nome}}! Lembrete do seu atendimento pastoral hoje às {{hora}}. Responda 1 para confirmar. Deus abençoe!' },
    { id: 'confirmacao', nome: 'Confirmação de presença', corpo: 'Olá, {{nome}}! Seu atendimento pastoral está confirmado para {{data}} às {{hora}}. Até lá!' },
    { id: 'visitacao', nome: 'Visitação pastoral', corpo: 'Olá, {{nome}}! O pastor passará para uma visita hoje às {{hora}}. Se precisar remarcar, responda esta mensagem.' },
    { id: 'orao', nome: 'Oração e palavra', corpo: 'Olá, {{nome}}! Estamos orando por você. Se quiser compartilhar um pedido, responda esta mensagem. Deus abençoe!' },
  ];

  const WA_DEMO_ENVIOS = [
    { telefone: '5511987654321', mensagem: 'Olá, Maria! Lembrete do seu atendimento hoje às 14:00.', template: 'lembrete', status: 'lido', criado_em: new Date().toISOString() },
    { telefone: '5511976543210', mensagem: 'Olá, João! Lembrete do seu atendimento hoje às 16:00.', template: 'lembrete', status: 'entregue', criado_em: new Date().toISOString() },
    { telefone: '5511965432109', mensagem: 'Olá, Ana! Lembrete do seu atendimento amanhã às 10:00.', template: 'lembrete', status: 'enviado', criado_em: new Date().toISOString() },
    { telefone: '5511954321098', mensagem: 'Olá, Pedro! Lembrete do seu atendimento às 15:30.', template: 'lembrete', status: 'falhou', erro: 'Número sem WhatsApp', criado_em: new Date().toISOString() },
  ];

  const WA = {
    carregado: false, carregando: false, ocupado: '',
    status: null, envios: [], optout: [], templates: null,
    resumo: null, confirmadas: 0, erro: null, qr: null,
  };

  const waDisponivel = () => !!(window.PastorAuth && PastorAuth.configurado());

  async function waChamar(corpo) {
    if (!waDisponivel()) return { ok: false, erro: 'Supabase não configurado (modo demonstração).' };
    try {
      const r = await PastorAuth.invocarFuncao('whatsapp', corpo);
      if (r.error) return { ok: false, erro: r.error.message || String(r.error) };
      return r.data || { ok: false, erro: 'Resposta vazia do servidor.' };
    } catch (e) {
      return { ok: false, erro: e.message || 'Falha ao chamar o WhatsApp.' };
    }
  }

  async function carregarWhatsApp(forcar) {
    if (WA.carregando || (WA.carregado && !forcar)) return;
    WA.carregando = true;
    WA.erro = null;
    if (!waDisponivel()) {
      WA.carregado = true;
      WA.carregando = false;
      if (state.section === 'whatsapp') render();
      return;
    }
    const [st, lista, opt, tpl] = await Promise.all([
      waChamar({ acao: 'status' }),
      waChamar({ acao: 'listar' }),
      waChamar({ acao: 'optout' }),
      waChamar({ acao: 'templates' }),
    ]);
    WA.status = st;
    WA.qr = (st && st.qrcode) || WA.qr;
    if (st && st.erro) WA.erro = st.erro;
    if (lista.ok) {
      WA.envios = lista.envios || [];
      WA.resumo = lista.resumo || null;
      WA.confirmadas = lista.confirmadas || 0;
    } else {
      WA.erro = lista.erro || 'Não foi possível carregar os envios.';
    }
    WA.optout = opt.ok ? (opt.optout || []) : [];
    WA.templates = tpl.ok ? (tpl.templates || []) : null;
    WA.carregado = true;
    WA.carregando = false;
    if (state.section === 'whatsapp') render();
  }

  function waFmtData(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return '—'; }
  }

  function waStatusTag(status) {
    const mapa = {
      fila: ['Na fila', 'tag-amber'], enviado: ['Enviado', 'tag-lime'],
      entregue: ['Entregue', 'tag-green'], lido: ['Lido', 'tag-green'],
      falhou: ['Falhou', 'tag-red'], cancelado: ['Cancelado', 'tag-gray'],
    };
    const [rotulo, classe] = mapa[status] || [status || '—', 'tag-gray'];
    return '<span class="tag ' + classe + '">' + esc(rotulo) + '</span>';
  }

  function waQrSeguro(qr) {
    return typeof qr === 'string' && qr.indexOf('data:image/') === 0 ? qr : '';
  }

  function waOcupar(seletor, texto) {
    const btn = document.querySelector(seletor);
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = texto;
  }

  VIEWS.whatsapp = function () {
    if (!WA.carregado && !WA.carregando) carregarWhatsApp();

    const demo = !waDisponivel();
    const st = WA.status || {};
    const configurado = demo ? false : !!st.configurado;
    const conectado = demo ? false : !!st.conectado;
    const resumo = demo ? { total: 3240, enviado: 60, entregue: 800, lido: 2320, fila: 0, falhou: 60 } : (WA.resumo || { total: 0, enviado: 0, entregue: 0, lido: 0, fila: 0, falhou: 0 });
    const envios = demo ? WA_DEMO_ENVIOS : WA.envios;
    const entregues = (resumo.entregue || 0) + (resumo.lido || 0);
    const taxa = resumo.total ? (entregues / resumo.total * 100).toFixed(1).replace('.', ',') + '%' : '—';
    const confirmadas = demo ? 91 : WA.confirmadas;
    const templates = demo ? WA_TEMPLATES_PADRAO : (WA.templates || WA_TEMPLATES_PADRAO);
    const qr = waQrSeguro(WA.qr);

    const aviso = demo
      ? '<div class="info-box blue" role="status"><span><b>Modo demonstração.</b> Configure <code>js/config.js</code> com o Supabase e rode o servidor WPPConnect para enviar lembretes reais. Os números abaixo são ilustrativos.</span></div>'
      : (WA.erro
        ? '<div class="info-box red" role="alert"><span><b>Falha ao carregar.</b> ' + esc(WA.erro) + ' <button class="btn btn-outline btn-sm" type="button" data-action="wa-atualizar">Tentar de novo</button></span></div>'
        : (!configurado
          ? '<div class="info-box amber" role="status"><span><b>Servidor não configurado.</b> Defina <code>WPPCONNECT_URL</code> e <code>WPPCONNECT_SECRET</code> nos secrets das Edge Functions.</span></div>'
          : (conectado ? '' : '<div class="info-box amber" role="status"><span><b>WhatsApp desconectado.</b> Clique em <b>Conectar</b> e leia o QR code com o celular da igreja.</span></div>')));

    const carregando = WA.carregando
      ? '<div class="info-box blue" role="status">Carregando conexão, envios e opt-out…</div>'
      : '';

    const painelConexao = panel('Conexão WPPConnect',
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
        '<span class="tag ' + (conectado ? 'tag-green' : configurado ? 'tag-amber' : 'tag-gray') + '">' +
          esc(demo ? 'Demonstração' : conectado ? 'Conectado' : configurado ? (st.status || 'Desconectado') : 'Não configurado') + '</span>' +
        '<span style="font-size:.8rem;color:var(--muted)">sessão <b>' + esc(st.sessao || 'pastorhub') + '</b> · servidor self-hosted (WPPConnect)</span>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn btn-outline btn-sm" type="button" data-action="wa-atualizar" aria-label="Atualizar status da conexão">' + ic('refresh-cw', 'icon-sm') + 'Atualizar status</button>' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="wa-iniciar" aria-label="Conectar WhatsApp e gerar QR code"' + (WA.ocupado ? ' disabled' : '') + '>' + ic('qr-code', 'icon-sm') + (WA.ocupado === 'iniciar' ? 'Gerando QR…' : 'Conectar / gerar QR') + '</button>' +
        '<button class="btn btn-outline btn-sm" type="button" data-action="wa-desconectar"' + (WA.ocupado || !conectado ? ' disabled' : '') + '>' + ic('log-out', 'icon-sm') + 'Desconectar</button>' +
        '<button class="btn btn-outline btn-sm" type="button" data-action="wa-agendar"' + (WA.ocupado ? ' disabled' : '') + '>' + ic('calendar', 'icon-sm') + 'Agendar lembretes de hoje</button>' +
      '</div>' +
      (qr ? '<div style="margin-top:14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">' +
        '<img src="' + esc(qr) + '" alt="QR code para conectar o WhatsApp da igreja" width="220" height="220" style="border:1px solid var(--line);border-radius:12px;background:#fff;padding:8px">' +
        '<div style="font-size:.82rem;color:var(--muted);max-width:260px">Abra o WhatsApp no celular → <b>Aparelhos conectados</b> → <b>Conectar aparelho</b> e aponte para o código. Ele expira em poucos minutos.</div></div>' : '') +
      '<div class="info-box lime" style="margin-top:12px;margin-bottom:0"><span>Confirmações respondidas com <b>1</b> atualizam o atendimento automaticamente; <b>sair</b> ou <b>parar</b> grava opt-out e cancela a fila.</span></div>',
      { sub: 'Servidor Node/Docker com sessão persistida — o token nunca chega ao navegador' });

    const painelEnvio = panel('Enviar mensagem avulsa',
      '<div class="field"><label for="wa-fone">WhatsApp (DDD + número)</label>' +
        '<input id="wa-fone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(11) 98765-4321"></div>' +
      '<div class="field"><label for="wa-msg">Mensagem</label>' +
        '<textarea id="wa-msg" rows="4" maxlength="4096" placeholder="Escreva a mensagem pastoral…"></textarea></div>' +
      '<button class="btn btn-primary" type="button" data-action="wa-enviar">' + ic('send', 'icon-sm') + 'Enviar agora</button>',
      { sub: 'Fila com idempotência e retry; o telefone precisa ter WhatsApp' });

    const linhasLog = envios.length ? envios.map((e) =>
      '<tr><td><b style="color:var(--navy)">' + esc(e.telefone || '—') + '</b>' +
        (e.template ? '<div style="font-size:.74rem;color:var(--muted)">' + esc(e.template) + '</div>' : '') + '</td>' +
      '<td style="max-width:340px;font-size:.82rem">' + esc((e.mensagem || '').slice(0, 140)) + '</td>' +
      '<td>' + waStatusTag(e.status) + '</td>' +
      '<td style="font-size:.78rem;color:var(--muted);white-space:nowrap">' + esc(waFmtData(e.enviado_em || e.criado_em)) + '</td>' +
      '<td style="font-size:.76rem;color:var(--red)">' + esc(e.erro || '—') + '</td></tr>').join('')
      : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:26px">Nenhum envio ainda. Use o formulário acima ou agende os lembretes do dia.</td></tr>';

    const painelLog = panel('Envios recentes',
      '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Telefone</th><th>Mensagem</th><th>Status</th><th>Envio</th><th>Erro</th>' +
      '</tr></thead><tbody>' + linhasLog + '</tbody></table></div>', { flush: true, sub: 'Últimos 30 envios do tenant' });

    const painelTemplates = panel('Modelos de mensagem',
      '<div class="table-wrap"><table class="data"><thead><tr><th>Modelo</th><th>Mensagem</th><th></th></tr></thead><tbody>' +
        templates.map((t) =>
          '<tr><td><b style="color:var(--navy)">' + esc(t.nome) + '</b></td>' +
          '<td style="font-size:.82rem;max-width:420px">' + esc(t.corpo) + '</td>' +
          '<td><button class="btn btn-outline btn-sm" type="button" data-action="wa-template" data-id="' + esc(t.id) + '">Usar</button></td></tr>').join('') +
      '</tbody></table></div>', { flush: true, sub: 'Sem aprovação externa: o WPPConnect envia pela sessão conectada' });

    const linhasOptout = WA.optout.length ? WA.optout.map((o) =>
      '<tr><td><b style="color:var(--navy)">' + esc(o.telefone) + '</b></td>' +
      '<td style="font-size:.82rem">' + esc(o.motivo || '—') + '</td>' +
      '<td style="font-size:.78rem;color:var(--muted)">' + esc(waFmtData(o.criado_em)) + '</td>' +
      '<td><button class="icon-btn danger" type="button" data-action="wa-opt-remover" data-fone="' + esc(o.telefone) + '" aria-label="Remover opt-out de ' + esc(o.telefone) + '" title="Remover opt-out">' + ic('trash-2') + '</button></td></tr>').join('')
      : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:22px">Ninguém pediu para sair. Bom sinal.</td></tr>';

    const painelOptout = panel('Opt-out (não perturbe)',
      '<div class="field-row" style="align-items:flex-end">' +
        '<div class="field" style="flex:1"><label for="wa-opt-fone">Telefone</label>' +
          '<input id="wa-opt-fone" type="tel" inputmode="tel" placeholder="(11) 98765-4321"></div>' +
        '<div class="field" style="flex:1"><label for="wa-opt-motivo">Motivo (opcional)</label>' +
          '<input id="wa-opt-motivo" placeholder="Pedido do membro"></div>' +
        '<button class="btn btn-outline" type="button" data-action="wa-opt-add">Adicionar</button>' +
      '</div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Telefone</th><th>Motivo</th><th>Desde</th><th></th></tr></thead><tbody>' + linhasOptout + '</tbody></table></div>',
      { sub: 'A fila ignora e cancela qualquer envio para estes números' });

    return aviso + carregando +
      '<div class="kpi-grid">' +
        kpi('Mensagens', (resumo.total || 0).toLocaleString('pt-BR'), demo ? 'dados ilustrativos' : 'fila + histórico', 'message', 'b-lime') +
        kpi('Taxa de entrega', taxa, entregues.toLocaleString('pt-BR') + ' entregues/lidas', 'activity', 'b-navy') +
        kpi('Confirmadas', confirmadas, 'respostas "1" no atendimento', 'check-circle', 'b-blue') +
        kpi('Falhas', (resumo.falhou || 0).toLocaleString('pt-BR'), 'após 3 tentativas', 'alert-circle', 'b-amber') +
      '</div>' +
      painelConexao + painelEnvio + painelLog + painelTemplates + painelOptout;
  };

  Actions['wa-atualizar'] = async function () {
    WA.carregado = false;
    await carregarWhatsApp(true);
    toast('Status do WhatsApp atualizado', 'ok');
  };

  Actions['wa-iniciar'] = async function () {
    WA.ocupado = 'iniciar';
    WA.qr = null;
    if (state.section === 'whatsapp') render();
    const r = await waChamar({ acao: 'iniciar' });
    WA.ocupado = '';
    if (!r.ok && !r.qrcode) {
      toast(r.erro || 'Não foi possível iniciar a sessão.', 'err');
    } else {
      WA.qr = r.qrcode || null;
      toast(r.qrcode ? 'QR code gerado. Leia no WhatsApp da igreja.' : 'Sessão iniciada.', 'ok');
    }
    WA.carregado = false;
    await carregarWhatsApp(true);
  };

  Actions['wa-desconectar'] = function () {
    confirmAction('Desconectar WhatsApp', 'A sessão será encerrada no servidor. Os lembretes ficam na fila até reconectar.', async function () {
      const r = await waChamar({ acao: 'desconectar' });
      toast(r.ok ? 'WhatsApp desconectado' : (r.erro || 'Falha ao desconectar'), r.ok ? 'ok' : 'err');
      WA.qr = null;
      WA.carregado = false;
      await carregarWhatsApp(true);
    });
  };

  Actions['wa-enviar'] = async function () {
    const fone = (document.getElementById('wa-fone') || {}).value || '';
    const msg = (document.getElementById('wa-msg') || {}).value || '';
    if (!fone.trim() || msg.trim().length < 5) {
      toast('Informe o telefone e uma mensagem com pelo menos 5 caracteres.', 'err');
      return;
    }
    waOcupar('[data-action="wa-enviar"]', 'Enviando…');
    const r = await waChamar({ acao: 'enviar', telefone: fone, mensagem: msg });
    toast(r.ok ? (r.duplicado ? 'Mensagem já estava na fila' : 'Mensagem enviada') : (r.erro || 'Falha no envio'), r.ok ? 'ok' : 'err');
    if (r.ok) {
      const campo = document.getElementById('wa-msg');
      if (campo) campo.value = '';
    }
    WA.carregado = false;
    await carregarWhatsApp(true);
  };

  Actions['wa-agendar'] = async function () {
    WA.ocupado = 'agendar';
    if (state.section === 'whatsapp') render();
    const r = await waChamar({ acao: 'agendar-hoje' });
    WA.ocupado = '';
    toast(r.ok
      ? r.enfileirados + ' lembrete(s) enfileirado(s), ' + (r.enviados || 0) + ' enviado(s)'
      : (r.erro || 'Falha ao agendar lembretes'), r.ok ? 'ok' : 'err');
    WA.carregado = false;
    await carregarWhatsApp(true);
  };

  Actions['wa-template'] = function (el) {
    const t = (WA.templates || WA_TEMPLATES_PADRAO).find((x) => x.id === el.dataset.id);
    const campo = document.getElementById('wa-msg');
    if (t && campo) {
      campo.value = t.corpo;
      campo.focus();
      toast('Modelo carregado no formulário', 'ok');
    }
  };

  Actions['wa-opt-add'] = async function () {
    const fone = (document.getElementById('wa-opt-fone') || {}).value || '';
    const motivo = (document.getElementById('wa-opt-motivo') || {}).value || '';
    if (!fone.trim()) { toast('Informe o telefone do opt-out.', 'err'); return; }
    const r = await waChamar({ acao: 'optout', subacao: 'adicionar', telefone: fone, motivo: motivo });
    toast(r.ok ? 'Opt-out registrado' : (r.erro || 'Falha ao registrar opt-out'), r.ok ? 'ok' : 'err');
    WA.carregado = false;
    await carregarWhatsApp(true);
  };

  Actions['wa-opt-remover'] = async function (el) {
    const r = await waChamar({ acao: 'optout', subacao: 'remover', telefone: el.dataset.fone });
    toast(r.ok ? 'Opt-out removido' : (r.erro || 'Falha ao remover'), r.ok ? 'ok' : 'err');
    WA.carregado = false;
    await carregarWhatsApp(true);
  };

  window.AdminAPI.SESSOES_MEET = SESSOES_MEET;
})();
