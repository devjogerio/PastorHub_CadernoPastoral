/* Painel admin · Recursos (palestras, vídeos e categorias) */
(function () {
  'use strict';
  const { VIEWS, DB, state, render, modal, confirmAction, toast, esc, kpi, panel, statusTag, initials, fCampo, fTexto, fSelect, fLinha, exportarCSV, tabelaHTML, abrirPDF, areaChart, donutChart, barChart } = window.AdminAPI;
  const ic = (n, c) => window.icon(n, c);
  const Actions = window.Actions;
  /* ============ Ações ============ */
  /* =========================================================
     RECURSOS · Palestras
     ========================================================= */
  function palestraForm(p) {
    return fCampo('Título da palestra', fTexto('pa-titulo', p ? p.titulo : '', ' placeholder="Ex: Fé em tempos difíceis"')) +
      fLinha(
        fCampo('Público', fSelect('pa-publico', ['Geral', 'Jovens', 'Adultos', 'Idosos', 'Famílias'], p ? p.publico : 'Geral')),
        fCampo('Duração', fTexto('pa-duracao', p ? p.duracao : '', ' placeholder="Ex: 45 min"'))) +
      fLinha(
        fCampo('Autor', fTexto('pa-autor', p ? p.autor : 'Equipe PastorHub')),
        fCampo('Status', fSelect('pa-status', ['Publicado', 'Rascunho'], p ? p.status : 'Rascunho')));
  }

  function palestraLer(root) {
    const v = (id) => root.querySelector('#' + id).value.trim();
    return { titulo: v('pa-titulo'), publico: v('pa-publico'), duracao: v('pa-duracao'),
      autor: v('pa-autor'), status: v('pa-status') };
  }

  Actions['pal-novo'] = function () {
    modal({
      title: 'Nova palestra', confirmLabel: 'Adicionar palestra', body: palestraForm(null),
      onSave(root) {
        const d = palestraLer(root);
        if (!d.titulo) { toast('Informe o título da palestra', 'err'); return false; }
        state.palestras.unshift(d);
        toast('Palestra adicionada', 'ok');
        render();
      },
    });
  };

  Actions['pal-editar'] = function (el) {
    const i = Number(el.dataset.idx);
    const p = state.palestras[i];
    if (!p) return;
    modal({
      title: 'Editar palestra', confirmLabel: 'Salvar alterações', body: palestraForm(p),
      onSave(root) {
        const d = palestraLer(root);
        if (!d.titulo) { toast('Informe o título da palestra', 'err'); return false; }
        Object.assign(state.palestras[i], d);
        toast('Palestra atualizada', 'ok');
        render();
      },
    });
  };

  Actions['pal-excluir'] = function (el) {
    const i = Number(el.dataset.idx);
    const p = state.palestras[i];
    if (!p) return;
    confirmAction('Excluir palestra', 'Remover <b>' + esc(p.titulo) + '</b> da biblioteca?', () => {
      state.palestras.splice(i, 1);
      toast('Palestra removida', 'ok');
      render();
    });
  };

  /* =========================================================
     RECURSOS · Vídeos e categorias
     ========================================================= */
  function videoForm(v) {
    const cats = state.categorias;
    return fCampo('Título do vídeo', fTexto('vd-titulo', v ? v.titulo : '', ' placeholder="Ex: Como lidar com a ansiedade"')) +
      fLinha(
        fCampo('Categoria', cats.length
          ? fSelect('vd-categoria', cats, v ? v.categoria : cats[0])
          : '<p style="font-size:.84rem;color:var(--muted)">Cadastre uma categoria antes de adicionar vídeos.</p>'),
        fCampo('Duração', fTexto('vd-duracao', v ? v.duracao : '', ' placeholder="Ex: 18 min"'))) +
      fLinha(
        fCampo('Visualizações', fTexto('vd-views', v ? v.views : 0, ' inputmode="numeric"')),
        fCampo('Status', fSelect('vd-status', ['Publicado', 'Oculto'], v ? v.status : 'Publicado')));
  }

  function videoLer(root) {
    const v = (id) => root.querySelector('#' + id).value.trim();
    return { titulo: v('vd-titulo'), categoria: v('vd-categoria'), duracao: v('vd-duracao'),
      views: parseInt(v('vd-views'), 10) || 0, status: v('vd-status') };
  }

  Actions['vid-novo'] = function () {
    if (!state.categorias.length) { toast('Cadastre uma categoria antes de adicionar vídeos', 'err'); return; }
    modal({
      title: 'Novo vídeo', confirmLabel: 'Adicionar vídeo', body: videoForm(null),
      onSave(root) {
        const d = videoLer(root);
        if (!d.titulo || !d.categoria) { toast('Informe o título e a categoria', 'err'); return false; }
        state.videos.unshift(d);
        toast('Vídeo adicionado à biblioteca', 'ok');
        render();
      },
    });
  };

  Actions['vid-editar'] = function (el) {
    const i = Number(el.dataset.idx);
    const v = state.videos[i];
    if (!v) return;
    modal({
      title: 'Editar vídeo', confirmLabel: 'Salvar alterações', body: videoForm(v),
      onSave(root) {
        const d = videoLer(root);
        if (!d.titulo || !d.categoria) { toast('Informe o título e a categoria', 'err'); return false; }
        Object.assign(state.videos[i], d);
        toast('Vídeo atualizado', 'ok');
        render();
      },
    });
  };

  Actions['vid-excluir'] = function (el) {
    const i = Number(el.dataset.idx);
    const v = state.videos[i];
    if (!v) return;
    confirmAction('Excluir vídeo', 'Remover <b>' + esc(v.titulo) + '</b> da biblioteca?', () => {
      state.videos.splice(i, 1);
      toast('Vídeo removido', 'ok');
      render();
    });
  };

  Actions['cat-novo'] = function () {
    modal({
      title: 'Nova categoria', confirmLabel: 'Criar categoria',
      body: fCampo('Nome da categoria', fTexto('ct-nome', '', ' placeholder="Ex: Casais"')),
      onSave(root) {
        const nome = root.querySelector('#ct-nome').value.trim();
        if (!nome) { toast('Informe o nome da categoria', 'err'); return false; }
        if (state.categorias.some((c) => c.toLowerCase() === nome.toLowerCase())) {
          toast('Esta categoria já existe', 'err');
          return false;
        }
        state.categorias.push(nome);
        toast('Categoria "' + nome + '" criada', 'ok');
        render();
      },
    });
  };

  Actions['cat-excluir'] = function (el) {
    const i = Number(el.dataset.idx);
    const nome = state.categorias[i];
    if (!nome) return;
    const emUso = state.videos.filter((v) => v.categoria === nome).length;
    if (emUso) {
      toast('Não é possível excluir: ' + emUso + ' vídeo(s) usam esta categoria', 'err');
      return;
    }
    confirmAction('Excluir categoria', 'Remover a categoria <b>' + esc(nome) + '</b>?', () => {
      state.categorias.splice(i, 1);
      toast('Categoria removida', 'ok');
      render();
    });
  };

  /* ============ View ============ */
  VIEWS.recursos = function () {
    const pal = state.palestras.map((p, i) =>
      '<tr><td><div class="cell-user"><span class="avatar" style="background:#a855f7">' + ic('sparkles', 'icon-sm') + '</span>' +
        '<div><b>' + esc(p.titulo) + '</b><span>' + esc(p.autor) + '</span></div></div></td>' +
      '<td><span class="tag tag-gray">' + esc(p.publico) + '</span></td>' +
      '<td><span class="item-meta">' + ic('clock', 'icon-sm') + ' ' + esc(p.duracao) + '</span></td>' +
      '<td>' + statusTag(p.status) + '</td>' +
      '<td><div class="row-actions">' +
        '<button class="btn btn-outline btn-sm" data-action="pal-editar" data-idx="' + i + '">' + ic('edit') + 'Editar</button>' +
        '<button class="icon-btn danger" data-action="pal-excluir" data-idx="' + i + '" title="Excluir">' + ic('trash-2') + '</button>' +
      '</div></td></tr>').join('') || semLinhas(5, 'Nenhuma palestra cadastrada');

    const vids = state.videos.map((v, i) =>
      '<tr><td><div class="cell-user">' +
        '<span class="avatar" style="background:rgba(50,97,171,.12);color:var(--blue)">' + ic('video', 'icon-sm') + '</span>' +
        '<div><b>' + esc(v.titulo) + '</b><span>' + esc(v.duracao) + '</span></div></div></td>' +
      '<td><span class="tag tag-blue">' + esc(v.categoria) + '</span></td>' +
      '<td style="text-align:center">' + Number(v.views || 0).toLocaleString('pt-BR') + '</td>' +
      '<td>' + statusTag(v.status) + '</td>' +
      '<td><div class="row-actions">' +
        '<button class="btn btn-outline btn-sm" data-action="vid-editar" data-idx="' + i + '">' + ic('edit') + 'Editar</button>' +
        '<button class="icon-btn danger" data-action="vid-excluir" data-idx="' + i + '" title="Excluir">' + ic('trash-2') + '</button>' +
      '</div></td></tr>').join('') || semLinhas(5, 'Nenhum vídeo cadastrado');

    const cats = state.categorias.map((c, i) =>
      '<span class="tag tag-blue cat-chip">' + esc(c) +
        '<button class="cat-del" data-action="cat-excluir" data-idx="' + i + '" title="Excluir categoria" type="button">×</button></span>').join('') ||
      '<span style="font-size:.84rem;color:var(--muted)">Nenhuma categoria cadastrada</span>';

    const publicados = state.palestras.filter((p) => p.status === 'Publicado').length;

    return '<div class="kpi-grid">' +
      kpi('Palestras', state.palestras.length, publicados + ' publicadas', 'sparkles', 'b-navy') +
      kpi('Vídeos', state.videos.length, state.videos.filter((v) => v.status === 'Publicado').length + ' publicados', 'video', 'b-blue') +
      kpi('Visualizações', state.videos.reduce((s, v) => s + (Number(v.views) || 0), 0).toLocaleString('pt-BR'), 'total da biblioteca', 'activity', 'b-purple') +
      kpi('Categorias', state.categorias.length, 'organizando a biblioteca', 'tag', 'b-lime') +
      '</div>' +

      panel('Categorias da biblioteca',
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + cats +
          '<button class="btn btn-outline btn-sm" data-action="cat-novo">' + ic('plus', 'icon-sm') + ' Categoria</button></div>',
        { sub: 'Clique no × para excluir uma categoria sem vídeos vinculados' }) +

      panel('Palestras',
        toolbarPanel('Palestras geradas e revisadas',
          '<button class="btn btn-primary btn-sm" data-action="pal-novo">' + ic('plus', 'icon-sm') + ' Palestra</button>') +
        '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Palestra</th><th>Público</th><th>Duração</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' + pal + '</tbody></table></div>',
        { flush: true, sub: 'Conteúdo gerado por IA e revisado pelo pastor' }) +

      panel('Biblioteca de vídeos',
        toolbarPanel('Vídeos disponíveis para a equipe',
          '<button class="btn btn-primary btn-sm" data-action="vid-novo">' + ic('plus', 'icon-sm') + ' Vídeo</button>') +
        '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Vídeo</th><th>Categoria</th><th style="text-align:center">Views</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' + vids + '</tbody></table></div>',
        { flush: true, sub: 'Materiais de apoio para aconselhamento, família e juventude' });
  };

  /* ---------- Notificações ---------- */
})();
