/* SUIT FINANCE AI — camada de interface e validação. Não entrega escrita direta à IA. */
(() => {
  const $ = id => document.getElementById(id);
  const messages = $('ai-messages');
  let propostaAtual = null;
  const hoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const moeda = value => Number(value || 0).toLocaleString('pt-BR', { style:'currency', currency:'BRL' });
  const appendMessage = (text, who='assistant') => {
    const el = document.createElement('div');
    el.className = `ai-msg ${who}`;
    el.textContent = text;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
  };
  const setStatus = (online, installed, detail='') => {
    const el = $('ai-status');
    el.classList.toggle('online', !!online && !!installed);
    const strong = el.querySelector('strong');
    const span = el.querySelector('span');
    const preparando = /baixando|instalando|iniciando|verificando|preparando/i.test(detail);
    strong.textContent = installed ? 'IA pronta' : preparando ? 'Preparando IA' : !online ? 'IA desconectada' : 'Modelo não instalado';
    span.textContent = detail || (online ? 'Ollama local' : 'Abra o Ollama neste computador');
  };
  async function atualizarStatusMobile() {
    const code = $('mobile-pair-code'); const status = $('mobile-pair-status');
    if (!code || !status || !window.electron?.mobileGatewayStatus) return;
    try {
      const r = await window.electron.mobileGatewayStatus();
      code.textContent = r.codigo || '------';
      status.textContent = !r.autenticado ? 'Entre no Supabase pelo computador.' : r.ativo ? (r.codigo ? 'Gateway ativo • código aguardando pareamento' : 'Gateway ativo • gere um novo código se necessário') : 'Gateway aguardando conexão';
    } catch (_) { status.textContent = 'Não foi possível consultar o gateway.'; }
  }
  async function gerarCodigoMobile() {
    const btn = $('mobile-new-code'); if (btn) { btn.disabled = true; btn.textContent = 'Gerando...'; }
    try {
      const r = await window.electron.mobileGatewayNovoCodigo();
      if (!r.sucesso) throw new Error(r.erro || 'Não foi possível gerar o código.');
      $('mobile-pair-code').textContent = r.codigo;
      $('mobile-pair-status').textContent = 'Código válido por 10 minutos. Use somente no seu celular.';
    } catch (e) { $('mobile-pair-status').textContent = e.message; }
    finally { if (btn) { btn.disabled = false; btn.textContent = 'Gerar código para celular'; } }
  }
  $('mobile-new-code')?.addEventListener('click', gerarCodigoMobile);
  atualizarStatusMobile();

  window.verificarIA = async () => {
    if (!window.electron?.suitFinanceAiStatus) { setStatus(false, false, 'Recurso Electron indisponível'); return; }
    const status = await window.electron.suitFinanceAiStatus();
    setStatus(status.online, status.modelInstalled, status.message || (status.online ? status.model : 'Preparando IA local automaticamente'));
  };

  function renderProposal(data, sourceMessage = '') {
    propostaAtual = { ...data, _sourceMessage: sourceMessage };
    const card = document.createElement('div');
    card.className = 'ai-proposal';
    card.innerHTML = `
      <h4>Revisar lançamento antes de salvar</h4>
      <div class="form-grid">
        <div class="wide"><label>Descrição</label><input id="proposal-description" maxlength="140" /></div>
        <div><label>Valor (R$)</label><input id="proposal-amount" type="number" min="0.01" step="0.01" /></div>
        <div><label>Data</label><input id="proposal-date" type="date" /></div>
        <div><label>Movimentação</label><select id="proposal-intent"><option value="expense">Despesa</option><option value="income">Entrada</option></select></div>
        <div><label>Origem</label><select id="proposal-scope"><option value="business">Empresarial</option><option value="personal">Pessoal</option></select></div>
        <div class="wide"><label>Categoria</label><input id="proposal-category" maxlength="70" placeholder="Ex.: Energia, alimentação, peças" /></div>
        <div class="wide"><label><input id="proposal-paid" type="checkbox" style="width:auto;vertical-align:middle"> Já foi pago/recebido</label></div>
      </div>
      <div class="ai-proposal-actions"><button class="btn btn-primary" id="proposal-confirm">✓ Confirmar e registrar</button><button class="btn" id="proposal-cancel">Cancelar</button></div>`;
    messages.appendChild(card);
    $('proposal-description').value = data.description || '';
    $('proposal-amount').value = data.amount ?? '';
    $('proposal-date').value = data.date || hoje();
    $('proposal-intent').value = data.intent === 'income' ? 'income' : 'expense';
    $('proposal-scope').value = data.scope === 'personal' ? 'personal' : 'business';
    $('proposal-category').value = data.category || '';
    $('proposal-paid').checked = data.paid !== false;
    $('proposal-confirm').addEventListener('click', confirmarLancamento);
    $('proposal-cancel').addEventListener('click', () => { card.remove(); propostaAtual = null; appendMessage('Lançamento cancelado. Nenhuma alteração foi feita.'); });
    messages.scrollTop = messages.scrollHeight;
  }

  async function confirmarLancamento() {
    const description = $('proposal-description').value.trim();
    const amount = Number($('proposal-amount').value);
    const date = $('proposal-date').value;
    const intent = $('proposal-intent').value;
    const scope = $('proposal-scope').value;
    const category = $('proposal-category').value.trim();
    const paid = $('proposal-paid').checked;
    if (!description || !Number.isFinite(amount) || amount <= 0 || !date) {
      appendMessage('Confira a descrição, o valor e a data. O lançamento ainda não foi salvo.'); return;
    }
    $('proposal-confirm').disabled = true;
    $('proposal-confirm').textContent = 'Registrando...';
    let resultado;
    const id = `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;
    if (intent === 'expense') {
      const registro = {
        _id: id, data: date, descricao: description, valor: Math.round(amount*100)/100,
        pago: paid, status: paid ? 'pago' : 'pendente', tipo_saida: scope,
        categoria: category || 'Outras despesas', forma_pagamento: '', fornecedor: '',
        observacao: 'Lançamento criado pelo SUIT FINANCE AI', rateio: '', conta_id: '', conta_nome: '',
        origem_lancamento: 'suit_finance_ai'
      };
      resultado = await window.api.salvar('caixa_saida', registro);
    } else if (scope === 'business') {
      const registro = {
        _id: id, data: date, tipo: 'servico', descricao: description,
        venda: Math.round(amount*100)/100, custo: 0, lucro: Math.round(amount*100)/100,
        desconto: 0, taxa: 0, valor_liquido: Math.round(amount*100)/100,
        categoria: category || 'Outras receitas', forma_pagamento: '', observacao: 'Lançamento criado pelo SUIT FINANCE AI',
        recorrente: false, status: paid ? 'confirmado' : 'pendente', tipo_entrada_financeira: 'empresarial',
        origem_lancamento: 'suit_finance_ai'
      };
      resultado = await window.api.salvar('caixa_entrada', registro);
    } else {
      const registro = {
        _id: id, tipo: 'income', data: date, descricao: description,
        valor: Math.round(amount*100)/100, categoria: category || 'Outras receitas',
        status: paid ? 'recebido' : 'pendente', origem_lancamento: 'suit_finance_ai'
      };
      resultado = await window.api.salvar('finance_personal_transactions', registro);
    }
    if (resultado?.sucesso) {
      const sourceMessage = propostaAtual?._sourceMessage || description;
      const card = $('proposal-confirm').closest('.ai-proposal');
      card.remove(); propostaAtual = null;
      const memoria = category ? window.SuitFinanceMemory?.learn({ sourceText: sourceMessage, description, category, scope, intent }) : null;
      window.SuitFinanceMemory?.render();
      appendMessage(`Lançamento registrado com sucesso!\n${intent === 'expense' ? 'Despesa' : 'Entrada'}: ${description}\nValor: ${moeda(amount)}\nClassificação: ${scope === 'business' ? 'Empresarial' : 'Pessoal'}\nData: ${date}${memoria?.saved ? '\n\nTambém aprendi essa preferência neste computador.' : ''}`);
    } else {
      $('proposal-confirm').disabled = false;
      $('proposal-confirm').textContent = '✓ Confirmar e registrar';
      appendMessage(`Não foi possível salvar o lançamento: ${resultado?.erro || 'erro desconhecido'}. Nenhum sucesso foi presumido.`);
    }
  }

  async function responderConsulta(pergunta) {
    const [saidasR, entradasR, pessoalR] = await Promise.all([
      window.api.buscarComHistorico('caixa_saida'),
      window.api.buscarComHistorico('caixa_entrada'),
      window.api.buscar('finance_personal_transactions')
    ]);
    if (!saidasR?.sucesso || !entradasR?.sucesso || !pessoalR?.sucesso) {
      appendMessage('Não consegui consultar todas as movimentações. Verifique a conexão com o banco e tente novamente.'); return;
    }
    const now = new Date();
    const inicio = new Date(now.getFullYear(), now.getMonth(), 1);
    const fim = new Date(now.getFullYear(), now.getMonth()+1, 0, 23, 59, 59, 999);
    const parseDate = item => {
      const raw = String(item?.data || '').trim();
      if (!raw) return null;
      const parsed = window.parseDataSegura?.(raw) || new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw);
      return parsed && !isNaN(parsed.getTime()) ? parsed : null;
    };
    const dentro = item => { const d = parseDate(item); return d && d >= inicio && d <= fim; };
    const saidas = (saidasR.dados || []).filter(dentro);
    const entradas = (entradasR.dados || []).filter(dentro);
    const pessoal = (pessoalR.dados || []).filter(dentro);
    const total = arr => arr.reduce((sum,item)=>sum+Number(item.valor ?? item.venda ?? 0),0);
    const totalSaidas = total(saidas);
    const totalEmpresarialSaidas = total(saidas.filter(x=>x.tipo_saida !== 'pessoal'));
    const totalPessoalSaidas = total(saidas.filter(x=>x.tipo_saida === 'pessoal'));
    const totalEntradas = total(entradas);
    const totalPessoalEntradas = total(pessoal.filter(x=>x.tipo === 'income'));
    const q = String(pergunta || '').toLocaleLowerCase('pt-BR');
    const pedeDespesa = /gasto|despes|sa[ií]d|paguei|compr(ei|a)/i.test(q);
    const pedeEntrada = /fatur|receb|entrada|ganh|vendi|venda|receita/i.test(q);
    const pedeDetalhe = /quando|quais|qual|detalh|hist[oó]ric|lista|lan[cç]amento|discrimin|data|de\s+quando/i.test(q);
    const pedeAmbos = (pedeDespesa && pedeEntrada) || /tudo|completo|geral|junto/i.test(q);
    const fmtData = item => {
      const d = parseDate(item);
      return d ? d.toLocaleDateString('pt-BR') : String(item.data || 'Sem data');
    };
    const descricao = item => String(item.descricao || item.nome || item.categoria || 'Movimentação sem descrição');
    const valorItem = item => Number(item.valor ?? item.venda ?? item.valor_liquido ?? 0);
    const ordenar = arr => [...arr].sort((a,b) => (parseDate(a)?.getTime() || 0) - (parseDate(b)?.getTime() || 0));
    let resposta = `Resumo de ${inicio.toLocaleDateString('pt-BR')} a ${fim.toLocaleDateString('pt-BR')} (mês atual):\n`;
    if (pedeAmbos || (!pedeDespesa && !pedeEntrada)) {
      resposta += `\nFaturamento/entradas empresariais: ${moeda(totalEntradas)}\nDespesas empresariais: ${moeda(totalEmpresarialSaidas)}\nDespesas pessoais: ${moeda(totalPessoalSaidas)}\nEntradas pessoais registradas: ${moeda(totalPessoalEntradas)}\nSaldo empresarial do período (entradas menos despesas empresariais): ${moeda(totalEntradas-totalEmpresarialSaidas)}.`;
    } else if (pedeDespesa) {
      resposta += `\nDespesas totais registradas: ${moeda(totalSaidas)}\nEmpresariais: ${moeda(totalEmpresarialSaidas)}\nPessoais: ${moeda(totalPessoalSaidas)}.`;
    } else {
      resposta += `\nEntradas empresariais/faturamento registrado: ${moeda(totalEntradas)}\nEntradas pessoais registradas no agente: ${moeda(totalPessoalEntradas)}.`;
    }
    if (pedeDetalhe || pedeAmbos) {
      const mostrarSaidas = pedeAmbos || pedeDespesa;
      const mostrarEntradas = pedeAmbos || pedeEntrada;
      const linhas = [];
      if (mostrarSaidas) for (const item of ordenar(saidas)) linhas.push({ data: fmtData(item), tipo: 'DESPESA', descricao: descricao(item), valor: valorItem(item) });
      if (mostrarEntradas) for (const item of ordenar(entradas)) linhas.push({ data: fmtData(item), tipo: 'FATURAMENTO', descricao: descricao(item), valor: valorItem(item) });
      if (pedeAmbos) for (const item of ordenar(pessoal.filter(x=>x.tipo === 'income'))) linhas.push({ data: fmtData(item), tipo: 'ENTRADA PESSOAL', descricao: descricao(item), valor: valorItem(item) });
      linhas.sort((a,b) => {
        const [da,ma,ya] = a.data.split('/'); const [db,mb,yb] = b.data.split('/');
        return new Date(`${ya||'1900'}-${ma||'01'}-${da||'01'}`) - new Date(`${yb||'1900'}-${mb||'01'}-${db||'01'}`);
      });
      resposta += '\n\nLançamentos encontrados:';
      if (!linhas.length) resposta += '\nNão encontrei lançamentos detalhados desse tipo neste mês.';
      else {
        for (const item of linhas.slice(0,80)) resposta += `\n${item.data} • ${item.tipo} • ${item.descricao}: ${moeda(item.valor)}`;
        if (linhas.length > 80) resposta += `\nMostrando 80 de ${linhas.length} registros.`;
      }
    }
    resposta += `\n\nBase: ${saidas.length} despesas, ${entradas.length} entradas empresariais e ${pessoal.length} movimentações pessoais no mês. Valores refletem os registros encontrados no sistema, não uma apuração contábil.`;
    appendMessage(resposta);
  }

  async function enviarMensagem(text) {
    const message = String(text || '').trim();
    if (!message) return;
    appendMessage(message, 'user');
    $('ai-input').value = '';
    $('ai-send').disabled = true;
    $('ai-send').textContent = 'Aguarde...';
    try {
      const status = await window.electron.suitFinanceAiStatus();
      setStatus(status.online, status.modelInstalled, status.message || (status.online ? status.model : 'Preparando IA local automaticamente'));
      if (!status.online || !status.modelInstalled) {
        appendMessage(status.message || 'O SUIT TECH está preparando o Ollama e baixando o modelo de IA automaticamente. Aguarde alguns minutos e tente novamente.');
        return;
      }
      const result = await window.electron.suitFinanceAiInterpret(message);
      if (!result.sucesso) { appendMessage(result.erro || 'Não consegui interpretar a mensagem.'); return; }
      const data = result.interpretacao;
      const lembranca = window.SuitFinanceMemory?.apply(message, data);
      if (lembranca) appendMessage(`Usei uma preferência que você já confirmou: ${lembranca.category} / ${lembranca.scope === 'business' ? 'Empresarial' : 'Pessoal'}.`);
      const perguntaFinanceira = data.intent === 'question' || /\b(quanto|quais|qual|quando|mostra|ver|veja|consulte|consulta|hist[oó]rico|despesas|gastos|faturei|faturamento|recebi|entradas|sa[ií]das|saldo|relat[oó]rio)\b/i.test(message);
      if (perguntaFinanceira) { await responderConsulta(data.question || message); return; }
      if (!['expense','income'].includes(data.intent)) {
        appendMessage('Não consegui identificar se você está registrando uma entrada ou uma despesa. Diga, por exemplo: “Paguei R$ 80 de material para a loja” ou “Recebi R$ 300 por um serviço”.'); return;
      }
      if (!data.amount) appendMessage('Não identifiquei o valor. Você pode preencher o valor no cartão de revisão antes de confirmar.');
      if (data.scope === 'unknown') appendMessage('Não ficou claro se essa movimentação é empresarial ou pessoal. Escolha a classificação no cartão.');
      renderProposal(data, message);
    } catch (error) {
      appendMessage(`Erro ao conversar com o agente: ${error.message}`);
    } finally {
      $('ai-send').disabled = false;
      $('ai-send').textContent = 'Enviar ➤';
    }
  }

  $('ai-form').addEventListener('submit', event => { event.preventDefault(); enviarMensagem($('ai-input').value); });
  document.querySelectorAll('[data-example]').forEach(button => button.addEventListener('click', () => { $('ai-input').value = button.dataset.example; $('ai-input').focus(); }));
  verificarIA();
  // Atualiza o estado enquanto o runtime e o modelo são preparados no primeiro uso.
  setInterval(() => { if (document.visibilityState === 'visible') verificarIA().catch(() => {}); }, 8000);
})();
