(() => {
  const $ = id => document.getElementById(id);
  const TOKEN_KEY = 'suittech_mobile_token_v2';
  const DEVICE_KEY = 'suittech_mobile_device_v1';
  const EXPIRY_KEY = 'suittech_mobile_expiry_v1';
  let token = localStorage.getItem(TOKEN_KEY) || '';
  let deviceId = localStorage.getItem(DEVICE_KEY) || '';
  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(deviceId)) { deviceId = (window.crypto?.randomUUID?.() || ('dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36))).replace(/-/g,''); localStorage.setItem(DEVICE_KEY, deviceId); }
  const deviceName = /iPhone|iPad/i.test(navigator.userAgent) ? 'iPhone / iPad' : (/Android/i.test(navigator.userAgent) ? 'Android' : 'Dispositivo móvel');
  const setFeedback = (id, msg, type='') => { const el=$(id); el.textContent=msg; el.className='feedback '+type; };
  async function api(path, options={}) {
    const headers = { ...(options.headers||{}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body) headers['Content-Type']='application/json';
    const response = await fetch(path,{...options,headers,cache:'no-store'});
    const data = await response.json().catch(()=>({sucesso:false,erro:'Resposta inválida do computador.'}));
    if (!response.ok) throw new Error(data.erro || `Erro ${response.status}`);
    return data;
  }
  function showApp(connected) {
    $('pair-screen').hidden=connected; $('app-screen').hidden=!connected;
    $('connection').textContent=connected?'Conectado':'Desconectado'; $('connection').classList.toggle('online',connected);
  }
  async function verifySession() {
    if (!token) { showApp(false); return; }
    try { const s=await api('/api/mobile/status'); if(s.expiraEm) localStorage.setItem(EXPIRY_KEY,String(s.expiraEm)); const exp=Number(localStorage.getItem(EXPIRY_KEY)||s.expiraEm||0); $('trusted-note').textContent='🔒 Dispositivo confiável até '+(exp?new Date(exp).toLocaleDateString('pt-BR'):'30 dias')+' • Conexão privada'; showApp(true); }
    catch (_) { token=''; localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(EXPIRY_KEY); showApp(false); }
  }
  $('pair-btn').addEventListener('click', async () => {
    const codigo=$('pair-code').value.replace(/\D/g,'');
    if(codigo.length!==6){setFeedback('pair-error','Digite o código de 6 números.','error');return;}
    $('pair-btn').disabled=true; $('pair-btn').textContent='Conectando...';
    try { const r=await api('/api/mobile/pair',{method:'POST',body:JSON.stringify({codigo,deviceId,deviceName})}); token=r.token; localStorage.setItem(TOKEN_KEY,token); localStorage.setItem(EXPIRY_KEY,String(r.expiraEm)); $('trusted-note').textContent='🔒 Dispositivo confiável até '+new Date(r.expiraEm).toLocaleDateString('pt-BR')+' • Conexão privada'; setFeedback('pair-error','Dispositivo confiável por 30 dias.','ok'); showApp(true); }
    catch(e){setFeedback('pair-error',e.message,'error');}
    finally{$('pair-btn').disabled=false;$('pair-btn').textContent='Conectar dispositivo';}
  });
  $('logout').addEventListener('click',async()=>{try{await api('/api/mobile/logout',{method:'POST'});}catch(_){} token='';localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(EXPIRY_KEY);showApp(false);});
  document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>{
    document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b===btn));
    $('tab-novo').hidden=btn.dataset.tab!=='novo';$('tab-orcamento').hidden=btn.dataset.tab!=='orcamento';$('tab-financeiro').hidden=btn.dataset.tab!=='financeiro';$('tab-buscar').hidden=btn.dataset.tab!=='buscar'; if(btn.dataset.tab==='orcamento') loadBudgetClients(); if(btn.dataset.tab==='financeiro') loadFinanceSummary();
  }));
  $('customer-form').addEventListener('submit',async e=>{
    e.preventDefault(); const btn=$('save-customer');btn.disabled=true;btn.textContent='Salvando...';
    const dados={nome:$('nome').value.trim(),telefone:$('telefone').value.trim(),cpf:$('cpf').value.trim(),email:$('email').value.trim(),endereco:$('endereco').value.trim()};
    try{const r=await api('/api/mobile/clientes',{method:'POST',body:JSON.stringify(dados)});setFeedback('save-feedback',`Cliente ${r.dados.nome} cadastrado com sucesso no SUIT TECH.`,'ok');$('customer-form').reset();$('voice-command').value='';}
    catch(err){setFeedback('save-feedback',err.message,'error');}
    finally{btn.disabled=false;btn.textContent='Salvar cliente no SUIT TECH';}
  });
  async function searchClients(){const q=$('search').value.trim();$('results').innerHTML='<p class="hint">Consultando...</p>';try{const r=await api('/api/mobile/clientes?q='+encodeURIComponent(q));if(!r.dados.length){$('results').innerHTML='<p class="hint">Nenhum cliente encontrado.</p>';return;} $('results').replaceChildren(...r.dados.map(c=>{const el=document.createElement('div');el.className='client';const name=document.createElement('strong');name.textContent=c.nome||'Sem nome';const detail=document.createElement('span');detail.textContent=[c.telefone,c.email,c.cpf].filter(Boolean).join(' · ');el.append(name,detail);return el;}));}catch(e){$('results').textContent=e.message;}}
  $('search-btn').addEventListener('click',searchClients);$('search').addEventListener('keydown',e=>{if(e.key==='Enter')searchClients();});
  let budgetClientsLoaded = false;
  async function loadBudgetClients(){
    const select=$('budget-client'); select.innerHTML='<option value="">Carregando clientes...</option>';
    try{const r=await api('/api/mobile/clientes');const clients=r.dados||[];select.replaceChildren();const first=document.createElement('option');first.value='';first.textContent='Selecione um cliente';select.append(first);clients.sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR')).forEach(c=>{const o=document.createElement('option');o.value=c._id;o.textContent=(c.nome||'Sem nome')+(c.telefone?' · '+c.telefone:'');select.append(o);});budgetClientsLoaded=true;if(!clients.length){const o=document.createElement('option');o.value='';o.textContent='Cadastre um cliente na aba Cliente primeiro';select.append(o);}}catch(e){select.innerHTML='<option value="">Erro ao carregar clientes</option>';setFeedback('budget-feedback',e.message,'error');}
  }
  function updateBudgetTotal(){const labor=Number($('budget-labor').value)||0;const extra=Number($('budget-extra').value)||0;$('budget-total').textContent=(labor+extra).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});}
  $('budget-labor').addEventListener('input',updateBudgetTotal);$('budget-extra').addEventListener('input',updateBudgetTotal);
  $('budget-form').addEventListener('submit',async e=>{
    e.preventDefault();const btn=$('save-budget');btn.disabled=true;btn.textContent='Salvando orçamento...';
    const dados={clienteId:$('budget-client').value,aparelho:$('budget-device').value,marca:$('budget-brand').value.trim(),modelo:$('budget-model').value.trim(),serie:$('budget-serial').value.trim(),cor:$('budget-color').value.trim(),defeito:$('budget-problem').value.trim(),servico:$('budget-service').value.trim(),mao_obra:Number($('budget-labor').value),extras:Number($('budget-extra').value||0),diagnostico:$('budget-notes').value.trim()};
    try{const r=await api('/api/mobile/orcamentos',{method:'POST',body:JSON.stringify(dados)});setFeedback('budget-feedback',`Orçamento ${r.dados.os||''} salvo com sucesso no SUIT TECH. Status: pendente. Total: ${(Number(r.dados.valor)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}.`,'ok');$('budget-form').reset();$('budget-extra').value='0';updateBudgetTotal();await loadBudgetClients();}
    catch(err){setFeedback('budget-feedback',err.message,'error');}
    finally{btn.disabled=false;btn.textContent='Salvar orçamento no SUIT TECH';}
  });
  const money = value => Number(value || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  function financeMessage(text, who='assistant') { const el=document.createElement('div');el.className='finance-msg '+who;el.textContent=text;$('finance-messages').append(el);$('finance-messages').scrollTop=$('finance-messages').scrollHeight;return el; }
  async function loadFinanceSummary(){
    try{const r=await api('/api/mobile/finance/summary');const x=r.totais;$('sum-income').textContent=money(x.entradasEmpresariais);$('sum-expense').textContent=money(x.despesasEmpresariais);$('sum-balance').textContent=money(x.saldoOperacional);$('sum-period').textContent=r.periodo+' · '+x.quantidadeEntradas+' entradas · '+x.quantidadeDespesas+' despesas';}
    catch(e){$('finance-feedback').textContent='Não foi possível consultar o caixa: '+e.message;}
  }
  function renderFinanceProposal(data, source){
    const card=document.createElement('div');card.className='finance-proposal';
    const heading=document.createElement('strong');heading.textContent='Revise antes de registrar';card.append(heading);
    const fields=[['Descrição','description',data.description||'text'],['Valor (R$)','amount',data.amount??''],['Data','date',data.date||new Date().toISOString().slice(0,10)],['Categoria','category',data.category||'']];
    const controls={};
    for(const [label,key,value] of fields){const wrap=document.createElement('label');wrap.textContent=label;const input=document.createElement('input');input.value=String(value);input.type=key==='amount'?'number':key==='date'?'date':'text';if(key==='amount'){input.min='0.01';input.step='0.01';}input.maxLength=key==='description'?140:70;wrap.append(input);card.append(wrap);controls[key]=input;}
    const typeLabel=document.createElement('label');typeLabel.textContent='Movimentação';const type=document.createElement('select');[['expense','Despesa'],['income','Entrada']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;type.append(o);});type.value=data.intent==='income'?'income':'expense';typeLabel.append(type);card.append(typeLabel);controls.intent=type;
    const scopeLabel=document.createElement('label');scopeLabel.textContent='Classificação';const scope=document.createElement('select');[['business','Empresarial'],['personal','Pessoal']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;scope.append(o);});scope.value=data.scope==='personal'?'personal':'business';scopeLabel.append(scope);card.append(scopeLabel);controls.scope=scope;
    const paidLabel=document.createElement('label');const paid=document.createElement('input');paid.type='checkbox';paid.checked=data.paid!==false;paidLabel.append(paid,document.createTextNode(' Já foi pago/recebido'));card.append(paidLabel);controls.paid=paid;
    const actions=document.createElement('div');actions.className='finance-actions';const confirm=document.createElement('button');confirm.className='primary';confirm.type='button';confirm.textContent='Confirmar e registrar';const cancel=document.createElement('button');cancel.className='secondary';cancel.type='button';cancel.textContent='Cancelar';actions.append(confirm,cancel);card.append(actions);$('finance-messages').append(card);
    cancel.addEventListener('click',()=>{card.remove();financeMessage('Lançamento cancelado. Nada foi salvo.');});
    confirm.addEventListener('click',async()=>{const payload={description:controls.description.value.trim(),amount:Number(controls.amount.value),date:controls.date.value,category:controls.category.value.trim(),intent:controls.intent.value,scope:controls.scope.value,paid:controls.paid.checked};confirm.disabled=true;confirm.textContent='Registrando...';try{const saved=await api('/api/mobile/finance/confirm',{method:'POST',body:JSON.stringify(payload)});card.remove();financeMessage(`${payload.intent==='expense'?'Despesa':'Entrada'} registrada com sucesso.\n${payload.description}\n${money(payload.amount)} · ${payload.scope==='business'?'Empresarial':'Pessoal'} · ${payload.date}`);await loadFinanceSummary();}catch(e){confirm.disabled=false;confirm.textContent='Confirmar e registrar';financeMessage('Não foi possível salvar: '+e.message);}});
    $('finance-messages').scrollTop=$('finance-messages').scrollHeight;
  }
  async function sendFinanceMessage(raw){const msg=String(raw||'').trim();if(!msg)return;financeMessage(msg,'user');$('finance-input').value='';$('finance-send').disabled=true;$('finance-send').textContent='A IA está analisando...';try{const r=await api('/api/mobile/finance/interpret',{method:'POST',body:JSON.stringify({mensagem:msg})});const d=r.interpretacao;if(d.intent==='question'){const summary=await api('/api/mobile/finance/summary');const x=summary.totais;const q=(d.question||msg).toLowerCase();let answer=`Resumo de ${summary.periodo}:\n`;if(/gasto|despes|sa[ií]d|paguei/.test(q))answer+=`Despesas totais: ${money(x.despesasTotais)}\nEmpresariais: ${money(x.despesasEmpresariais)}\nPessoais: ${money(x.despesasPessoais)}.`;else if(/entrou|receb|fatur|entrada|ganh/.test(q))answer+=`Entradas empresariais: ${money(x.entradasEmpresariais)}\nEntradas pessoais: ${money(x.entradasPessoais)}.`;else answer+=`Entradas empresariais: ${money(x.entradasEmpresariais)}\nDespesas empresariais: ${money(x.despesasEmpresariais)}\nDespesas pessoais: ${money(x.despesasPessoais)}\nEntradas pessoais: ${money(x.entradasPessoais)}\nSaldo operacional empresarial: ${money(x.saldoOperacional)}.`;answer+=`\n\nBase: ${x.quantidadeEntradas} entradas, ${x.quantidadeDespesas} despesas e ${x.quantidadePessoais} movimentações pessoais. Valores conforme os registros do sistema.`;financeMessage(answer);return;}if(!['expense','income'].includes(d.intent)){financeMessage('Não consegui identificar a movimentação. Diga, por exemplo: “Recebi R$ 300 por um serviço” ou “Paguei R$ 80 em material para a loja”.');return;}if(!d.amount)financeMessage('Não identifiquei o valor. Você poderá preencher no cartão de revisão.');if(d.scope==='unknown')financeMessage('Não ficou claro se é empresarial ou pessoal. Escolha no cartão de revisão.');renderFinanceProposal(d,msg);}catch(e){financeMessage('Erro no SUIT FINANCE AI: '+e.message);}finally{$('finance-send').disabled=false;$('finance-send').textContent='Enviar para o SUIT FINANCE AI';}}
  $('finance-form').addEventListener('submit',e=>{e.preventDefault();sendFinanceMessage($('finance-input').value);});
  $('finance-refresh').addEventListener('click',loadFinanceSummary);
  $('finance-mic').addEventListener('click',()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){financeMessage('Ditado não disponível neste navegador. Use o microfone do teclado do iPhone.');return;}const rec=new SR();rec.lang='pt-BR';rec.interimResults=false;rec.onresult=e=>{$('finance-input').value=($('finance-input').value+' '+e.results[0][0].transcript).trim();};rec.onerror=()=>financeMessage('Não foi possível captar a voz. Verifique a permissão do microfone.');rec.start();});
  function parseVoice(){const raw=$('voice-command').value.trim();if(!raw)return;let text=raw.replace(/^cadastrar (um )?cliente\s*/i,'').replace(/^cliente\s*/i,'');
    const phone=text.match(/(?:telefone|celular|whatsapp)\s*[:=-]?\s*([+()\d .-]{8,22})/i);const cpf=text.match(/cpf\s*[:=-]?\s*([\d.-]{11,14})/i);const email=text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i);const address=text.match(/(?:endereço|endereco|rua)\s*[:=-]?\s*(.+)$/i);
    if(phone){$('telefone').value=phone[1].trim();text=text.replace(phone[0],' ');}if(cpf){$('cpf').value=cpf[1];text=text.replace(cpf[0],' ');}if(email){$('email').value=email[0];text=text.replace(email[0],' ');}if(address){$('endereco').value=address[1].trim();text=text.replace(address[0],' ');}text=text.replace(/[;,]+/g,' ').replace(/\s+/g,' ').trim().replace(/^,|,$/g,'');if(text && !$('nome').value)$('nome').value=text;
    setFeedback('save-feedback','Confira os campos preenchidos e toque em Salvar.','ok');
  }
  $('parse-voice').addEventListener('click',parseVoice);
  $('mic').addEventListener('click',()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){setFeedback('save-feedback','Ditado por voz não está disponível neste navegador. Use o teclado por voz do celular.','error');return;}const rec=new SR();rec.lang='pt-BR';rec.interimResults=false;rec.maxAlternatives=1;$('mic').classList.add('listening');rec.onresult=e=>{$('voice-command').value=($('voice-command').value+' '+e.results[0][0].transcript).trim();};rec.onerror=()=>setFeedback('save-feedback','Não foi possível captar a voz. Verifique a permissão do microfone.','error');rec.onend=()=>$('mic').classList.remove('listening');rec.start();});
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  verifySession();
})();
