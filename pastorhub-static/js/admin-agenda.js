/* Painel admin · Agenda (eventos e atendimentos) */
(function () {
  'use strict';
  const { VIEWS, DB, state, render, modal, confirmAction, toast, esc, kpi, panel, statusTag, initials, fCampo, fTexto, fSelect, fLinha, exportarCSV, tabelaHTML, abrirPDF } = window.AdminAPI;
  const ic = (n, c) => window.icon(n, c);
  const Actions = window.Actions;
  /* ============ Ações ============ */
  /* =========================================================
     AGENDA · Eventos
     ========================================================= */
  function eventoForm(e) {
    return fCampo('Título do evento', fTexto('ev-titulo', e ? e.titulo : '', ' placeholder="Ex: Aconselhamento · Maria Silva"')) +
      fLinha(
        fCampo('Pastor responsável', fTexto('ev-pastor', e ? e.pastor : '')),
        fCampo('Quando', fTexto('ev-quando', e ? e.quando : '', ' placeholder="Ex: Hoje, 14:00"'))) +
      fLinha(
        fCampo('Tipo', fSelect('ev-tipo', ['Atendimento', 'Visitação', 'Palestra', 'Culto', 'Reunião', 'Oração'], e ? e.tipo : 'Atendimento')),
        fCampo('Local', fSelect('ev-local', ['Presencial', 'Online', 'Casa', 'Igreja', 'Telefone'], e ? e.local : 'Presencial'))) +
      fCampo('Status', fSelect('ev-status', ['Confirmado', 'Pendente', 'Cancelado'], e ? e.status : 'Confirmado'));
  }

  function eventoLer(root) {
    const v = (id) => root.querySelector('#' + id).value.trim();
    return { titulo: v('ev-titulo'), pastor: v('ev-pastor'), quando: v('ev-quando'),
      tipo: v('ev-tipo'), local: v('ev-local'), status: v('ev-status') };
  }

  Actions['evento-novo'] = function () {
    modal({
      title: 'Novo evento', confirmLabel: 'Criar evento', body: eventoForm(null),
      onSave(root) {
        const d = eventoLer(root);
        if (!d.titulo || !d.quando) { toast('Informe o título e a data/hora', 'err'); return false; }
        state.eventos.unshift(d);
        toast('Evento criado na agenda', 'ok');
        render();
      },
    });
  };

  Actions['evento-editar'] = function (el) {
    const i = Number(el.dataset.idx);
    const e = state.eventos[i];
    if (!e) return;
    modal({
      title: 'Editar evento', confirmLabel: 'Salvar alterações', body: eventoForm(e),
      onSave(root) {
        const d = eventoLer(root);
        if (!d.titulo || !d.quando) { toast('Informe o título e a data/hora', 'err'); return false; }
        Object.assign(state.eventos[i], d);
        toast('Evento atualizado', 'ok');
        render();
      },
    });
  };

  Actions['evento-excluir'] = function (el) {
    const i = Number(el.dataset.idx);
    const e = state.eventos[i];
    if (!e) return;
    confirmAction('Excluir evento', 'Remover <b>' + esc(e.titulo) + '</b> da agenda?', () => {
      state.eventos.splice(i, 1);
      toast('Evento excluído', 'ok');
      render();
    });
  };

  /* =========================================================
     AGENDA · Atendimentos pastorais
     ========================================================= */
  function atendimentoForm(a) {
    return fLinha(
        fCampo('Nome da pessoa', fTexto('at-nome', a ? a.nome : '', ' placeholder="Ex: Maria Silva"')),
        fCampo('Pastor responsável', fTexto('at-pastor', a ? a.pastor : ''))) +
      fLinha(
        fCampo('Tipo', fSelect('at-tipo', ['Aconselhamento', 'Visitação', 'Oração', 'Discipulado'], a ? a.tipo : 'Aconselhamento')),
        fCampo('Modalidade', fSelect('at-modalidade', ['Presencial', 'Online', 'Telefone', 'Visitação'], a ? a.modalidade : 'Presencial'))) +
      fLinha(
        fCampo('Data e hora', fTexto('at-data', a ? a.data : '', ' placeholder="Ex: Hoje, 14:00"')),
        fCampo('Status', fSelect('at-status', ['Agendado', 'Concluído'], a ? a.status : 'Agendado')));
  }

  function atendimentoLer(root) {
    const v = (id) => root.querySelector('#' + id).value.trim();
    return { nome: v('at-nome'), pastor: v('at-pastor'), tipo: v('at-tipo'),
      modalidade: v('at-modalidade'), data: v('at-data'), status: v('at-status') };
  }

  Actions['at-novo'] = function () {
    modal({
      title: 'Novo atendimento', confirmLabel: 'Registrar atendimento', body: atendimentoForm(null),
      onSave(root) {
        const d = atendimentoLer(root);
        if (!d.nome || !d.data) { toast('Informe o nome e a data/hora', 'err'); return false; }
        state.atendimentos.unshift(d);
        toast('Atendimento registrado', 'ok');
        render();
      },
    });
  };

  Actions['at-editar'] = function (el) {
    const i = Number(el.dataset.idx);
    const a = state.atendimentos[i];
    if (!a) return;
    modal({
      title: 'Editar atendimento', confirmLabel: 'Salvar alterações', body: atendimentoForm(a),
      onSave(root) {
        const d = atendimentoLer(root);
        if (!d.nome || !d.data) { toast('Informe o nome e a data/hora', 'err'); return false; }
        Object.assign(state.atendimentos[i], d);
        toast('Atendimento atualizado', 'ok');
        render();
      },
    });
  };

  Actions['at-excluir'] = function (el) {
    const i = Number(el.dataset.idx);
    const a = state.atendimentos[i];
    if (!a) return;
    confirmAction('Excluir atendimento', 'Remover o atendimento de <b>' + esc(a.nome) + '</b>?', () => {
      state.atendimentos.splice(i, 1);
      toast('Atendimento excluído', 'ok');
      render();
    });
  };

  Actions['at-exportar'] = function () {
    modal({
      title: 'Exportar atendimentos',
      confirmLabel: 'Exportar',
      body:
        '<p style="font-size:.86rem;color:var(--muted);margin-bottom:14px">Serão exportados os ' + state.atendimentos.length + ' atendimentos da lista.</p>' +
        '<div class="formato-opcoes">' +
          '<label class="formato"><input type="radio" name="fmt" value="csv" checked><span><b>Planilha (CSV)</b><small>Para Excel e Google Planilhas</small></span></label>' +
          '<label class="formato"><input type="radio" name="fmt" value="pdf"><span><b>Documento (PDF)</b><small>Relatório pronto para impressão</small></span></label>' +
        '</div>',
      onSave(root) {
        const fmt = root.querySelector('input[name="fmt"]:checked').value;
        const cab = ['Pessoa', 'Pastor', 'Tipo', 'Modalidade', 'Data', 'Status'];
        const linhas = state.atendimentos.map((a) => [a.nome, a.pastor, a.tipo, a.modalidade, a.data, a.status]);
        if (fmt === 'csv') {
          exportarCSV('atendimentos-pastorhub', cab, linhas);
          toast('Planilha exportada', 'ok');
          return;
        }
        if (!abrirPDF('Atendimentos pastorais', linhas.length + ' registros', tabelaHTML(cab, linhas))) return false;
        toast('Abrindo PDF dos atendimentos', 'ok');
      },
    });
  };

  /* ============ View ============ */
  VIEWS.agenda = function () {
    const hoje = state.eventos.filter((e) => /^hoje/i.test(e.quando)).length;
    const agendados = state.atendimentos.filter((a) => a.status === 'Agendado').length;
    const concluidos = state.atendimentos.filter((a) => a.status === 'Concluído').length;

    const eventos = state.eventos.map((e, i) =>
      '<tr><td><div class="cell-user"><span class="avatar" style="background:var(--navy)">' + ic('calendar', 'icon-sm') + '</span>' +
        '<div><b>' + esc(e.titulo) + '</b><span>' + esc(e.pastor) + '</span></div></div></td>' +
      '<td>' + esc(e.quando) + '</td>' +
      '<td><span class="tag tag-gray">' + esc(e.tipo) + '</span></td>' +
      '<td><span class="item-meta">' + ic(e.local === 'Online' ? 'video' : 'map-pin', 'icon-sm') + ' ' + esc(e.local) + '</span></td>' +
      '<td>' + statusTag(e.status) + '</td>' +
      '<td><div class="row-actions">' +
        '<button class="btn btn-outline btn-sm" data-action="evento-editar" data-idx="' + i + '">' + ic('edit') + 'Editar</button>' +
        '<button class="icon-btn danger" data-action="evento-excluir" data-idx="' + i + '" title="Excluir">' + ic('trash-2') + '</button>' +
      '</div></td></tr>').join('') || semLinhas(6, 'Nenhum evento cadastrado');

    const atend = state.atendimentos.map((a, i) => {
      const modIcon = a.modalidade === 'Online' ? 'video' : a.modalidade === 'Telefone' ? 'phone' : 'map-pin';
      const modCor = a.modalidade === 'Online' ? '#7c3aed' : a.modalidade === 'Telefone' ? '#2563eb' : '#16a34a';
      return '<tr><td><div class="cell-user"><span class="avatar">' + esc(initials(a.nome)) + '</span>' +
        '<div><b>' + esc(a.nome) + '</b><span>' + esc(a.pastor) + '</span></div></div></td>' +
        '<td><span class="tag tag-gray">' + esc(a.tipo) + '</span></td>' +
        '<td><span class="item-meta" style="gap:5px"><span style="color:' + modCor + ';display:inline-flex">' + ic(modIcon, 'icon-sm') + '</span>' + esc(a.modalidade) + '</span></td>' +
        '<td style="white-space:nowrap">' + esc(a.data) + '</td>' +
        '<td>' + statusTag(a.status) + '</td>' +
        '<td><div class="row-actions">' +
          '<button class="btn btn-outline btn-sm" data-action="at-editar" data-idx="' + i + '">' + ic('edit') + 'Editar</button>' +
          '<button class="icon-btn danger" data-action="at-excluir" data-idx="' + i + '" title="Excluir">' + ic('trash-2') + '</button>' +
        '</div></td></tr>';
    }).join('') || semLinhas(6, 'Nenhum atendimento registrado');

    return '<div class="kpi-grid">' +
      kpi('Eventos hoje', hoje, state.eventos.length + ' na agenda', 'calendar', 'b-navy') +
      kpi('Eventos cadastrados', state.eventos.length, 'compromissos', 'clock', 'b-blue') +
      kpi('Atendimentos agendados', agendados, 'aguardando o encontro', 'users', 'b-lime') +
      kpi('Atendimentos concluídos', concluidos, 'registrados', 'check-circle', 'b-amber') +
      '</div>' +

      panel('Próximos eventos',
        toolbarPanel('Compromissos da agenda pastoral',
          '<button class="btn btn-primary btn-sm" data-action="evento-novo">' + ic('plus', 'icon-sm') + ' Evento</button>') +
        '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Evento</th><th>Quando</th><th>Tipo</th><th>Local</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' + eventos + '</tbody></table></div>',
        { flush: true, sub: 'Agenda compartilhada entre a equipe pastoral' }) +

      panel('Atendimentos pastorais',
        toolbarPanel('Fichas de acompanhamento pastoral',
          '<button class="btn btn-outline btn-sm" data-action="at-exportar">' + ic('download', 'icon-sm') + ' Exportar</button>' +
          '<button class="btn btn-primary btn-sm" data-action="at-novo">' + ic('plus', 'icon-sm') + ' Atendimento</button>') +
        '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Pessoa</th><th>Tipo</th><th>Modalidade</th><th>Data</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' + atend + '</tbody></table></div>',
        { flush: true, sub: 'Aconselhamento, visitação, oração e discipulado' }) +

      panel('Ocupação da semana', barList([
        { label: 'Segunda', v: 68 }, { label: 'Terça', v: 52 }, { label: 'Quarta', v: 74 },
        { label: 'Quinta', v: 61 }, { label: 'Sexta', v: 88 }, { label: 'Sábado', v: 95 }, { label: 'Domingo', v: 100 },
      ], '#95C121'), { sub: '% de agenda ocupada por dia' });
  };

})();
