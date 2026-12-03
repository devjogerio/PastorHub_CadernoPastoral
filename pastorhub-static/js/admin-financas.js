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

  /* ---------- WhatsApp ---------- */
  VIEWS.whatsapp = function () {
    const rows = [
      { nome: 'Maria Silva', tipo: 'Aconselhamento', quando: 'Hoje, 14:00', status: 'Confirmado', res: '1', hora: '13:05' },
      { nome: 'João Santos', tipo: 'Visitação', quando: 'Hoje, 16:00', status: 'Enviado', res: '—', hora: '12:10' },
      { nome: 'Ana Costa', tipo: 'Oração', quando: 'Amanhã, 10:00', status: 'Enviado', res: '—', hora: 'Ontem, 18:22' },
      { nome: 'Carla Mendes', tipo: 'Aconselhamento', quando: '31 Out, 09:00', status: 'Confirmado', res: '1', hora: '30 Out, 17:40' },
      { nome: 'Pedro Oliveira', tipo: 'Aconselhamento', quando: '29 Out, 15:30', status: 'Falhou', res: '—', hora: '29 Out, 13:00' },
    ].map((l) =>
      '<tr><td><div class="cell-user"><span class="avatar" style="background:#22c55e">' + initials(l.nome) + '</span><div><b>' + esc(l.nome) + '</b><span>' + esc(l.tipo) + '</span></div></div></td>' +
      '<td>' + esc(l.quando) + '</td>' +
      '<td>' + statusTag(l.status) + '</td><td style="text-align:center">' + esc(l.res) + '</td>' +
      '<td style="font-size:.8rem;color:var(--muted)">' + esc(l.hora) + '</td>' +
      '<td><div class="row-actions"><button class="icon-btn" data-action="toast" data-msg="Lembrete reenviado">' + ic('refresh-cw') + '</button>' +
      '<button class="icon-btn" data-action="toast" data-msg="Conversa aberta no WhatsApp">' + ic('message') + '</button></div></td></tr>').join('');

    const templates = [
      { nome: 'Lembrete de atendimento', canal: 'Template aprovado', envios: 2140, ativo: true },
      { nome: 'Confirmação de presença', canal: 'Template aprovado', envios: 1860, ativo: true },
      { nome: 'Visitação pastoral', canal: 'Template aprovado', envios: 940, ativo: true },
      { nome: 'Oração e palavra', canal: 'Não aprovado', envios: 0, ativo: false },
    ];

    return '<div class="kpi-grid">' +
      kpi('Mensagens (mês)', 3240, '+22% vs. outubro', 'message', 'b-lime') +
      kpi('Taxa de entrega', '96,8%', '3.240 enviadas', 'activity', 'b-navy') +
      kpi('Confirmadas', 91, '71% de resposta', 'check-circle', 'b-blue') +
      kpi('Faltas reduzidas', '38%', 'antes x. depois do bot', 'users', 'b-amber') +
      '</div>' +

      '<div class="grid-2">' +
        panel('Remetentes e respostas', '<div style="display:flex;flex-direction:column;gap:12px">' +
          '<div><div class="bar-top" style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:5px"><b>Enviados</b><span>3.240</span></div><div class="bar-track"><div class="bar-fill" style="width:100%;background:#3261AB"></div></div></div>' +
          '<div><div class="bar-top" style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:5px"><b>Entregues</b><span>3.136 · 96,8%</span></div><div class="bar-track"><div class="bar-fill" style="width:96.8%;background:#95C121"></div></div></div>' +
          '<div><div class="bar-top" style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:5px"><b>Confirmados</b><span>2.304 · 71%</span></div><div class="bar-track"><div class="bar-fill" style="width:71%;background:#22c55e"></div></div></div>' +
          '<div><div class="bar-top" style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:5px"><b>Falhas</b><span>104 · 3,2%</span></div><div class="bar-track"><div class="bar-fill" style="width:3.2%;background:#ef4444"></div></div></div>' +
          '</div>', { sub: 'Funil de lembretes no mês' }) +
        panel('Modelo de mensagem', '<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;font-size:.86rem;line-height:1.6">' +
          '<div style="display:flex;gap:8px;margin-bottom:10px"><span class="avatar" style="background:#22c55e;width:26px;height:26px;font-size:.62rem">PH</span>' +
          '<span style="font-weight:600;color:var(--navy)">PastorHub · Pastor</span></div>' +
          'Olá {{nome}}! Passando para lembrar do seu atendimento pastoral hoje às {{hora}} no {{local}}. Responda 1 para confirmar. Deus abençoe!' +
          '<div style="margin-top:12px;display:flex;justify-content:flex-end"><span style="background:#fff;border:1px solid #bbf7d0;border-radius:10px;padding:6px 10px;font-size:.82rem">1</span></div>' +
          '</div>' +
          '<div style="font-size:.8rem;color:var(--muted);margin-top:10px">Resposta "1" atualiza automaticamente o status do atendimento para <b>Confirmado</b> no app.</div>',
          { sub: 'Template principal aprovado pela Meta' }) +
      '</div>' +

      panel('Lembretes enviados', '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Membro</th><th>Quando</th><th>Status</th><th style="text-align:center">Resposta</th><th>Envio</th><th></th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>', { flush: true }) +

      panel('Templates do bot', '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Template</th><th>Canal</th><th style="text-align:center">Envios</th><th style="text-align:center">Ativo</th>' +
        '</tr></thead><tbody>' + templates.map((t) =>
        '<tr><td><b style="color:var(--navy)">' + esc(t.nome) + '</b></td><td>' + esc(t.canal) + '</td>' +
        '<td style="text-align:center">' + t.envios.toLocaleString('pt-BR') + '</td>' +
        '<td style="text-align:center">' + switchBox(t.ativo, 'wa-' + t.nome) + '</td></tr>').join('') +
        '</tbody></table></div>', { flush: true, sub: 'Templates exigem aprovação prévia da Meta Business' });
  };

  window.AdminAPI.SESSOES_MEET = SESSOES_MEET;
})();
