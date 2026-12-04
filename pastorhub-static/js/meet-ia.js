/* ============================================================
   Meet AI demo (F3) — análise 100% local, sem servidor.
   · Ditado: Web Speech API (webkitSpeechRecognition, pt-BR)
   · Análise: heurísticas locais (sentimento, score, risco,
     picos, orientações, encaminhamentos com CVV em risco alto)
   · Histórico: localStorage (máx. 20 sessões)
   Compartilha o mesmo formato de relatório do app React.
   ============================================================ */
(function () {
  'use strict';

  var CHAVE = 'pastorhub_meet_local';
  var CRITICAS = ['suicid', 'me matar', 'queria morrer', 'quero morrer', 'tirar minha vida', 'autoagress', 'me cortar', 'me machucar', 'nao quero mais viver', 'estupro', 'abuso sexual', 'violencia domestica', 'me bater'];
  var ALTAS = ['desespero', 'desesperad', 'nao aguento mais', 'sem saida', 'culpa', 'panico', 'crise', 'ameaca', 'medo de morrer', 'insonia', 'depress', 'ansiedade forte'];
  var TRISTEZA = ['triste', 'chor', 'sofr', 'dor', 'solidao', 'sozinh', 'perdi', 'perda', 'ansios', 'medo', 'cansa', 'exaust', 'sobrecarregad', 'fracass', 'duvid', 'culpa'];
  var POSITIVAS = ['gratid', 'esperan', 'alegr', 'paz', 'confian', 'forca', 'melhor', 'bem', 'vitoria', 'gracas a deus', 'fe em deus'];

  function normalizar(v) {
    return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
  function esc(v) { return window.escapeHtml ? window.escapeHtml(v) : String(v || ''); }
  function contar(texto, grupo) {
    return grupo.reduce(function (t, p) { return t + (texto.split(p).length - 1); }, 0);
  }
  function frases(texto) {
    var m = String(texto || '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
    return m.map(function (f) { return f.trim(); }).filter(Boolean);
  }
  function severidade(r) { return ['baixo', 'medio', 'alto', 'critico'].indexOf(r); }
  function duracaoTxt(seg) {
    var total = Math.max(0, Math.round(Number(seg) || 0));
    var min = Math.floor(total / 60), s = total % 60;
    return min ? min + ' min ' + (s ? s + ' s' : '') : s + ' s';
  }
  function dataBR(iso) {
    try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return iso; }
  }

  /* ---------------- estado ---------------- */
  var el = function (id) { return document.getElementById(id); };
  var sessaoAtual = null;
  var reconhecedor = null;

  function aviso(msg) {
    var box = el('aviso');
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.textContent = msg; box.hidden = false;
  }
  function status(msg, ok) {
    var s = el('status');
    s.textContent = msg || '';
    s.className = 'lab-status ' + (ok ? 'ok' : 'erro');
  }
  function lerHistorico() {
    try { var v = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function salvarHistorico(lista) {
    try { localStorage.setItem(CHAVE, JSON.stringify(lista.slice(0, 20))); } catch (e) {}
  }

  /* ---------------- análise local ---------------- */
  function analisar(transcricao, info) {
    var texto = String(transcricao || '').replace(/\s+/g, ' ').trim();
    var alvo = normalizar(texto);
    var listaFrases = frases(texto);
    var risco = 'baixo';
    if (CRITICAS.some(function (p) { return alvo.indexOf(p) >= 0; })) risco = 'critico';
    else if (ALTAS.some(function (p) { return alvo.indexOf(p) >= 0; })) risco = 'alto';

    var tristezas = contar(alvo, TRISTEZA);
    var positivas = contar(alvo, POSITIVAS);
    var sentimento = 'Equilíbrio';
    if (severidade(risco) >= severidade('alto') || tristezas > positivas + 1) {
      sentimento = tristezas >= 4 ? 'Sofrimento' : 'Ansiedade';
    } else if (positivas > tristezas + 1) { sentimento = 'Confiança'; }

    var score = 50 + positivas * 8 - tristezas * 10;
    if (risco === 'alto') score = Math.min(score, 30);
    if (risco === 'critico') score = Math.min(score, 15);
    score = Math.max(0, Math.min(100, Math.round(score)));

    var picos = listaFrases.filter(function (f) {
      var af = normalizar(f);
      return contar(af, TRISTEZA) > 0 || contar(af, ALTAS) > 0 || contar(af, CRITICAS) > 0;
    }).slice(0, 4);

    var resumo = (listaFrases.slice(0, 3).join(' ') || 'Transcrição sem conteúdo suficiente para resumo.').slice(0, 320);
    if (info.membro) resumo += ' Sessão com ' + info.membro + '.';
    if (info.duracaoSeg) resumo += ' Sessão de aproximadamente ' + Math.round(info.duracaoSeg / 60) + ' minutos.';
    resumo += ' Predominância de ' + sentimento.toLowerCase() + '.';

    var orientacoes = [
      'Ouvir sem julgar e acolher antes de aconselhar.',
      sentimento === 'Confiança'
        ? 'Celebrar os avanços e registrar a gratidão no caderno.'
        : 'Rezar com o membro e lembrar das promessas de Deus para a situação.',
      'Definir próximo passo prático e data de retorno.'
    ];
    if (tristezas >= 3) orientacoes.splice(2, 0, 'Considerar série de encontros semanais por um mês.');

    var encaminhamentos = [];
    if (severidade(risco) >= severidade('alto')) {
      encaminhamentos.push('Acionar a liderança da igreja e manter acompanhamento próximo.');
      encaminhamentos.push('Em risco imediato, orientar CVV 188 (24h) ou SAMU 192.');
    }
    if (tristezas >= 3) encaminhamentos.push('Avaliar apoio profissional cristão (psicólogo ou conselheiro).');

    return {
      resumo: resumo, sentimento: sentimento, score: score, picos: picos,
      orientacoes: orientacoes, encaminhamentos: encaminhamentos,
      risco: risco, turnos: turnos(texto), diarizacao_aproximada: true
    };
  }

  function turnos(texto) {
    var linhas = String(texto || '').split(/\n+/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    if (!linhas.length) return [];
    var comPrefixo = linhas.every(function (l) { return /^(pastor|membro|conselheir\w*)\s*:/i.test(l); });
    if (comPrefixo) {
      return linhas.slice(0, 120).map(function (l) {
        var sep = l.indexOf(':');
        var rotulo = normalizar(l.slice(0, sep));
        var falante = rotulo.indexOf('pastor') >= 0 || rotulo.indexOf('conselheir') >= 0 ? 'pastor'
          : (rotulo.indexOf('membro') >= 0 ? 'membro' : 'indefinido');
        return { falante: falante, texto: l.slice(sep + 1).trim() };
      });
    }
    return linhas.slice(0, 120).map(function (l) { return { falante: 'indefinido', texto: l }; });
  }

  function montarSessao(transcricao, info) {
    var agora = new Date();
    return {
      id: 'local-' + agora.getTime(),
      membro_nome: info.membro || '',
      origem: 'texto',
      duracao_seg: Math.round(Number(info.duracaoSeg) || 0),
      transcricao: String(transcricao || ''),
      relatorio: analisar(transcricao, info),
      criado_em: agora.toISOString(),
      expira_em: new Date(agora.getTime() + 90 * 86400000).toISOString()
    };
  }

  /* ---------------- render ---------------- */
  function lista(titulo, itens) {
    if (!itens || !itens.length) return '';
    return '<h3 style="margin-top:12px">' + esc(titulo) + '</h3><ul class="lab-lista">' +
      itens.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
  }

  function renderRelatorio(sessao) {
    var r = sessao.relatorio;
    var turnosHtml = r.turnos && r.turnos.length
      ? '<h3 style="margin-top:12px">Transcrição <span class="lab-sub">(diarização aproximada)</span></h3>' +
        '<div class="transcricoes">' + r.turnos.map(function (t) {
          var rotulo = t.falante === 'pastor' ? 'Pastor' : (t.falante === 'membro' ? 'Membro' : 'Fala');
          return '<p><b>' + esc(rotulo) + ':</b> ' + esc(t.texto) + '</p>';
        }).join('') + '</div>'
      : '';
    el('relatorio').innerHTML =
      '<p class="lab-sub">' + esc(dataBR(sessao.criado_em)) + ' · ' + esc(duracaoTxt(sessao.duracao_seg)) +
      (sessao.membro_nome ? ' · ' + esc(sessao.membro_nome) : '') + '</p>' +
      '<p style="margin-top:10px"><span class="lab-badge r-' + esc(r.risco) + '">Risco ' + esc(r.risco) + '</span> ' +
      '<span class="lab-badge blue">' + esc(r.sentimento) + '</span></p>' +
      '<h3 style="margin-top:12px">Resumo</h3><p>' + esc(r.resumo) + '</p>' +
      '<h3 style="margin-top:12px">Bem-estar · <span id="score-txt">' + r.score + '</span>/100</h3>' +
      '<div class="barra-score"><span style="width:' + Math.max(0, Math.min(100, r.score)) + '%"></span></div>' +
      lista('Picos emocionais', r.picos) +
      lista('Orientações pastorais', r.orientacoes) +
      lista('Encaminhamentos', r.encaminhamentos) +
      turnosHtml +
      '<p class="lab-sub" style="margin-top:12px">Documento confidencial, gerado localmente. Não substitui avaliação médica ou psicológica.</p>';
    el('lab-relatorio').hidden = false;
  }

  function renderHistorico() {
    var listaSessoes = lerHistorico();
    var alvo = el('historico');
    if (!listaSessoes.length) { alvo.innerHTML = '<p class="lab-sub">Nenhuma sessão salva ainda.</p>'; return; }
    alvo.innerHTML = listaSessoes.map(function (s) {
      return '<button type="button" class="hist-item" data-id="' + esc(s.id) + '">' +
        '<span><b>' + esc(s.membro_nome || 'Sem identificação') + '</b>' +
        '<span class="meta">' + esc(dataBR(s.criado_em)) + ' · risco ' + esc(s.relatorio.risco) + '</span></span>' +
        '<span class="btn danger sm" data-excluir="' + esc(s.id) + '">Excluir</span></button>';
    }).join('');
  }

  /* ---------------- ditado ---------------- */
  function pararDitado() {
    if (reconhecedor) {
      try { reconhecedor.stop(); } catch (e) {}
      reconhecedor = null;
    }
    el('ditado-ligado').checked = false;
  }
  function ligarDitado() {
    var Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Voz) { aviso('Este navegador não suporta ditado por voz. Use Chrome/Edge ou digite a transcrição.'); return; }
    try {
      reconhecedor = new Voz();
      reconhecedor.lang = 'pt-BR';
      reconhecedor.continuous = true;
      reconhecedor.interimResults = true;
      reconhecedor.onresult = function (ev) {
        var campo = el('transcricao');
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            var trecho = String(ev.results[i][0].transcript || '').trim();
            campo.value = (campo.value ? campo.value + ' ' : '') + trecho;
          }
        }
        atualizarContador();
      };
      reconhecedor.onerror = function (ev) {
        var mapa = { 'not-allowed': 'Permissão de microfone negada.', 'no-speech': 'Nenhuma fala detectada.', network: 'O ditado do navegador precisa de internet.', 'audio-capture': 'Nenhum microfone encontrado.' };
        aviso(mapa[ev.error] || 'Falha no ditado (' + ev.error + ').');
      };
      reconhecedor.onend = function () { el('ditado-ligado').checked = false; reconhecedor = null; };
      reconhecedor.start();
    } catch (e) {
      aviso('Falha ao iniciar o ditado: ' + (e && e.message ? e.message : e));
    }
  }

  /* ---------------- exportação ---------------- */
  function textoRelatorio(sessao) {
    var r = sessao.relatorio;
    var linhas = [
      '═══════════════════════════════════════════════════',
      '        MEET AI · RELATÓRIO CONFIDENCIAL (DEMO)',
      '═══════════════════════════════════════════════════', '',
      'Membro: ' + (sessao.membro_nome || 'Não informado'),
      'Data: ' + dataBR(sessao.criado_em),
      'Duração: ' + duracaoTxt(sessao.duracao_seg),
      'Sentimento: ' + r.sentimento,
      'Bem-estar (0–100): ' + r.score,
      'Risco: ' + String(r.risco).toUpperCase(), '',
      'RESUMO', r.resumo
    ];
    if (r.picos && r.picos.length) linhas.push('', 'PICOS EMOCIONAIS').push(r.picos.map(function (i) { return '- ' + i; }));
    if (r.orientacoes && r.orientacoes.length) linhas.push('', 'ORIENTAÇÕES PASTORAIS').push(r.orientacoes.map(function (i) { return '- ' + i; }));
    if (r.encaminhamentos && r.encaminhamentos.length) linhas.push('', 'ENCAMINHAMENTOS').push(r.encaminhamentos.map(function (i) { return '- ' + i; }));
    if (r.turnos && r.turnos.length) {
      linhas.push('', 'TRANSCRIÇÃO (diarização aproximada)');
      r.turnos.forEach(function (t) {
        var rotulo = t.falante === 'pastor' ? 'Pastor' : (t.falante === 'membro' ? 'Membro' : 'Fala');
        linhas.push(rotulo + ': ' + t.texto);
      });
    }
    linhas.push('', '───────────────────────────────────────────────────',
      'Documento confidencial. Uso exclusivo do cuidado pastoral.',
      'Não substitui avaliação médica ou psicológica.',
      'Gerado localmente pelo PastorHub (demo).',
      '═══════════════════════════════════════════════════');
    return linhas.join('\n').trim();
  }

  /* ---------------- eventos ---------------- */
  function atualizarContador() {
    var campo = el('transcricao');
    var n = campo.value.length;
    el('contador').textContent = n + '/24000 · dica: use prefixos “Pastor:” e “Membro:” para a diarização';
    el('analisar').disabled = !el('consentimento').checked || campo.value.trim().length < 40;
  }

  function ligar() {
    var campo = el('transcricao');
    campo.addEventListener('input', function () { aviso(''); atualizarContador(); });
    el('consentimento').addEventListener('change', atualizarContador);
    atualizarContador();
    renderHistorico();

    el('ditado-ligado').addEventListener('change', function () {
      if (this.checked) ligarDitado(); else pararDitado();
    });

    el('exemplo').addEventListener('click', function () {
      campo.value = 'Pastor: Como você tem estado nesta semana?\nMembro: Estou muito ansiosa com o trabalho, perdendo o sono. Tem dias que sinto um desespero que nao aguento mais.\nPastor: Vamos orar juntos e organizar a agenda. Deus cuida de você.\nMembro: Obrigada, estou com esperança de que vai melhorar.';
      atualizarContador();
    });

    el('limpar').addEventListener('click', function () {
      campo.value = ''; atualizarContador(); aviso(''); status('');
      el('lab-relatorio').hidden = true; sessaoAtual = null;
    });

    el('analisar').addEventListener('click', function () {
      aviso('');
      if (!el('consentimento').checked) { aviso('Registre o consentimento do membro antes de analisar.'); return; }
      var texto = campo.value.trim();
      if (texto.length < 40) { aviso('A transcrição precisa de pelo menos 40 caracteres.'); return; }
      var minutos = Number(el('duracao').value) || 0;
      sessaoAtual = montarSessao(texto, { membro: el('membro').value.trim(), duracaoSeg: minutos * 60 });
      var historico = lerHistorico().filter(function (s) { return s.id !== sessaoAtual.id; });
      historico.unshift(sessaoAtual);
      salvarHistorico(historico);
      renderRelatorio(sessaoAtual);
      renderHistorico();
      status('Análise local concluída e salva neste navegador.', true);
      el('lab-relatorio').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    el('baixar-txt').addEventListener('click', function () {
      if (!sessaoAtual) return;
      var blob = new Blob([textoRelatorio(sessaoAtual)], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      var nome = (sessaoAtual.membro_nome || 'sessao').replace(/[^a-z0-9]+/gi, '_');
      a.href = url;
      a.download = 'meet_' + nome + '_' + sessaoAtual.criado_em.slice(0, 10) + '.txt';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });

    el('excluir-atual').addEventListener('click', function () {
      if (!sessaoAtual) return;
      if (!window.confirm('Excluir esta sessão definitivamente?')) return;
      salvarHistorico(lerHistorico().filter(function (s) { return s.id !== sessaoAtual.id; }));
      sessaoAtual = null;
      el('lab-relatorio').hidden = true;
      renderHistorico();
      status('Sessão excluída.', true);
    });

    el('historico').addEventListener('click', function (ev) {
      var alvo = ev.target;
      var excluir = alvo.getAttribute && alvo.getAttribute('data-excluir');
      if (excluir) {
        ev.stopPropagation();
        if (!window.confirm('Excluir esta sessão?')) return;
        salvarHistorico(lerHistorico().filter(function (s) { return s.id !== excluir; }));
        if (sessaoAtual && sessaoAtual.id === excluir) { sessaoAtual = null; el('lab-relatorio').hidden = true; }
        renderHistorico();
        return;
      }
      var item = alvo.closest && alvo.closest('.hist-item');
      if (!item) return;
      var achada = lerHistorico().filter(function (s) { return s.id === item.getAttribute('data-id'); })[0];
      if (achada) { sessaoAtual = achada; renderRelatorio(achada); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar);
  else ligar();
})();
