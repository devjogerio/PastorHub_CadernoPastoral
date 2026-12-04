/* ============================================================
   Painel administrativo PastorHub
   Gestão de todos os módulos do projeto
   ============================================================ */
(function () {
  const $ = (s) => document.querySelector(s);
  const ic = (name, cls) => window.icon(name, cls);
  // Registro de ações (data-action="nome")
  const Actions = (window.Actions = window.Actions || {});

  const esc = window.escapeHtml;
  const DB = window.ADMIN_DB;

  const initials = (n) => String(n || 'P').split(' ').filter(Boolean).map((x) => x[0]).join('').toUpperCase().slice(0, 2);

  /* ================= SESSÃO DO PAINEL =================
     Não há contas fixas nem senhas no JavaScript. Com Supabase configurado,
     a sessão vem do Supabase Auth e o papel é lido de public.profiles sob RLS.
     Sem Supabase, o acesso é explicitamente rotulado como demonstração. */
  const SECOES_ADMIN = ['investimento', 'planos', 'usuarios', 'integracoes', 'configuracoes'];
  const sessao = { conta: null, perfil: null };

  /* true quando há Supabase configurado (js/config.js): auth real; senão, modo demo */
  function authReal() {
    return !!(window.PastorAuth && PastorAuth.configurado());
  }

  /* Lê o papel do usuário na tabela profiles (fonte confiável, protegida por RLS).
     Qualquer falha resulta em 'usuario' — nunca concede admin por omissão. */
  async function papelDoServidor(usuario) {
    try {
      const cliente = await PastorAuth.carregarCliente();
      if (!cliente || !usuario || !usuario.id) return 'usuario';
      const r = await cliente.from('profiles').select('role').eq('id', usuario.id).maybeSingle();
      if (r.error || !r.data) return 'usuario';
      return r.data.role === 'admin' ? 'admin' : 'usuario';
    } catch (e) {
      return 'usuario';
    }
  }

  /* Monta a "conta" do painel a partir da sessão real do Supabase.
     O papel NUNCA vem de user_metadata (editável pelo próprio usuário). */
  async function contaDaSessao(session) {
    const u = session && session.user;
    if (!u) return null;
    const meta = u.user_metadata || {};
    return {
      email: u.email,
      nome: meta.nome || meta.full_name || (u.email ? u.email.split('@')[0] : 'Usuário'),
      papel: await papelDoServidor(u),
      origem: 'supabase',
      desde: (u.created_at || '').slice(0, 10),
    };
  }

  /* Login real no painel: exige sessão Supabase com papel admin em profiles.role */
  async function loginRealPainel(email, senha) {
    const r = await PastorAuth.entrar(email, senha);
    if (!r.ok) { toast(r.erro, 'err'); return; }
    const conta = await contaDaSessao(r.session);
    if (!conta || conta.papel !== 'admin') {
      await PastorAuth.sair();
      toast('Credenciais inválidas ou conta sem permissão de administrador.', 'err');
      return;
    }
    realizarLogin(conta);
  }

  /* Falha fechada: sem sessão ou sem papel admin, nenhuma seção administrativa. */
  const ehAdmin = () => !!sessao.conta && sessao.conta.papel === 'admin';
  function secoesPermitidas() {
    if (ehAdmin()) return SECTIONS;
    return SECTIONS.filter((s) => s.group || s.action || SECOES_ADMIN.indexOf(s.id) === -1);
  }

  /* ================= PERFIL DO USUÁRIO LOGADO ================= */
  const PERFIS_KEY = 'pastorhub_admin_perfis';
  const PERFIL_PADRAO = {
    telefone: '', igreja: '', cargo: '', cidade: '', bio: '', avatar: '',
    notifEmail: true, notifResumo: true, notifPush: false,
  };

  // Avatares por padrão por tipo de conta (para quando não hava foto personalizada)
  const AVATARS_PADRAO = {
    admin: 'https://ui-avatars.com/api/?name=Admin+PastorHub&color=fff&background=002645',
    comum: 'https://ui-avatars.com/api/?name=Usuario&color=fff&background=3261AB',
    google: 'https://ui-avatars.com/api/?name=Google&color=fff&background=4285F4',
  };

  function perfisSalvos() {
    try {
      const mapa = JSON.parse(localStorage.getItem(PERFIS_KEY));
      return mapa && typeof mapa === 'object' ? mapa : {};
    } catch (e) {
      return {};
    }
  }

  function perfilDe(conta) {
    const salvo = perfisSalvos()[conta.email] || {};
    const avatarDefault = AVATARS_PADRAO[conta.papel] || AVATARS_PADRAO.comum;
    return Object.assign({}, PERFIL_PADRAO, salvo, {
      nome: salvo.nome || conta.nome,
      email: conta.email,
      papel: conta.papel,
      origem: conta.origem || 'email',
      desde: conta.desde || null,
      // Usa avatar padrão pelo papel se não houver um personalizado salvo
      avatar: salvo.avatar || (conta.avatar || avatarDefault),
    });
  }

  function salvarPerfil(dados) {
    if (!sessao.conta) return false;
    const mapa = perfisSalvos();
    mapa[sessao.conta.email] = Object.assign({}, mapa[sessao.conta.email] || {}, dados);
    try {
      localStorage.setItem(PERFIS_KEY, JSON.stringify(mapa));
    } catch (e) {
      toast('Armazenamento local cheio — o perfil não foi salvo', 'err');
      return false;
    }
    sessao.perfil = perfilDe(sessao.conta);
    aplicarSessao(sessao.conta);
    return true;
  }

  function aplicarSessao(conta, perfil) {
    const foot = document.querySelector('.aside-foot');
    if (!foot) return;
    const p = perfil || sessao.perfil || perfilDe(conta);
    const info = foot.querySelector('.aside-foot-info');
    const av = foot.querySelector('.avatar');
    if (av) {
      av.innerHTML = p.avatar
        ? '<img src="' + esc(p.avatar) + '" alt="Foto de perfil">'
        : esc(initials(p.nome));
    }
    if (!info) return;
    const b = info.querySelector('b');
    const sp = info.querySelector('span');
    if (b) b.textContent = p.nome;
    if (sp) sp.textContent = conta.origem === 'google' ? 'Conta Google · ' + conta.email : conta.email;
  }

  function dataBr(iso) {
    if (!iso) return '—';
    const d = new Date(iso.length <= 10 ? iso + 'T12:00:00' : iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  /* ================= ESTADO ================= */
  const USUARIOS_KEY = 'pastorhub_admin_usuarios';

  function carregarUsuarios() {
    try {
      const salvos = JSON.parse(localStorage.getItem(USUARIOS_KEY));
      if (Array.isArray(salvos)) return salvos;
    } catch (e) {}
    return DB.usuarios.map((u) => ({ ...u }));
  }

  function salvarUsuarios(lista) {
    try {
      localStorage.setItem(USUARIOS_KEY, JSON.stringify(lista));
    } catch (e) {
      toast('Não foi possível salvar: armazenamento local cheio', 'err');
    }
  }
  const state = {
    section: 'overview',
    userQuery: '',
    userFilter: 'todos',
    contentQuery: '',
    contentFilter: 'todos',
    eventFilter: 'todos',
    flags: DB.flags.map((f) => ({ ...f })),
    users: carregarUsuarios(),
    eventos: carregarLista('pastorhub_admin_eventos', DB.eventos),
    atendimentos: carregarLista('pastorhub_admin_atendimentos', DB.atendimentos),
    palestras: carregarLista('pastorhub_admin_palestras', DB.palestras),
    videos: carregarLista('pastorhub_admin_videos', DB.videos),
    categorias: carregarLista('pastorhub_admin_categorias', ['Aconselhamento', 'Família', 'Jovens', 'Espiritualidade', 'Liderança', 'Oração']),
    content: DB.conteudo.map((c) => ({ ...c })),
    integrations: DB.integracoes.map((i) => ({ ...i })),
    templates: DB.templates.map((t) => ({ ...t })),
  };

  const SECTIONS = [
    { id: 'overview', label: 'Visão geral', icon: 'chart' },
    { id: 'investimento', label: 'Investimento & Financeiro', icon: 'card' },
    { id: 'usuarios', label: 'Usuários', icon: 'users', count: () => state.users.length },
    { id: 'planos', label: 'Planos & Assinaturas', icon: 'card' },
    { id: 'conteudo', label: 'Conteúdo (Sermões)', icon: 'book-open', count: () => state.content.length },
    { id: 'meetai', label: 'Conselho (Meet AI)', icon: 'video' },
    { id: 'whatsapp', label: 'WhatsApp', icon: 'message' },
    { id: 'agenda', label: 'Agenda & Atendimentos', icon: 'calendar' },
    { id: 'recursos', label: 'Recursos pastorais', icon: 'library' },
    { id: 'biblioteca', label: 'Biblioteca Digital', icon: 'library' },
    { id: 'notificacoes', label: 'Notificações', icon: 'bell' },
    { id: 'integracoes', label: 'Integrações', icon: 'zap' },
    { id: 'rag', label: 'Base de conhecimento (RAG)', icon: 'database' },
    { id: 'versiculos', label: 'Versículos diários', icon: 'book' },
    { id: 'configuracoes', label: 'Configurações', icon: 'settings' },
    { group: 'Minha conta' },
    { id: 'perfil', label: 'Meu perfil', icon: 'user' },
    { id: 'perfil-config', label: 'Configurações do perfil', icon: 'settings' },
    { id: 'sair', label: 'Sair do painel', icon: 'log-out', action: 'sair' },
  ];

  const TITLES = {
    overview: 'Visão geral',
    investimento: 'Investimento, unit economics e previsão',
    usuarios: 'Gestão de usuários',
    planos: 'Planos, assinaturas e faturamento',
    conteudo: 'Gestão de conteúdo',
    meetai: 'Conselho — Aconselhamento com IA',
    whatsapp: 'Lembretes e integração WhatsApp',
    agenda: 'Agenda e atendimentos',
    recursos: 'Recursos pastorais',
    biblioteca: 'Biblioteca Digital · Acervo, importar/exportar e compras/aluguel',
    notificacoes: 'Central de notificações',
    integracoes: 'Integrações e chaves de API',
    rag: 'Base de conhecimento e agentes (RAG)',
    versiculos: 'Versículos diários',
    configuracoes: 'Configurações da plataforma',
    perfil: 'Meu perfil',
    'perfil-config': 'Configurações do perfil',
  };

  /* ================= UI HELPERS ================= */
  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast-admin' + (type ? ' ' + type : '');
    el.textContent = msg;
    $('#admin-toasts').appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  /* ---------- Download de arquivos ---------- */
  function adminDownload(conteudo, nomeArquivo, mime) {
    try {
      const blob = new Blob([conteudo], { type: (mime || 'text/plain') + ';charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nomeArquivo;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      return true;
    } catch (e) {
      toast('Erro ao gerar o arquivo', 'err');
      return false;
    }
  }
  window.adminDownload = adminDownload;

  function modal({ title, body, confirmLabel, onSave, wide }) {    const root = $('#admin-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop" data-close="1">' +
        '<div class="modal"' + (wide ? ' style="width:min(820px,100%)"' : '') + '>' +
          '<div class="modal-head"><h3>' + esc(title) + '</h3>' +
            '<button class="icon-btn" data-close="1" aria-label="Fechar">' + ic('x') + '</button></div>' +
          '<div class="modal-body">' + body + '</div>' +
          '<div class="modal-foot">' +
            '<button class="btn btn-outline" data-close="1">Cancelar</button>' +
            '<button class="btn btn-primary" id="modal-save">' + esc(confirmLabel || 'Salvar') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    root.querySelectorAll('[data-close]').forEach((b) =>
      b.addEventListener('click', (e) => {
        // o backdrop só fecha quando o clique é nele mesmo; botões de fechar/cancelar fecham sempre
        if (!b.classList.contains('modal-backdrop') || e.target === b) root.innerHTML = '';
      })
    );
    $('#modal-save').addEventListener('click', () => {
      if (onSave && onSave(root) === false) return;
      root.innerHTML = '';
    });
    return root;
  }

  function confirmAction(title, message, onConfirm) {
    const root = modal({
      title,
      body: '<p style="color:var(--muted)">' + message + '</p>',
      confirmLabel: 'Confirmar',
    });
    root.querySelector('#modal-save').classList.replace('btn-primary', 'btn-danger');
    root.querySelector('#modal-save').addEventListener('click', () => {
      onConfirm();
      root.innerHTML = '';
    });
  }

  function kpi(label, value, delta, iconName, colorClass, good) {
    return '<div class="kpi">' +
      '<div class="kpi-top"><span class="kpi-label">' + esc(label) + '</span>' +
        '<span class="kpi-icon ' + colorClass + '">' + ic(iconName) + '</span></div>' +
      '<div class="kpi-value">' + value + '</div>' +
      '<div class="kpi-delta ' + (good === false ? 'down' : good === 'flat' ? 'flat' : 'up') + '">' + delta + '</div>' +
    '</div>';
  }

  function panel(title, body, opts) {
    opts = opts || {};
    return '<section class="panel' + (opts.class ? ' ' + opts.class : '') + '">' +
      (title
        ? '<div class="panel-head"><div><h3>' + esc(title) + '</h3>' +
          (opts.sub ? '<div class="sub">' + esc(opts.sub) + '</div>' : '') + '</div>' +
          (opts.action || '') + '</div>'
        : '') +
      '<div class="panel-body' + (opts.flush ? ' flush' : '') + '">' + body + '</div>' +
    '</section>';
  }

  /* ---------- Gráficos SVG ---------- */
  function areaChart(data) {
    const w = 720, h = 230, pad = { l: 44, r: 12, t: 16, b: 30 };
    const max = Math.max.apply(null, data.map((d) => d.v)) * 1.12;
    const min = Math.min.apply(null, data.map((d) => d.v)) * 0.82;
    const x = (i) => pad.l + (i * (w - pad.l - pad.r)) / (data.length - 1);
    const y = (v) => pad.t + (h - pad.t - pad.b) * (1 - (v - min) / (max - min));
    const line = data.map((d, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(d.v).toFixed(1)).join(' ');
    const area = line + ' L' + x(data.length - 1).toFixed(1) + ' ' + (h - pad.b) + ' L' + x(0).toFixed(1) + ' ' + (h - pad.b) + ' Z';
    const grid = [0, 0.25, 0.5, 0.75, 1].map((p) => {
      const yy = pad.t + (h - pad.t - pad.b) * p;
      const val = Math.round(max - (max - min) * p);
      return '<line x1="' + pad.l + '" y1="' + yy + '" x2="' + (w - pad.r) + '" y2="' + yy + '" stroke="#eef2f7" stroke-width="1"/>' +
        '<text x="' + (pad.l - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + val + '</text>';
    }).join('');
    const pts = data.map((d, i) =>
      '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(d.v).toFixed(1) + '" r="3.5" fill="#fff" stroke="#95C121" stroke-width="2"/>').join('');
    const labels = data.map((d, i) =>
      '<text x="' + x(i).toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="11" fill="#94a3b8">' + d.m + '</text>').join('');
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#95C121" stop-opacity=".38"/><stop offset="100%" stop-color="#95C121" stop-opacity="0"/>' +
      '</linearGradient></defs>' + grid +
      '<path d="' + area + '" fill="url(#ag)"/>' +
      '<path d="' + line + '" fill="none" stroke="#95C121" stroke-width="2.5" stroke-linejoin="round"/>' +
      pts + labels + '</svg>';
  }

  function donutChart(segments, centerLabel, centerValue) {
    const size = 190, r = 70, cx = size / 2, cy = size / 2, circ = 2 * Math.PI * r;
    let offset = 0;
    const parts = segments.map((s) => {
      const len = (s.v / 100) * circ;
      const el = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + s.cor + '" stroke-width="26" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + (circ - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      offset += len;
      return el;
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + size + ' ' + size + '" style="max-width:200px">' +
      parts +
      '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" font-size="26" font-weight="700" fill="#002645">' + centerValue + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 18) + '" text-anchor="middle" font-size="11" fill="#64748b">' + esc(centerLabel) + '</text>' +
      '</svg>';
  }

  function barChart(items) {
    const w = 460, h = 200, pad = { l: 96, r: 16, t: 12, b: 24 };
    const max = Math.max.apply(null, items.map((i) => i.v));
    const bw = (w - pad.l - pad.r) / items.length;
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '">' +
      items.map((it, i) => {
        const bh = ((h - pad.t - pad.b) * it.v) / max;
        const x = pad.l + i * bw + bw * 0.18;
        const y = h - pad.b - bh;
        return '<text x="' + (pad.l - 10) + '" y="' + (y + bh / 2 + 4) + '" text-anchor="end" font-size="11" fill="#475569">' + esc(it.label) + '</text>' +
          '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="5" fill="' + it.cor + '"/>' +
          '<text x="' + (x + bw * 0.32).toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle" font-size="11" fill="#475569">' + it.v + '%</text>';
      }).join('') +
      '<line x1="' + pad.l + '" y1="' + (h - pad.b) + '" x2="' + (w - pad.r) + '" y2="' + (h - pad.b) + '" stroke="#e5eaf0"/>' +
      '</svg>';
  }

  function barList(items, cor) {
    const max = Math.max.apply(null, items.map((i) => i.v));
    return '<div class="bar-list">' + items.map((i) =>
      '<div class="bar-item"><div class="bar-top"><b>' + esc(i.label) + '</b><span>' + i.v + (i.suffix || '') + '</span></div>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + ((i.v / max) * 100).toFixed(1) + '%;background:' + (i.cor || cor || '#95C121') + '"></div></div></div>'
    ).join('') + '</div>';
  }

  function statusTag(status) {
    const map = {
      'Ativo': 'tag-green', 'Publicado': 'tag-green', 'Confirmado': 'tag-green', 'Conectado': 'tag-green', 'Ativa': 'tag-green', 'Enviada': 'tag-green',
      'Suspenso': 'tag-red', 'Oculto': 'tag-red', 'Falha': 'tag-red', 'Erro': 'tag-red', 'Inativa': 'tag-red', 'Bloqueado': 'tag-red', 'Bloqueada': 'tag-red',
      'Em análise': 'tag-amber', 'Em revisão': 'tag-amber', 'Pendente': 'tag-amber', 'Rascunho': 'tag-amber', 'Desconectado': 'tag-gray', 'Inativo': 'tag-gray', 'Inativa ': 'tag-gray', 'Aberta': 'tag-amber',
      'Premium': 'tag-lime', 'Igreja': 'tag-purple', 'Offline': 'tag-gray',
    };
    return '<span class="tag ' + (map[status] || 'tag-gray') + '">' + esc(status) + '</span>';
  }

  function switchBox(on, name) {
    return '<label class="switch"><input type="checkbox" data-flag="' + esc(name || '') + '"' + (on ? ' checked' : '') + '><span class="track"></span><span class="thumb"></span></label>';
  }

  /* ================= SEÇÕES ================= */
  const VIEWS = {};

  /* ---------- Visão geral ---------- */
  VIEWS.overview = function () {
    const k = DB.kpis;
    const feed = DB.logs.slice(0, 6).map((l) => {
      const cor = l.tipo === 'erro' ? 'b-red' : l.tipo === 'aviso' ? 'b-amber' : 'b-lime';
      const ico = l.tipo === 'erro' ? 'alert-circle' : l.tipo === 'aviso' ? 'alert-circle' : 'check-circle';
      return '<div class="feed-item"><span class="feed-dot ' + cor + '">' + ic(ico) + '</span>' +
        '<div><div class="feed-text"><b>' + esc(l.usuario) + '</b> — ' + esc(l.acao) + '</div>' +
        '<div class="feed-time">' + esc(l.alvo) + ' · ' + esc(l.hora) + '</div></div></div>';
    }).join('');

    return '<div class="kpi-grid">' +
      kpi('Usuários ativos', k.usuarios.toLocaleString('pt-BR'), k.usuariosDelta + ' este mês', 'users', 'b-navy') +
      kpi('Sermões criados', k.sermoes.toLocaleString('pt-BR'), k.sermoesDelta + ' este mês', 'book-open', 'b-lime') +
      kpi('Atendimentos', k.atendimentos.toLocaleString('pt-BR'), k.atendimentosDelta + ' este mês', 'message', 'b-blue') +
      kpi('Receita recorrente', 'R$ ' + k.receita.toLocaleString('pt-BR'), k.receitaDelta + ' vs. mês anterior', 'card', 'b-amber') +
      kpi('Retenção 30 dias', k.retention + '%', k.retentionDelta, 'activity', 'b-purple') +
      '</div>' +

      '<div class="grid-2">' +
        panel('Usuários ativos (últimos 12 meses)', areaChart(DB.ativosMensais), {
          sub: 'Total de contas com atividade no período',
          action: '<span class="tag tag-green">+12,1% no ano</span>',
        }) +
        panel('Distribuição por plataforma', donutChart(DB.dispositivos, 'acessos', '100%') +
          '<div class="chart-legend">' + DB.dispositivos.map((d) =>
            '<span><i class="legend-dot" style="background:' + d.cor + '"></i>' + esc(d.label) + ' · ' + d.v + '%</span>').join('') + '</div>',
          { sub: 'Base de usuários por plataforma' }) +
      '</div>' +

      '<div class="grid-2-even">' +
        panel('Sermões por tipo', barChart(DB.sermoesPorTipo), { sub: 'Distribuição dos 38 mil sermões criados' }) +
        panel('Módulos mais utilizados', barList(DB.modulosUso, '#3261AB'), { sub: '% de usuários ativos por módulo' }) +
      '</div>' +

      '<div class="grid-2">' +
        panel('Atividade recente', '<div class="feed">' + feed + '</div>', { flush: true, sub: 'Auditoria das últimas ações' }) +
        panel('Status dos serviços', [
          { n: 'API REST (Supabase)', s: 'Operacional', d: '99,98% uptime · 82ms' },
          { n: 'Banco de dados', s: 'Operacional', d: 'PostgreSQL 15 · RLS ativo' },
          { n: 'Edge Functions (IA)', s: 'Parcial', d: '1 função inativa: send-notification' },
          { n: 'PWA / Service Worker', s: 'Operacional', d: 'Cache estratégico ativo' },
          { n: 'Armazenamento local', s: 'Operacional', d: 'Sincronização offline-first' },
        ].map((x) =>
          '<div class="setting-row"><div><b>' + esc(x.n) + '</b><span>' + esc(x.d) + '</span></div>' +
          '<span class="tag ' + (x.s === 'Operacional' ? 'tag-green' : 'tag-amber') + '">' + x.s + '</span></div>').join(''),
          { sub: 'Saúde dos componentes do projeto' }) +
      '</div>';
  };

  /* ---------- Usuários ---------- */
  VIEWS.usuarios = function () {
    const q = state.userQuery.toLowerCase();
    let lista = state.users.filter((u) =>
      (u.nome + ' ' + u.email + ' ' + u.igreja).toLowerCase().includes(q));
    if (state.userFilter !== 'todos') lista = lista.filter((u) => u.status === state.userFilter);

    const rows = lista.map((u) =>
      '<tr>' +
        '<td><div class="cell-user">' +
          (u.avatar
            ? '<span class="avatar avatar-img"><img src="' + u.avatar + '" alt="Foto de ' + esc(u.nome) + '"></span>'
            : '<span class="avatar" style="background:' + u.cor + '">' + initials(u.nome) + '</span>') +
          '<div><b>' + esc(u.nome) + '</b><span>' + esc(u.email) + '</span></div></div></td>' +
        '<td>' + esc(u.igreja) + '<div style="font-size:.76rem;color:var(--muted)">' + esc(u.cidade) + '</div></td>' +
        '<td>' + statusTag(u.plano) + '</td>' +
        '<td style="text-align:center">' + u.sermoes + '</td>' +
        '<td style="text-align:center">' + u.atendimentos + '</td>' +
        '<td>' + statusTag(u.status) + '</td>' +
        '<td style="font-size:.8rem;color:var(--muted)">' + esc(u.acesso) + '</td>' +
        '<td><div class="row-actions">' +
          '<button class="btn btn-outline btn-sm" data-action="edit-user" data-id="' + esc(u.email) + '">' + ic('edit') + 'Editar</button>' +
          '<button class="icon-btn" data-action="toggle-user" data-id="' + esc(u.email) + '" title="Suspender/reativar">' + ic('lock') + '</button>' +
          '<button class="icon-btn danger" data-action="del-user" data-id="' + esc(u.email) + '" title="Excluir">' + ic('trash-2') + '</button>' +
        '</div></td>' +
      '</tr>').join('');

    return '<div class="kpi-grid">' +
      kpi('Total de usuários', state.users.length, '+18 no mês', 'users', 'b-navy') +
      kpi('Ativos', state.users.filter((u) => u.status === 'Ativo').length, '92% da base', 'user-check', 'b-lime') +
      kpi('Plano Premium', state.users.filter((u) => u.plano === 'Premium').length, 'conversão 41%', 'card', 'b-amber') +
      kpi('Plano Igreja', state.users.filter((u) => u.plano === 'Igreja').length, 'multi-usuário', 'layers', 'b-purple') +
      '</div>' +

      panel(null,
        '<div class="toolbar">' +
          '<div class="filter-input">' + ic('search') + '<input id="user-q" placeholder="Buscar por nome, e-mail ou igreja..." value="' + esc(state.userQuery) + '"></div>' +
          '<div class="segmented">' +
            ['todos', 'Ativo', 'Em análise', 'Suspenso', 'Bloqueado', 'Inativo'].map((f) =>
              '<button class="' + (state.userFilter === f ? 'active' : '') + '" data-action="user-filter" data-filter="' + f + '">' + f + '</button>').join('') +
          '</div>' +
          '<div class="grow"></div>' +
          '<button class="btn btn-outline btn-sm" data-action="export-users">' + ic('download') + 'Exportar CSV</button>' +
          '<button class="btn btn-primary btn-sm" data-action="new-user">' + ic('plus') + 'Novo usuário</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Usuário</th><th>Igreja</th><th>Plano</th><th style="text-align:center">Sermões</th>' +
          '<th style="text-align:center">Atend.</th><th>Status</th><th>Último acesso</th><th></th>' +
        '</tr></thead><tbody>' + (lista.length ? rows :
          '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:30px">Nenhum usuário encontrado</td></tr>') +
        '</tbody></table></div>',
        { flush: true });
  };

  /* ---------- Conteúdo ---------- */
  VIEWS.conteudo = function () {
    const q = state.contentQuery.toLowerCase();
    let lista = state.content.filter((c) => (c.titulo + ' ' + c.autor + ' ' + c.tema).toLowerCase().includes(q));
    if (state.contentFilter !== 'todos') lista = lista.filter((c) => c.status === state.contentFilter);

    const rows = lista.map((c) =>
      '<tr>' +
        '<td><b style="color:var(--navy)">' + esc(c.titulo) + '</b>' +
          '<div style="font-size:.76rem;color:var(--muted)">' + esc(c.tema) + ' · ' + esc(c.publico) + '</div></td>' +
        '<td>' + esc(c.autor) + '</td>' +
        '<td>' + esc(c.tipo) + '</td>' +
        '<td>' + (c.ia ? '<span class="tag tag-purple">IA</span>' : '<span class="tag tag-gray">manual</span>') + '</td>' +
        '<td style="text-align:center">' + c.views.toLocaleString('pt-BR') + '</td>' +
        '<td>' + statusTag(c.status) + '</td>' +
        '<td style="font-size:.8rem;color:var(--muted)">' + esc(c.data) + '</td>' +
        '<td><div class="row-actions">' +
          '<button class="icon-btn" data-action="toggle-content" data-id="' + esc(c.titulo) + '" title="Publicar/ocultar">' + ic('eye') + '</button>' +
          '<button class="icon-btn" data-action="edit-content" data-id="' + esc(c.titulo) + '" title="Editar">' + ic('edit') + '</button>' +
          '<button class="icon-btn danger" data-action="del-content" data-id="' + esc(c.titulo) + '" title="Excluir">' + ic('trash-2') + '</button>' +
        '</div></td>' +
      '</tr>').join('');

    return '<div class="kpi-grid">' +
      kpi('Sermões na plataforma', DB.kpis.sermoes.toLocaleString('pt-BR'), '+12,1% este mês', 'book-open', 'b-navy') +
      kpi('Gerados com IA', Math.round(DB.kpis.sermoes * 0.68).toLocaleString('pt-BR'), '68% do total', 'sparkles', 'b-purple') +
      kpi('Publicados', state.content.filter((c) => c.status === 'Publicado').length, 'de ' + state.content.length + ' no painel', 'check-circle', 'b-lime') +
      kpi('Aguardando revisão', state.content.filter((c) => c.status === 'Em revisão').length, 'fila de moderação', 'history', 'b-amber') +
      '</div>' +

      '<div class="grid-2-even">' +
        panel('Temas mais buscados', barList(DB.topTemas, '#002645'), { sub: 'Ranking de temas no Caderno do Pastor' }) +
        panel('Distribuição por tipo de sermão', donutChart(DB.sermoesPorTipo, 'sermões', '100%') +
          '<div class="chart-legend">' + DB.sermoesPorTipo.map((d) =>
            '<span><i class="legend-dot" style="background:' + d.cor + '"></i>' + esc(d.label) + ' · ' + d.v + '%</span>').join('') + '</div>',
          { sub: 'Preferências de formato dos pastureiros' }) +
      '</div>' +

      panel(null,
        '<div class="toolbar">' +
          '<div class="filter-input">' + ic('search') + '<input id="content-q" placeholder="Buscar sermão, autor ou tema..." value="' + esc(state.contentQuery) + '"></div>' +
          '<div class="segmented">' +
            ['todos', 'Publicado', 'Em revisão', 'Oculto'].map((f) =>
              '<button class="' + (state.contentFilter === f ? 'active' : '') + '" data-action="content-filter" data-filter="' + f + '">' + f + '</button>').join('') +
          '</div>' +
          '<div class="grow"></div>' +
          '<button class="btn btn-outline btn-sm" data-action="export-content">' + ic('download') + 'Exportar</button>' +
          '<button class="btn btn-primary btn-sm" data-action="new-content">' + ic('plus') + 'Novo sermão</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Sermão</th><th>Autor</th><th>Tipo</th><th>Origem</th><th style="text-align:center">Views</th>' +
          '<th>Status</th><th>Data</th><th></th>' +
        '</tr></thead><tbody>' + (lista.length ? rows :
          '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:30px">Nenhum sermão encontrado</td></tr>') +
        '</tbody></table></div>',
        { flush: true });
  };

  /* ---------- Listas editáveis (persistidas em localStorage) ---------- */
  function carregarLista(chave, semente) {
    try {
      const salva = JSON.parse(localStorage.getItem(chave));
      if (Array.isArray(salva)) return salva;
    } catch (e) {}
    return JSON.parse(JSON.stringify(semente));
  }

  function salvarListaLocal(chave, lista) {
    try {
      localStorage.setItem(chave, JSON.stringify(lista));
    } catch (e) {
      toast('Armazenamento local cheio — alteração não salva', 'err');
    }
  }

  function persistirEstado() {
    salvarUsuarios(state.users);
    salvarListaLocal('pastorhub_admin_eventos', state.eventos);
    salvarListaLocal('pastorhub_admin_atendimentos', state.atendimentos);
    salvarListaLocal('pastorhub_admin_palestras', state.palestras);
    salvarListaLocal('pastorhub_admin_videos', state.videos);
    salvarListaLocal('pastorhub_admin_categorias', state.categorias);
  }

  /* ---------- Campos de formulário ---------- */
  function fCampo(rotulo, html) {
    return '<div class="field"><label>' + esc(rotulo) + '</label>' + html + '</div>';
  }

  function fTexto(id, valor, extra) {
    return '<input id="' + id + '" type="text" value="' + esc(valor == null ? '' : valor) + '"' + (extra || '') + '>';
  }

  function fSelect(id, opcoes, atual) {
    return '<select id="' + id + '">' + opcoes.map((o) =>
      '<option' + (o === atual ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
  }

  function fLinha() {
    return '<div class="field-row">' + Array.prototype.slice.call(arguments).join('') + '</div>';
  }

  function semLinhas(colunas, msg) {
    return '<tr><td colspan="' + colunas + '" style="text-align:center;color:var(--muted);padding:26px">' + esc(msg) + '</td></tr>';
  }

  function toolbarPanel(titulo, extra) {
    return '<div class="toolbar"><span class="item-meta" style="font-weight:600;color:var(--navy)">' + esc(titulo) + '</span>' +
      '<div class="grow"></div>' + (extra || '') + '</div>';
  }

  /* ---------- Exportação: CSV e PDF ---------- */
  function exportarCSV(nomeBase, cab, linhas) {
    const csv = [cab].concat(linhas).map((l) =>
      l.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\n');
    adminDownload('\uFEFF' + csv, nomeBase + '.csv', 'text/csv');
  }

  function tabelaHTML(cab, linhas) {
    return '<table><thead><tr>' + cab.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
      linhas.map((l) => '<tr>' + l.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  }

  function abrirPDF(titulo, subtitulo, corpoHtml) {
    const css = 'body{font-family:"Segoe UI",Arial,sans-serif;color:#1a2433;margin:0;padding:24px;font-size:11pt}' +
      '.head{border-bottom:3px solid #95C121;padding-bottom:10px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;gap:12px}' +
      '.brand{color:#002645;font-weight:700;font-size:12pt}' +
      'h1{color:#002645;font-size:18pt;margin:2px 0 0}' +
      '.sub{color:#5b6775;font-size:9.5pt}' +
      'table{width:100%;border-collapse:collapse;font-size:9.5pt;margin-top:8px}' +
      'th{background:#002645;color:#fff;text-align:left;padding:7px 9px;font-size:8.5pt;text-transform:uppercase;letter-spacing:.04em}' +
      'td{padding:7px 9px;border-bottom:1px solid #e2e8f0;vertical-align:top}' +
      'tr:nth-child(even) td{background:#f5f8fb}' +
      '.bloco{margin:14px 0}.bloco h2{color:#3261AB;font-size:12pt;margin:0 0 6px}' +
      'p{line-height:1.55;margin:4px 0;text-align:justify}' +
      'footer{margin-top:24px;border-top:1px solid #e2e8f0;padding-top:8px;font-size:8.5pt;color:#5b6775;text-align:center}' +
      '@page{size:A4;margin:14mm}';
    const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>' + esc(titulo) +
      '</title><style>' + css + '</style></head><body>' +
      '<div class="head"><div><div class="brand">PastorHub · Painel administrativo</div><h1>' + esc(titulo) +
      '</h1><div class="sub">' + esc(subtitulo) + '</div></div><div class="sub">Emitido em ' +
      new Date().toLocaleDateString('pt-BR') + '</div></div>' + (window.sanitizeHtml ? window.sanitizeHtml(corpoHtml) : esc(corpoHtml)) +
      '<footer>Documento gerado pelo PastorHub · uso restrito à administração</footer>' +
      '</body></html>';
    const win = window.openPrintWindow(html);
    if (!win) {
      toast('Permita pop-ups deste site para exportar em PDF', 'err');
      return false;
    }
    return true;
  }

  /* =========================================================
     Views
     ========================================================= */


  /* ================= MINHA CONTA ================= */
  function avatarPerfil(p, extra) {
    return '<span class="perfil-avatar' + (extra ? ' ' + extra : '') + (p.avatar ? ' avatar-img' : '') + '">' +
      (p.avatar
        ? '<img src="' + esc(p.avatar) + '" alt="Foto de ' + esc(p.nome) + '">'
        : esc(initials(p.nome))) +
    '</span>';
  }

  function dadoPerfil(icone, rotulo, valor) {
    const vazio = !valor;
    return '<div class="perfil-dado">' + ic(icone) +
      '<div><b>' + esc(rotulo) + '</b>' +
      '<span' + (vazio ? ' class="perfil-vazio"' : '') + '>' + esc(vazio ? 'Não informado' : valor) + '</span></div>' +
    '</div>';
  }

  function switchPerfil(id, ativo) {
    return '<span class="switch"><input type="checkbox" id="' + id + '"' + (ativo ? ' checked' : '') + '>' +
      '<span class="track"></span><span class="thumb"></span></span>';
  }

  VIEWS.perfil = function () {
    const p = sessao.perfil || perfilDe(sessao.conta);
    const papel = p.papel === 'admin' ? 'Administrador' : 'Usuário comum';
    const origem = p.origem === 'google' ? 'Conta Google' : 'E-mail e senha';

    return '<div class="perfil-hero">' +
        avatarPerfil(p, 'perfil-avatar-lg') +
        '<div class="perfil-hero-info">' +
          '<h2>' + esc(p.nome) + '</h2>' +
          '<p>' + esc(p.email) + '</p>' +
          '<div class="perfil-badges">' +
            '<span class="tag ' + (p.papel === 'admin' ? 'tag-green' : 'tag-gray') + '">' + ic('shield') + ' ' + esc(papel) + '</span>' +
            '<span class="tag tag-gray">' + esc(origem) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="perfil-hero-acoes">' +
          '<button class="btn btn-primary btn-sm" data-section="perfil-config" type="button">' + ic('edit') + 'Editar perfil</button>' +
          '<button class="btn btn-danger btn-sm" data-action="sair" type="button">' + ic('log-out') + 'Sair do painel</button>' +
        '</div>' +
      '</div>' +

      '<div class="grid-2-even">' +
        panel('Dados do perfil', '<div class="perfil-dados">' +
          dadoPerfil('mail', 'E-mail de acesso', p.email) +
          dadoPerfil('phone', 'Telefone / WhatsApp', p.telefone) +
          dadoPerfil('home', 'Igreja', p.igreja) +
          dadoPerfil('user', 'Cargo na igreja', p.cargo) +
          dadoPerfil('map-pin', 'Cidade', p.cidade) +
          dadoPerfil('calendar', 'Membro desde', dataBr(p.desde)) +
        '</div>', { sub: 'Informações exibidas para a equipe da plataforma' }) +

        panel('Sobre esta sessão',
          '<div class="setting-row"><div><b>Papel na plataforma</b><span>' + esc(papel) + '</span></div>' +
            '<span class="tag ' + (p.papel === 'admin' ? 'tag-green' : 'tag-gray') + '">' + (p.papel === 'admin' ? 'Admin' : 'Usuário') + '</span></div>' +
          '<div class="setting-row"><div><b>Forma de acesso</b><span>' + esc(origem) + '</span></div>' +
            '<span class="tag tag-gray">' + (p.origem === 'google' ? 'Google' : 'E-mail') + '</span></div>' +
          '<div class="setting-row"><div><b>Último acesso</b><span>Sessão atual neste dispositivo</span></div>' +
            '<span class="tag tag-green">Agora</span></div>',
          { sub: 'Conta autenticada neste dispositivo' }) +
      '</div>' +

      panel('Sobre mim', '<p class="perfil-bio">' +
        esc(p.bio || 'Conte um pouco sobre o seu ministério. Essa descrição aparece no seu perfil e pode ser editada a qualquer momento.') +
        '</p>', { sub: 'Biografia do perfil' }) +

      panel('Segurança e encerramento', '<div class="perfil-acoes-form" style="margin-top:0">' +
        '<button class="btn btn-outline" data-section="perfil-config" type="button">' + ic('settings') + 'Configurações do perfil</button>' +
        '<button class="btn btn-danger" data-action="sair" type="button">' + ic('log-out') + 'Sair do painel</button>' +
      '</div>', { sub: 'Encerrar a sessão volta para a tela de login' });
  };

  VIEWS['perfil-config'] = function () {
    const p = sessao.perfil || perfilDe(sessao.conta);
    return '<div class="grid-2">' +
        panel('Dados pessoais',
          '<div class="field-row">' +
            '<div class="field"><label for="perfil-nome">Nome completo</label>' +
              '<input id="perfil-nome" type="text" value="' + esc(p.nome) + '" placeholder="Seu nome"></div>' +
            '<div class="field"><label for="perfil-email">E-mail de acesso</label>' +
              '<input id="perfil-email" type="email" value="' + esc(p.email) + '" disabled></div>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field"><label for="perfil-tel">Telefone / WhatsApp</label>' +
              '<input id="perfil-tel" type="tel" value="' + esc(p.telefone) + '" placeholder="(00) 00000-0000"></div>' +
            '<div class="field"><label for="perfil-cidade">Cidade</label>' +
              '<input id="perfil-cidade" type="text" value="' + esc(p.cidade) + '" placeholder="Cidade / UF"></div>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field"><label for="perfil-igreja">Igreja</label>' +
              '<input id="perfil-igreja" type="text" value="' + esc(p.igreja) + '" placeholder="Nome da igreja"></div>' +
            '<div class="field"><label for="perfil-cargo">Cargo na igreja</label>' +
              '<input id="perfil-cargo" type="text" value="' + esc(p.cargo) + '" placeholder="Pastor titular, auxiliar..."></div>' +
          '</div>' +
          '<div class="field"><label for="perfil-bio">Sobre mim</label>' +
            '<textarea id="perfil-bio" rows="4" placeholder="Conte um pouco sobre o seu ministério...">' + esc(p.bio) + '</textarea></div>' +
          '<div class="perfil-acoes-form">' +
            '<button class="btn btn-primary" data-action="salvar-perfil-admin" type="button">' + ic('save') + 'Salvar alterações</button>' +
            '<button class="btn btn-outline" data-section="perfil" type="button">Cancelar</button>' +
          '</div>',
          { sub: 'O e-mail de acesso é gerenciado pela plataforma' }) +

        panel('Foto de perfil',
          '<div class="perfil-foto-box">' +
            '<span id="perfil-foto-preview">' + avatarPerfil(p, 'perfil-avatar-lg') + '</span>' +
            '<div class="field" style="width:100%"><label for="perfil-foto">Selecionar imagem</label>' +
              '<input id="perfil-foto" type="file" accept="image/png,image/jpeg,image/webp"></div>' +
            '<p class="perfil-dica">JPG, PNG ou WEBP. A imagem é recortada em formato quadrado e salva apenas neste dispositivo.</p>' +
            (p.avatar
              ? '<button class="btn btn-outline btn-sm" data-action="remover-foto-admin" type="button">' + ic('trash-2') + 'Remover foto</button>'
              : '') +
          '</div>',
          { sub: 'Sua foto aparece no menu lateral' }) +
      '</div>' +

      panel('Preferências de notificação', [
        { id: 'perfil-notif-email', n: 'Alertas por e-mail', v: 'Novos usuários, pagamentos e avisos da plataforma', on: p.notifEmail },
        { id: 'perfil-notif-resumo', n: 'Resumo semanal', v: 'Um e-mail por semana com os principais indicadores', on: p.notifResumo },
        { id: 'perfil-notif-push', n: 'Notificações no navegador', v: 'Avisos em tempo real neste dispositivo', on: p.notifPush },
      ].map((r) =>
        '<div class="setting-row"><div><b>' + esc(r.n) + '</b><span>' + esc(r.v) + '</span></div>' +
        switchPerfil(r.id, r.on) + '</div>').join(''),
        { sub: 'Escolha como deseja ser avisado' }) +

      panel('Segurança da conta',
        '<div class="setting-row"><div><b>Forma de acesso</b><span>' +
          (p.origem === 'google' ? 'Conta Google vinculada' : 'E-mail e senha cadastrados') +
        '</span></div><span class="tag tag-green">Ativa</span></div>' +
        '<div class="setting-row"><div><b>Encerrar sessão</b><span>Saia do painel e volte para a tela de login</span></div>' +
          '<button class="btn btn-danger btn-sm" data-action="sair" type="button">' + ic('log-out') + 'Sair do painel</button></div>',
        { sub: 'Proteja o acesso ao painel' });
  };

  /* ---------- Ações do perfil ---------- */
  function redimensionarImagem(file, lado) {
    return new Promise((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => {
        const img = new Image();
        img.onload = () => {
          const menor = Math.min(img.width, img.height);
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = lado;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, (img.width - menor) / 2, (img.height - menor) / 2, menor, menor, 0, 0, lado, lado);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => reject(new Error('imagem inválida'));
        img.src = leitor.result;
      };
      leitor.onerror = () => reject(new Error('falha ao ler o arquivo'));
      leitor.readAsDataURL(file);
    });
  }

  function ligarFormPerfil() {
    const input = document.getElementById('perfil-foto');
    if (!input) return;
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      redimensionarImagem(file, 320).then((url) => {
        if (!salvarPerfil({ avatar: url })) return;
        toast('Foto de perfil atualizada', 'ok');
        render();
      }).catch(() => toast('Não foi possível carregar a imagem', 'err'));
    });
  }

  Actions['salvar-perfil-admin'] = function () {
    const valor = (id, vazio) => {
      const el = document.getElementById(id);
      return el ? el.value.trim() : (vazio || '');
    };
    const nome = valor('perfil-nome');
    if (!nome) { toast('Informe o seu nome completo', 'err'); return; }
    const ok = salvarPerfil({
      nome,
      telefone: valor('perfil-tel'),
      igreja: valor('perfil-igreja'),
      cargo: valor('perfil-cargo'),
      cidade: valor('perfil-cidade'),
      bio: valor('perfil-bio'),
      notifEmail: document.getElementById('perfil-notif-email').checked,
      notifResumo: document.getElementById('perfil-notif-resumo').checked,
      notifPush: document.getElementById('perfil-notif-push').checked,
    });
    if (!ok) return;
    toast('Perfil atualizado com sucesso', 'ok');
    render();
  };

  Actions['remover-foto-admin'] = function () {
    if (!salvarPerfil({ avatar: '' })) return;
    toast('Foto removida — voltando às iniciais', 'ok');
    render();
  };

  async function sairDoPainel() {
    if (authReal()) await PastorAuth.sair();
    sessao.conta = null;
    sessao.perfil = null;
    state.section = 'overview';
    $('#admin-app').hidden = true;
    $('#admin-login').hidden = false;
    document.body.classList.remove('painel-ativo');
    const form = document.getElementById('login-form');
    if (form) form.reset();
    const foot = document.querySelector('.aside-foot-info');
    if (foot) {
      const b = foot.querySelector('b');
      const s = foot.querySelector('span');
      if (b) b.textContent = 'Sessão encerrada';
      if (s) s.textContent = '—';
    }
    const av = document.querySelector('.aside-foot .avatar');
    if (av) av.textContent = 'AD';
    toast('Sessão encerrada com segurança', 'ok');
    window.scrollTo(0, 0);
  }

  Actions['sair'] = function () {
    if (!sessao.conta) return;
    const p = sessao.perfil || perfilDe(sessao.conta);
    confirmAction('Sair do painel', 'Encerrar a sessão de <b>' + esc(p.nome) + '</b>? Você voltará para a tela de login.', sairDoPainel);
  };

  /* ================= RENDER ================= */
  function renderNav() {
    const html = secoesPermitidas().map((s) => {
      if (s.group) return '<div class="nav-label">' + esc(s.group) + '</div>';
      if (s.action) {
        return '<button class="nav-danger" data-action="' + esc(s.action) + '" type="button">' +
          ic(s.icon) + '<span>' + esc(s.label) + '</span></button>';
      }
      return '<button class="' + (state.section === s.id ? 'active' : '') + '" data-section="' + s.id + '">' +
        ic(s.icon) + '<span>' + esc(s.label) + '</span>' +
        (s.count ? '<span class="count">' + s.count() + '</span>' : '') + '</button>';
    }).join('');
    $('#admin-nav').innerHTML = html;

    /* barra inferior do painel no celular */
    const mnav = document.getElementById('mobile-nav');
    if (mnav) {
      const rapidas = ['overview', 'usuarios', 'planos', 'rag', 'versiculos'];
      mnav.innerHTML = secoesPermitidas().filter((s) => s.id && rapidas.includes(s.id)).map((s) =>
        '<button class="' + (state.section === s.id ? 'active' : '') + '" data-section="' + s.id + '" type="button">' +
          ic(s.icon) + '<span>' + esc(s.label.split(' ')[0].replace('&', '')) + '</span></button>').join('');
    }
  }

  function render() {
    persistirEstado();
    // Seção removida do menu ou sem permissão volta para a visão geral.
    if (!secoesPermitidas().some((s) => s.id === state.section)) state.section = 'overview';
    renderNav();
    const view = VIEWS[state.section] || VIEWS.overview;
    $('#page-title').textContent = TITLES[state.section] || 'Painel';
    $('#admin-content').innerHTML = view();
    if (state.section === 'perfil-config') ligarFormPerfil();
    $('#admin-aside').classList.remove('open');
    document.body.classList.remove('nav-open');
  }

  /* ================= EVENTOS ================= */
  document.addEventListener('click', (e) => {
    const secBtn = e.target.closest('[data-section]');
    if (secBtn) {
      state.section = secBtn.dataset.section;
      render();
      return;
    }

    const action = e.target.closest('[data-action]');
    if (!action) return;
    const a = action.dataset.action;

    /* --- usuários --- */
    if (a === 'user-filter') { state.userFilter = action.dataset.filter; render(); return; }
    if (a === 'toggle-user') {
      const u = state.users.find((x) => x.email === action.dataset.id);
      if (u) { u.status = u.status === 'Ativo' ? 'Suspenso' : 'Ativo'; toast(u.status === 'Ativo' ? 'Usuário reativado' : 'Usuário suspenso', u.status === 'Ativo' ? 'ok' : ''); render(); }
      return;
    }
    if (a === 'del-user') {
      const u = state.users.find((x) => x.email === action.dataset.id);
      confirmAction('Excluir usuário', 'Remover <b>' + esc(u.nome) + '</b> e todos os dados vinculados?', () => {
        state.users = state.users.filter((x) => x.email !== action.dataset.id);
        toast('Usuário excluído', 'ok'); render();
      });
      return;
    }
    if (a === 'edit-user' || a === 'new-user') {
      const u = a === 'edit-user' ? state.users.find((x) => x.email === action.dataset.id) : null;
      modal({
        title: u ? 'Editar usuário' : 'Novo usuário',
        confirmLabel: u ? 'Salvar alterações' : 'Criar usuário',
        body:
          '<div style="display:flex;align-items:flex-start;gap:16px;margin-bottom:18px">' +
            '<span class="avatar" id="user-avatar-preview" style="width:72px;height:72px;font-size:1.3rem;flex-shrink:0;' + (u ? 'background:' + u.cor : 'background:var(--navy)') + '">' +
              (u && u.avatar ? '<img src="' + u.avatar + '" alt="Foto">' : esc(u ? initials(u.nome) : 'NP')) + '</span>' +
            '<div style="flex:1">' +
              '<div class="field" style="margin-bottom:8px"><label>Foto de perfil</label>' +
                '<input id="user-foto" type="file" accept="image/*"></div>' +
              '<button class="btn btn-outline btn-sm" type="button" id="btn-remover-foto">' + ic('trash-2', 'icon-sm') + 'Remover foto</button>' +
            '</div>' +
          '</div>' +
          '<div class="field"><label>Nome completo</label><input id="f-nome" value="' + esc(u ? u.nome : '') + '" placeholder="Ex: Pastor Marcos Vieira"></div>' +
          '<div class="field-row">' +
            '<div class="field"><label>E-mail</label><input id="f-email" type="email" value="' + esc(u ? u.email : '') + '" placeholder="pastor@igreja.com"></div>' +
            '<div class="field"><label>Telefone / WhatsApp</label><input id="f-tel" value="' + esc(u ? u.telefone || '' : '') + '" placeholder="(00) 00000-0000"></div>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field"><label>Igreja</label><input id="f-igreja" value="' + esc(u ? u.igreja : '') + '"></div>' +
            '<div class="field"><label>Cidade</label><input id="f-cidade" value="' + esc(u ? u.cidade : '') + '"></div>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field"><label>Plano</label><select id="f-plano">' +
              ['Offline', 'Premium', 'Igreja'].map((p) => '<option' + (u && u.plano === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></div>' +
            '<div class="field"><label>Status</label><select id="f-status">' +
              ['Ativo', 'Em análise', 'Suspenso', 'Inativo'].map((p) => '<option' + (u && u.status === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></div>' +
          '</div>' +
          '<div class="field"><label>Uso da conta</label><input id="f-metricas" value="' + esc(u ? u.sermoes + ' sermões · ' + u.atendimentos + ' atendimentos' : '0 sermões · 0 atendimentos') + '" disabled></div>' +
          '<div class="field"><label>Observações internas</label><textarea id="f-notas" rows="3" placeholder="Anotações da equipe pastoral...">' + esc(u ? (u.notas || '') : '') + '</textarea></div>',
        onSave(root) {
          const nome = root.querySelector('#f-nome').value.trim();
          const email = root.querySelector('#f-email').value.trim();
          if (!nome || !email) { toast('Preencha nome e e-mail', 'err'); return false; }
          const previewImg = root.querySelector('#user-avatar-preview img');
          const dados = {
            nome, email,
            igreja: root.querySelector('#f-igreja').value,
            cidade: root.querySelector('#f-cidade').value,
            plano: root.querySelector('#f-plano').value,
            status: root.querySelector('#f-status').value,
            telefone: root.querySelector('#f-tel').value,
            notas: root.querySelector('#f-notas').value,
            avatar: previewImg ? previewImg.src : (u && u.avatar ? u.avatar : ''),
          };
          if (u) {
            Object.assign(u, dados);
            toast('Usuário atualizado', 'ok');
          } else {
            state.users.unshift({
              ...dados, sermoes: 0, atendimentos: 0, acesso: 'Nunca', cor: '#3261AB',
            });
            toast('Usuário criado', 'ok');
          }
          render();
        },
      });

      // upload da foto com pré-visualização
      const input = document.getElementById('user-foto');
      const preview = document.getElementById('user-avatar-preview');
      if (input && preview) {
        input.addEventListener('change', () => {
          const file = input.files && input.files[0];
          if (!file) return;
          lerImagemRedimensionada(file).then((url) => {
            preview.classList.add('avatar-img');
            preview.innerHTML = '<img src="' + url + '" alt="Foto">';
            toast('Foto carregada — salve para confirmar', 'ok');
          }).catch((err) => toast(err.message || 'Erro ao carregar a foto', 'err'));
        });
        const remover = document.getElementById('btn-remover-foto');
        if (remover) remover.addEventListener('click', () => {
          preview.classList.remove('avatar-img');
          preview.innerHTML = esc(u ? initials(u.nome) : 'NP');
          preview.style.background = u ? u.cor : 'var(--navy)';
          input.value = '';
          toast('Foto removida — salve para confirmar');
        });
      }
      return;
    }
    if (a === 'export-users') {
      const cab = ['Nome', 'E-mail', 'Igreja', 'Cidade', 'Plano', 'Sermões', 'Atendimentos', 'Status', 'Último acesso'];
      const linhas = state.users.map((u) => [u.nome, u.email, u.igreja, u.cidade, u.plano, u.sermoes, u.atendimentos, u.status, u.acesso]);
      const csv = [cab].concat(linhas)
        .map((l) => l.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n');
      adminDownload('﻿' + csv, 'usuarios-pastorhub.csv', 'text/csv');
      toast('CSV exportado com ' + linhas.length + ' usuários', 'ok');
      return;
    }

    /* --- conteúdo --- */
    if (a === 'content-filter') { state.contentFilter = action.dataset.filter; render(); return; }
    if (a === 'toggle-content') {
      const c = state.content.find((x) => x.titulo === action.dataset.id);
      if (c) { c.status = c.status === 'Publicado' ? 'Oculto' : 'Publicado'; toast('Status de "' + c.titulo + '" → ' + c.status, 'ok'); render(); }
      return;
    }
    if (a === 'del-content') {
      const c = state.content.find((x) => x.titulo === action.dataset.id);
      confirmAction('Excluir sermão', 'Remover <b>' + esc(c.titulo) + '</b> da plataforma?', () => {
        state.content = state.content.filter((x) => x.titulo !== action.dataset.id);
        toast('Sermão excluído', 'ok'); render();
      });
      return;
    }
    if (a === 'new-content' || a === 'edit-content') {
      const c = a === 'edit-content' ? state.content.find((x) => x.titulo === action.dataset.id) : null;
      modal({
        title: c ? 'Editar sermão' : 'Novo sermão',
        confirmLabel: c ? 'Salvar alterações' : 'Criar e enviar para revisão',
        body:
          '<div class="info-box blue" style="margin:0 0 16px">'+icon('edit','icon-sm')+'<div><strong>Preencha a estrutura do sermão</strong> ' +
            'O painel monta automaticamente o documento formatado (introdução, exposição, aplicação e conclusão) usado na impressão em PDF.</div></div>' +
          '<div class="field"><label>Título da mensagem</label><input id="c-titulo" value="' + esc(c ? c.titulo : '') + '" placeholder="Ex: A fé que transforma montanhas"></div>' +
          '<div class="field-row">' +
            '<div class="field"><label>Referência bíblica</label><input id="c-ref" value="' + esc(c ? c.ref : '') + '" placeholder="Ex: Mateus 17:20"></div>' +
            '<div class="field"><label>Tema central</label><input id="c-tema" value="' + esc(c ? c.tema : '') + '" placeholder="Ex: Fé"></div>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field"><label>Tipo de mensagem</label><select id="c-tipo">' +
              ['Expositivo', 'Temático', 'Textual', 'Narrativo', 'Evangelístico'].map((t) => '<option' + (c && c.tipo === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
            '<div class="field"><label>Público-alvo</label><select id="c-publico">' +
              ['Geral', 'Igreja Local', 'Jovens', 'Adultos', 'Idosos', 'Crianças', 'Não Crentes'].map((t) => '<option' + (c && c.publico === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
          '</div>' +
          '<div class="field"><label>Autor / pastor</label><input id="c-autor" value="' + esc(c ? c.autor : '') + '" placeholder="Ex: Pr. Marcos Vieira"></div>' +
          '<hr class="sep" style="margin:6px 0 16px">' +
          '<h4 style="font-size:.82rem;text-transform:uppercase;letter-spacing:.06em;color:var(--navy);margin-bottom:10px">Estrutura do sermão</h4>' +
          '<div class="field"><label>1 · Introdução — contexto e hook</label><textarea id="c-intro" rows="2" placeholder="Como abrir a mensagem e conectar com o público...">' + esc(c ? (c.secoes || {}).intro || '' : '') + '</textarea></div>' +
          '<div class="field"><label>2 · Primeiro ponto — exposição bíblica</label><textarea id="c-p1" rows="2" placeholder="Ideia principal, texto de apoio e aplicação...">' + esc(c ? (c.secoes || {}).p1 || '' : '') + '</textarea></div>' +
          '<div class="field"><label>3 · Segundo ponto — aplicação prática</label><textarea id="c-p2" rows="2" placeholder="Como o texto se aplica à vida da igreja e da família...">' + esc(c ? (c.secoes || {}).p2 || '' : '') + '</textarea></div>' +
          '<div class="field"><label>4 · Terceiro ponto — chamado e exhortação</label><textarea id="c-p3" rows="2" placeholder="Convocação final e exhortação pastoral...">' + esc(c ? (c.secoes || {}).p3 || '' : '') + '</textarea></div>' +
          '<div class="field"><label>5 · Conclusão e oração</label><textarea id="c-fim" rows="2" placeholder="Fechamento e oração final...">' + esc(c ? (c.secoes || {}).fim || '' : '') + '</textarea></div>' +
          '<div class="field"><label>Referências cruzadas</label><input id="c-refs" value="' + esc(c ? (c.secoes || {}).refs || 'Hebreus 11:1 · Romanos 10:17 · Tiago 1:6' : 'Hebreus 11:1 · Romanos 10:17 · Tiago 1:6') + '"></div>' +
          '<div class="field-row">' +
            '<div class="field"><label>Origem</label><select id="c-origem">' +
              '<option value="ia">Gerado com IA</option><option value="manual"' + (c && !c.ia ? ' selected' : '') + '>Digitado pelo autor</option></select></div>' +
            '<div class="field"><label>Publicação</label><select id="c-status">' +
              ['Publicado', 'Em revisão', 'Oculto'].map((t) => '<option' + (c && c.status === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
          '</div>',
        onSave(root) {
          const titulo = root.querySelector('#c-titulo').value.trim();
          const ref = root.querySelector('#c-ref').value.trim();
          if (!titulo || !ref) { toast('Informe título e referência bíblica', 'err'); return false; }
          const secoes = {
            intro: root.querySelector('#c-intro').value.trim(),
            p1: root.querySelector('#c-p1').value.trim(),
            p2: root.querySelector('#c-p2').value.trim(),
            p3: root.querySelector('#c-p3').value.trim(),
            fim: root.querySelector('#c-fim').value.trim(),
            refs: root.querySelector('#c-refs').value.trim(),
          };
          const corpo = '<h2>' + esc(titulo) + '</h2>' +
            (secoes.intro ? '<h3>Introdução</h3><p>' + esc(secoes.intro) + '</p>' : '') +
            (secoes.p1 ? '<h3>Primeiro ponto</h3><p>' + esc(secoes.p1) + '</p>' : '') +
            (secoes.p2 ? '<h3>Segundo ponto</h3><p>' + esc(secoes.p2) + '</p>' : '') +
            (secoes.p3 ? '<h3>Terceiro ponto</h3><p>' + esc(secoes.p3) + '</p>' : '') +
            (secoes.fim ? '<h3>Conclusão</h3><p>' + esc(secoes.fim) + '</p>' : '') +
            (secoes.refs ? '<h3>Referências cruzadas</h3><ul>' + secoes.refs.split(/\s*·\s*/).map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>' : '');

          if (c) {
            c.titulo = titulo; c.ref = ref; c.tema = root.querySelector('#c-tema').value;
            c.tipo = root.querySelector('#c-tipo').value;
            c.publico = root.querySelector('#c-publico').value;
            c.autor = root.querySelector('#c-autor').value;
            c.status = root.querySelector('#c-status').value;
            c.ia = root.querySelector('#c-origem').value === 'ia';
            c.secoes = secoes; c.conteudo = corpo;
            toast('Sermão atualizado', 'ok');
          } else {
            state.content.unshift({
              titulo, ref, tema: root.querySelector('#c-tema').value,
              tipo: root.querySelector('#c-tipo').value,
              publico: root.querySelector('#c-publico').value,
              autor: root.querySelector('#c-autor').value || 'Admin',
              status: root.querySelector('#c-status').value,
              ia: root.querySelector('#c-origem').value === 'ia',
              views: 0, data: 'Hoje', secoes, conteudo: corpo,
            });
            toast('Sermão criado e enviado para revisão', 'ok');
          }
          render();
        },
      });
      return;
    }
    if (a === 'export-content') { toast('Conteúdo exportado', 'ok'); return; }

    /* --- feature flags e switches (tratados no listener de 'change') --- */

    if (a === 'backup') { toast('Backup completo gerado', 'ok'); return; }
    if (a === 'toast') { toast(action.dataset.msg || 'Ação executada', 'ok'); return; }

    // ações registradas em Actions[...]
    const fn = Actions[a];
    if (fn) fn(action);
  });

  /* busca em tempo real */
  document.addEventListener('input', (e) => {
    if (e.target.id === 'user-q') { state.userQuery = e.target.value; renderContentOnly(); }
    if (e.target.id === 'content-q') { state.contentQuery = e.target.value; renderContentOnly(); }
  });

  /* ---------- Switches (tema, feature flags, templates) ---------- */
  document.addEventListener('change', (e) => {
    const el = e.target;

    if (el.dataset && el.dataset.adminTema !== undefined) {
      const novo = el.checked ? 'escuro' : 'claro';
      localStorage.setItem(TEMA_ADMIN, novo);
      aplicarTemaAdmin(novo);
      toast('Tema ' + novo + ' ativado no painel', 'ok');
      render();
      return;
    }

    if (el.dataset && el.dataset.flag) {
      const chave = el.dataset.flag;
      const flag = state.flags.find((f) => 'flag-' + f.chave === chave);
      if (flag) {
        flag.on = el.checked;
        toast('Flag "' + flag.chave + '" = ' + (flag.on ? 'ativa' : 'inativa'), 'ok');
      } else if (chave.startsWith('tpl-')) {
        const nome = chave.slice(4);
        const t = state.templates.find((x) => x.nome === nome);
        if (t) { t.ativo = el.checked; toast('Template "' + nome + '" ' + (t.ativo ? 'ativado' : 'desativado'), 'ok'); }
      }
      return;
    }

    if (el.dataset && el.dataset.waTpl) {
      const t = state.templates.find((x) => x.nome === el.dataset.waTpl);
      if (t) { t.ativo = el.checked; toast('Template "' + t.nome + '" ' + (t.ativo ? 'ativado' : 'desativado'), 'ok'); }
    }
  });

  function renderContentOnly() {
    const scrollY = window.scrollY;
    $('#admin-content').innerHTML = (VIEWS[state.section] || VIEWS.overview)();
    window.scrollTo(0, scrollY);
  }

  /* login */
  function realizarLogin(conta, origem) {
    sessao.conta = conta;
    sessao.perfil = perfilDe(conta);
    aplicarSessao(conta);
    $('#admin-login').hidden = true;
    $('#admin-app').hidden = false;
    document.body.classList.add('painel-ativo');
    render();
    if (origem === 'google') {
      toast('Conectado com Google · ' + sessao.perfil.nome, 'ok');
    } else if (conta.papel === 'admin') {
      toast('Bem-vindo ao painel administrativo', 'ok');
    } else {
      toast('Bem-vinda, ' + sessao.perfil.nome + ' · acesso de usuário comum', 'ok');
    }
  }

  $('#login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!authReal()) {
      toast('Modo demonstração: use o botão "Entrar na demonstração".', 'err');
      return;
    }
    const email = $('#adm-email').value.trim().toLowerCase().replace(/\s+/g, '');
    const senha = $('#adm-senha').value;
    if (!email || !senha) {
      toast('Informe e-mail e senha.', 'err');
      return;
    }
    loginRealPainel(email, senha);
  });

  /* login social: só existe com Supabase configurado (OAuth real) */
  const btnGoogle = document.getElementById('btn-google');
  if (btnGoogle) {
    btnGoogle.addEventListener('click', () => {
      if (!authReal()) {
        toast('Login com Google indisponível no modo demonstração.', 'err');
        return;
      }
      PastorAuth.entrarGoogle().then((r) => { if (!r.ok) toast(r.erro, 'err'); });
    });
  }

  /* Entrada explícita na demonstração pública: sem e-mail, sem senha e sem
     qualquer conta privilegiada real. O papel demo é rotulado na interface. */
  const btnDemo = document.getElementById('btn-demo');
  if (btnDemo) {
    btnDemo.addEventListener('click', () => {
      realizarLogin({
        email: 'demonstracao@pastorhub.local',
        nome: 'Visitante da Demonstração',
        papel: 'admin',
        origem: 'demo',
        desde: new Date().toISOString().slice(0, 10),
      });
    });
  }

  /* Alterna a tela entre autenticação real e demonstração rotulada */
  function configurarModoAuth() {
    const real = authReal();
    const form = document.getElementById('login-form');
    const google = document.getElementById('btn-google');
    const demo = document.getElementById('btn-demo');
    const note = document.querySelector('.login-demo-note');
    const or = document.querySelector('.login-or');
    if (form) form.hidden = !real;
    if (google) google.hidden = !real;
    if (or) or.hidden = !real;
    if (demo) demo.hidden = real;
    if (note) {
      note.textContent = real
        ? 'Autenticação real via Supabase. O papel de administrador é lido de profiles.role sob RLS.'
        : 'Demonstração pública: nenhuma credencial é solicitada ou armazenada. Não insira dados reais.';
    }
  }
  configurarModoAuth();

  /* Com auth real: restaura a sessão existente (exige admin em profiles.role) */
  function restaurarSessaoReal() {
    if (!authReal()) return;
    PastorAuth.onAuthStateChange((_e, session) => {
      if (!session) sairDoPainel();
    });
    PastorAuth.sessaoAtual().then(async (session) => {
      const conta = await contaDaSessao(session);
      if (!conta) return;
      if (conta.papel !== 'admin') {
        await PastorAuth.sair();
        toast('Conta sem permissão de administrador.', 'err');
        return;
      }
      realizarLogin(conta);
    });
  }
  restaurarSessaoReal();

  $('#refresh-btn').addEventListener('click', () => { render(); toast('Dados atualizados', 'ok'); });
  $('#menu-btn').addEventListener('click', () => {
    const aberto = $('#admin-aside').classList.toggle('open');
    document.body.classList.toggle('nav-open', aberto);
  });
  const backdrop = document.getElementById('aside-backdrop');
  if (backdrop) backdrop.addEventListener('click', () => {
    $('#admin-aside').classList.remove('open');
    document.body.classList.remove('nav-open');
  });

  /* ---------- Tema claro/escuro do painel ---------- */
  const TEMA_ADMIN = 'pastorhub_tema_admin';

  function aplicarTemaAdmin(tema) {
    document.body.classList.toggle('theme-dark', tema === 'escuro');
    document.documentElement.style.colorScheme = tema === 'escuro' ? 'dark' : 'light';
    const ic = document.getElementById('theme-icon');
    if (ic) {
      ic.innerHTML = tema === 'escuro'
        ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>'
        : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    }
    const btn = document.getElementById('theme-btn');
    if (btn) btn.title = tema === 'escuro' ? 'Mudar para tema claro' : 'Mudar para tema escuro';
  }

  aplicarTemaAdmin(localStorage.getItem(TEMA_ADMIN) || 'claro');
  $('#theme-btn').addEventListener('click', () => {
    const novo = document.body.classList.contains('theme-dark') ? 'claro' : 'escuro';
    localStorage.setItem(TEMA_ADMIN, novo);
    aplicarTemaAdmin(novo);
    toast(novo === 'escuro' ? 'Tema escuro ativado no painel' : 'Tema claro ativado no painel', 'ok');
  });

  /* Internos expostos para os módulos admin-ai.js (Integrações e Base de conhecimento) */
  window.AdminAPI = { VIEWS, state, render, modal, confirmAction, toast, kpi, panel, esc, initials, statusTag, switchBox, Actions, DB, SECTIONS, secoesPermitidas, fCampo, fTexto, fSelect, fLinha, exportarCSV, tabelaHTML, abrirPDF, areaChart, donutChart, barChart };
})();
