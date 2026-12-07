import*as R from '../export/reports.js';import*as B from '../export/backup.js';import*as M from '../domain/money.js';import*as QB from '../services/quick-backup.js';import{save}from '../export/lib.js';import{unwatch}from '../core/live.js';import{todayISO}from '../domain/due.js';import{icon}from './icons.js';import{filePicker,when}from './kit.js';import*as G from '../services/google-drive.js';
const dBR=s=>s?s.split('-').reverse().join('/'):'—';
const top=(h,page,t,back)=>h('header',{class:'top','data-page':page},
  h('div',{class:'head'},h('button',{type:'button',class:'iconbtn back','aria-label':'Voltar',onclick:back},icon('back',20)),h('h1',{},t)));
const fld=(h,id,l,el,full)=>h('div',{class:'field'+(full?' field--full':'')},h('label',{for:id},l),el);
export function reportsView(X){
  unwatch();const{h,show,home}=X;let mode='month',kind='debts';
  const err=h('p',{class:'error',role:'alert'}),paper=h('div',{class:'report port',role:'region','aria-label':'Pré-visualização do relatório'});
  const dayI=h('input',{id:'pd',type:'date',value:todayISO()}),monI=h('input',{id:'pn',type:'month',value:todayISO().slice(0,7)}),dv=fld(h,'pd','Data',dayI),mv=fld(h,'pn','Mês',monI);dv.hidden=true;
  const dueDay=h('select',{id:'pdd'},...Array.from({length:31},(_,i)=>{const d=i+1;return h('option',{value:d,selected:d===Number(todayISO().slice(8,10))},`Dia ${String(d).padStart(2,'0')}`)}));
  const dueDayField=fld(h,'pdd','Dia de vencimento',dueDay);dueDayField.hidden=true;
  const pm=h('select',{id:'pm',onchange:e=>{mode=e.target.value;dv.hidden=kind==='due-day'||mode!=='day';mv.hidden=kind==='due-day'||mode!=='month'}});
  const typeSelect=h('select',{id:'rt',onchange:e=>{kind=e.target.value;syncPeriodOptions();dv.hidden=kind==='due-day'||mode!=='day';mv.hidden=kind==='due-day'||mode!=='month';dueDayField.hidden=kind!=='due-day';pm.parentElement.hidden=kind==='due-day';paper.replaceChildren()}},h('option',{value:'debts'},'Dívidas e movimentações'),h('option',{value:'installments'},'Parcelamentos'),h('option',{value:'due-day'},'Lista por dia de vencimento'));
  const syncPeriodOptions=()=>{pm.replaceChildren(h('option',{value:'month'},kind==='installments'?'Início do parcelamento no mês':'Movimentações do mês'),h('option',{value:'day'},kind==='installments'?'Início do parcelamento no dia':'Movimentações do dia'));pm.value=mode};
  syncPeriodOptions();
  const po=h('select',{id:'po'},h('option',{value:'port'},'Retrato (A4)'),h('option',{value:'land'},'Paisagem (A4)'));
  const period=()=>{const value=mode==='day'?dayI.value:monI.value;if(!value)throw new Error('Selecione o período.');return{mode,value}};
  const run=fn=>async()=>{err.textContent='';try{await fn()}catch(x){err.textContent=x.message}};
  const report=(p,d)=>[h('h1',{},'SCIPIONE CRED'),h('p',{},h('strong',{},'Relatório de dívidas'),` — ${R.label(p)}`),h('p',{},`Gerado em ${new Date().toLocaleString('pt-BR')}`),
    d.debts.length?h('div',{},h('p',{class:'report-hint'},'Deslize a tabela para o lado para ver todas as colunas.'),h('div',{class:'tw'},h('table',{},
      h('colgroup',{},...['client','interest','principal','rate','date','notes'].map(c=>h('col',{class:'c-'+c}))),
      h('thead',{},h('tr',{},...[['Nome do cliente',''],['Juros valor no mês','n'],['Valor emprestado','n'],['%','n'],['Data',''],['Observações','']].map(([t,c])=>h('th',{class:c},t)))),
      h('tbody',{},d.debts.map(x=>h('tr',{},h('td',{},x.client),h('td',{class:'n'},M.brl(x.interest)),h('td',{class:'n'},M.brl(x.principal)),h('td',{class:'n'},M.rate(x.rate)),h('td',{},dBR(x.due)),h('td',{},x.notes||x.description)))),
      h('tfoot',{},h('tr',{},h('td',{},`Total (${d.debts.length})`),h('td',{class:'n'},M.brl(d.interest)),h('td',{class:'n'},M.brl(d.principal)),h('td',{colspan:3})))))):h('p',{},'Nenhuma dívida registrada neste período.'),
    h('p',{},'Data: vencimento de cada dívida.')];
  const installmentReport=(p,d)=>{
    const counts=R.installmentReportCounts(d.plans);
    const pageSize=globalThis.matchMedia?.('(max-width: 600px)').matches?3:globalThis.matchMedia?.('(max-width: 1024px)').matches?6:10;
    const pageCount=Math.max(1,Math.ceil(d.plans.length/pageSize));let currentPage=1;
    const sections=d.plans.map((plan,index)=>{
      const page=Math.floor(index/pageSize)+1;
      const table=h('table',{},
        h('thead',{},h('tr',{},h('th',{},'Parcela'),h('th',{class:'n'},'Valor'),h('th',{},'Vencimento'),h('th',{},'Situação'))),
        h('tbody',{},...(plan.items||[]).map(item=>h('tr',{},h('td',{},`${item.number}/${plan.count}`),h('td',{class:'n'},M.brl(item.amountCents)),h('td',{},dBR(item.dueDate)),h('td',{},item.paidAt?'Paga':'Em aberto')))),
        index===d.plans.length-1?h('tfoot',{},h('tr',{},
          h('td',{colspan:3},`Total atual em aberto · ${counts.plans} ${counts.plans===1?'parcelamento':'parcelamentos'} · ${counts.items} ${counts.items===1?'parcela':'parcelas'}`),
          h('td',{class:'n'},M.brl(counts.outstandingCents))
        )):null
      );
      return h('section',{class:'report-plan','data-report-page':page,hidden:page!==1},
        h('h2',{},`${plan.clientName} · ${plan.debt?.description||'—'}`),
        h('p',{},`${plan.count} ${plan.count===1?'parcela':'parcelas'} · Início: ${dBR(plan.startDate)} · 1º vencimento: ${dBR(plan.firstDueDate)}`),
        h('div',{class:'tw'},table)
      );
    });
    const pageStatus=h('span',{class:'report-page-status','aria-live':'polite'});
    const previous=h('button',{type:'button',class:'ghost report-page-button',onclick:()=>{currentPage=Math.max(1,currentPage-1);paintPage()}},'Anterior');
    const next=h('button',{type:'button',class:'ghost report-page-button',onclick:()=>{currentPage=Math.min(pageCount,currentPage+1);paintPage()}},'Próxima');
    const pageControls=h('nav',{class:'report-page-controls','aria-label':'Paginação dos parcelamentos',hidden:pageCount<=1},previous,pageStatus,next);
    const paintPage=()=>{
      for(const section of sections)section.hidden=Number(section.getAttribute('data-report-page'))!==currentPage;
      previous.disabled=currentPage===1;next.disabled=currentPage===pageCount;
      pageStatus.textContent=`Página ${currentPage} de ${pageCount} · ${Math.min(pageSize,d.plans.length-(currentPage-1)*pageSize)} parcelamentos nesta página`;
    };
    paintPage();
    return[
      h('h1',{},'SCIPIONE CRED'),
      h('p',{},h('strong',{},'Relatório de parcelamentos'),` — ${R.label(p)}`),
      h('p',{},`Gerado em ${new Date().toLocaleString('pt-BR')}`),
      d.plans.length?h('div',{},h('p',{class:'report-hint'},'Deslize cada tabela para o lado para ver todas as colunas.'),pageControls,...sections):h('p',{},'Nenhum parcelamento em aberto iniciado neste período.'),
      h('p',{},'Período considerado: início do parcelamento.')
    ];
  };
  const dueDayReport=d=>{
    const rows=d.entries.map((e,i)=>h('tr',{},
      h('td',{},`${i+1}º`),h('td',{},e.client),h('td',{},dBR(e.dueDate)),
      h('td',{},e.isInstallment?'(Parcela)':'Dívida normal'),h('td',{class:'due-value'},M.brl(e.cents))));
    const table=h('table',{class:'due-day-table'},
      h('colgroup',{},...['due-number','due-client','due-date','due-kind','due-value'].map(c=>h('col',{class:c}))),
      h('thead',{},h('tr',{},h('th',{},'Nº'),h('th',{},'Nome do cliente'),h('th',{},'Vencimento'),h('th',{},'Tipo'),h('th',{class:'due-value'},'Valor'))),
      h('tbody',{},...rows),
      h('tfoot',{},h('tr',{},
        h('td',{colspan:4},`Total (${d.entries.length} ${d.entries.length===1?'vencimento':'vencimentos'})`),
        h('td',{class:'due-value'},M.brl(R.dueDayTotalCents(d.entries)))
      ))
    );
    return[
      h('h1',{},'SCIPIONE CRED'),
      h('p',{},h('strong',{},'Lista por vencimento'),` — Dia ${String(d.day).padStart(2,'0')}`),
      h('p',{},`Gerado em ${new Date().toLocaleString('pt-BR')}`),
      d.entries.length?h('div',{},
        h('p',{class:'report-hint'},'Deslize a tabela para o lado para ver todas as colunas.'),
        h('div',{class:'tw'},table)):
        h('p',{},'Nenhum vencimento encontrado para este dia.'),
      h('p',{class:'due-day-note'},'Nas dívidas normais, o valor corresponde aos juros mensais. Para cada cliente com parcelas, é exibida apenas a parcela de vencimento mais próximo que corresponde ao dia escolhido.')
    ];
  };
  show(top(h,'reports','Relatórios',home),
    h('section',{class:'card'},h('h2',{},'Período e formato'),
      h('div',{class:'form-grid'},fld(h,'rt','Tipo de relatório',typeSelect),fld(h,'pm','Período',pm),dv,mv,dueDayField,fld(h,'po','Orientação da impressão',po,true)),
      h('div',{class:'actions actions--grid'},
        h('button',{class:'primary span-2',onclick:run(async()=>{const d=kind==='due-day'?await R.loadDueDay(dueDay.value):null,p=kind==='due-day'?null:period(),data=kind==='debts'?await R.load(p):kind==='installments'?await R.loadInstallments(p):d;paper.className='report '+po.value;paper.replaceChildren(...(kind==='debts'?report(p,data):kind==='installments'?installmentReport(p,data):dueDayReport(data)))})},'Visualizar relatório'),
        h('button',{onclick:run(async()=>{const d=kind==='due-day'?await R.loadDueDay(dueDay.value):null,p=kind==='due-day'?null:period(),data=kind==='debts'?await R.load(p):kind==='installments'?await R.loadInstallments(p):d;
          if(kind==='debts'?!data.debts.length&&!data.moves.length:kind==='installments'?!data.plans.length:!data.entries.length)throw new Error('Nenhum registro neste período.');
          const bytes=kind==='debts'?await R.xlsxBytes(data):kind==='installments'?await R.installmentsXlsxBytes(data):await R.dueDayXlsx(data),name=kind==='debts'?`scipione-cred-${p.value}.xlsx`:kind==='installments'?`scipione-cred-parcelamentos-${p.value}.xlsx`:`scipione-cred-lista-dia-${String(data.day).padStart(2,'0')}.xlsx`;
          save(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name)})},'Exportar Excel'),
        h('button',{onclick:run(async()=>{if(!paper.childElementCount)throw new Error('Visualize o relatório antes de imprimir.');paper.className='report '+po.value;print()})},'Imprimir')),
      err),paper);
}
export function backupView(X){
  unwatch();const{h,show,home}=X;let parsed=null;
  const err=h('p',{class:'error',role:'alert'}),ok=h('p',{class:'info',role:'status'}),clear=()=>{err.textContent=ok.textContent=''};
  const enc=h('input',{id:'be',type:'checkbox',checked:true}),pw=h('input',{id:'bp',type:'password',autocomplete:'new-password'}),pw2=h('input',{id:'bp2',type:'password',autocomplete:'new-password'});
  const bp=fld(h,'bp','Senha do backup',pw),bp2=fld(h,'bp2','Repita a senha do backup',pw2);
  enc.onchange=()=>{bp.hidden=bp2.hidden=!enc.checked};
  const gen=h('button',{class:'primary',onclick:async()=>{clear();try{let pass=null;
    if(enc.checked){if(pw.value.length<8)throw new Error('A senha do backup deve ter ao menos 8 caracteres.');if(pw.value!==pw2.value)throw new Error('As senhas do backup não coincidem.');pass=pw.value}
    else if(!confirm('Este backup NÃO será criptografado: conterá todos os dados e documentos em formato legível. Continuar?'))return;
    gen.disabled=true;const z=await B.createBackup(pass),st=new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
    save(new Blob([z],{type:'application/zip'}),`scipione-cred-backup-${st}${pass?'-criptografado':''}.zip`);pw.value=pw2.value='';
    ok.textContent=pass?'Backup criptografado gerado. Sem a senha do backup não é possível restaurá-lo.':'Backup gerado, sem criptografia.'}catch(x){err.textContent=x.message}finally{gen.disabled=false}}},'Gerar backup');
  const file=h('input',{id:'rf',type:'file',accept:'.zip,application/zip'}),rpw=h('input',{id:'rp',type:'password',autocomplete:'off'}),info=h('div');
  const check=h('button',{onclick:async()=>{clear();parsed=null;info.replaceChildren();check.disabled=true;try{const f=file.files[0];if(!f)throw new Error('Selecione o arquivo de backup.');
    parsed=await B.readBackup(new Uint8Array(await f.arrayBuffer()),rpw.value||undefined);const c=parsed.manifest.counts,mode=h('select',{id:'rm'},h('option',{value:'merge'},'Mesclar com os dados atuais'),h('option',{value:'replace'},'Substituir tudo'));
    const go=h('button',{class:'primary',onclick:async()=>{clear();const rep=mode.value==='replace';
      if(!confirm(rep?'ATENÇÃO: todos os clientes, dívidas, documentos e histórico atuais serão APAGADOS e substituídos pelo backup. Se necessário, gere um backup do estado atual antes. Continuar?':'Os dados do backup serão adicionados. Clientes com o mesmo CPF/CNPJ não serão duplicados. Continuar?'))return;
      go.disabled=true;try{const s=await B.restore(parsed.data,mode.value);ok.textContent=`Restauração concluída: ${s.clients} cliente(s), ${s.debts} dívida(s), ${s.documents} documento(s), ${s.history} registro(s) de histórico e ${s.installment_plans||0} parcelamento(s).`;info.replaceChildren();parsed=null}catch(x){err.textContent='Nada foi alterado. '+x.message;go.disabled=false}}},'Restaurar');
    info.replaceChildren(h('p',{},`Backup de ${new Date(parsed.manifest.createdAt).toLocaleString('pt-BR')}: ${c.clients} cliente(s), ${c.debts} dívida(s), ${c.documents} documento(s), ${c.history} registro(s) de histórico e ${c.installment_plans||0} parcelamento(s). Integridade verificada.`),fld(h,'rm','Modo de restauração',mode),h('div',{class:'actions'},go))}
    catch(x){err.textContent=x.message}finally{check.disabled=false}}},'Verificar arquivo');

  // Google Drive: um segundo destino, com autenticação e lista próprias. O fluxo local acima não é alterado.
  const dErr=h('p',{class:'error',role:'alert'}),dOk=h('p',{class:'info',role:'status'}),driveBody=h('div',{class:'drive-body'});
  const driveStatus=h('span',{class:'badge'},'Configuração necessária');
  let driveFiles=[],driveParsed=null;
  const clearDrive=()=>{dErr.textContent=dOk.textContent=''};
  function driveFail(x){
    const msg=x?.message||'Erro inesperado.';
    if(!G.isConnected())renderDrive();
    dErr.textContent=msg;dOk.textContent='';
    dErr.scrollIntoView({behavior:'smooth',block:'center'});
  }
  function renderDrive(){
    const st=G.status();
    driveStatus.textContent=st.connected?'Conectado':st.configured?'Pronto para conectar':'Configuração necessária';
    driveStatus.className='badge '+(st.connected?'ok':st.configured?'soon':'');
    if(driveBody.contains(document.activeElement))document.activeElement.blur();
    driveBody.replaceChildren();
    driveBody.append(h('p',{class:'muted'},'Backup e restauração na nuvem, com verificação de integridade. O backup local acima continua funcionando exatamente como antes.'));
    if(st.clientId!==G.defaultConfig().clientId)
      driveBody.append(
        h('p',{class:'error'},'Este navegador está usando um cliente OAuth importado diferente do cliente atual do app. Se você trocou o clientId no projeto, remova o JSON antigo para usar o cliente atual.'),
        h('div',{class:'actions'},h('button',{class:'primary',type:'button',onclick:()=>{G.disconnect();G.clearConfig();clearDrive();dOk.textContent='Cliente OAuth atual do projeto ativado.';renderDrive()}},'Usar cliente atual'))
      );

    if(!st.configured){
      const message=st.type==='installed'
        ?'O JSON fornecido é de um cliente OAuth de aplicativo instalado, que o Google não aceita no navegador. Para usar o Drive, crie um cliente do tipo “Aplicativo da Web” no Google Cloud, autorize a origem deste site e importe o JSON dele.'
        :'Importe o JSON de um cliente OAuth do tipo “Aplicativo da Web”. O client_secret não é usado nem armazenado.';
      const cfg=h('input',{id:'gcfg',type:'file',accept:'.json,application/json,text/json'});
      cfg.addEventListener('change',async()=>{
        clearDrive();const f=cfg.files[0];if(!f)return;
        try{const c=await G.importConfig(await f.text());dOk.textContent=`Cliente OAuth configurado${c.projectId?` (${c.projectId})`:''}.`;renderDrive();G.preload()}
        catch(x){dErr.textContent=x.message}
      });
      driveBody.append(
        h('p',{class:'muted'},message),
        filePicker(h,cfg,'Selecionar JSON do Google Cloud'),
        h('p',{class:'muted small'},'O aplicativo usa apenas o ID público do cliente e o escopo drive.file. Nenhum segredo é copiado para o projeto.'),
        h('div',{class:'actions'},h('a',{class:'btn ghost',href:'https://console.cloud.google.com/apis/credentials',target:'_blank',rel:'noopener noreferrer'},'Abrir Google Cloud'))
      );
      return;
    }

    if(!st.originListed)driveBody.append(h('p',{class:'error'},`A origem ${st.origin} não está autorizada neste cliente OAuth. Adicione-a em “Origens JavaScript autorizadas” no Google Cloud.`));
    const connectBtn=h('button',{class:st.connected?'ghost':'primary',type:'button',onclick:async()=>{
      clearDrive();connectBtn.disabled=true;
      try{
        if(G.isConnected()){G.disconnect();dOk.textContent='Conta Google desconectada.';renderDrive();return}
        await G.connect();dOk.textContent='Conta Google conectada. O Drive está pronto para receber backups.';renderDrive();
      }catch(x){driveFail(x)}finally{connectBtn.disabled=false}
    }},st.connected?'Desconectar':'Conectar Google Drive');
    const actions=h('div',{class:'actions'},connectBtn,
      h('button',{class:'ghost',type:'button',onclick:()=>{if(confirm('Remover a configuração do Google Drive deste navegador? Os backups que já estão no Drive não serão apagados.')){G.disconnect();G.clearConfig();clearDrive();renderDrive()}}},'Trocar configuração'));
    driveBody.append(actions);
    if(!st.connected&&!G.isReady()){
      const label=connectBtn.textContent;
      connectBtn.disabled=true;
      connectBtn.setAttribute('aria-busy','true');
      connectBtn.textContent='Preparando Google...';
      G.preload().then(()=>{
        if(!connectBtn.isConnected)return;
        connectBtn.disabled=false;
        connectBtn.removeAttribute('aria-busy');
        connectBtn.textContent=label;
      }).catch(()=>{
        if(!connectBtn.isConnected)return;
        connectBtn.disabled=false;
        connectBtn.removeAttribute('aria-busy');
        connectBtn.textContent=label;
      });
    }
    if(!st.connected){
      driveBody.append(h('p',{class:'muted'},'Conecte sua conta Google para enviar e restaurar backups. O acesso fica limitado aos arquivos criados pelo SCIPIONE CRED.'));
      return;
    }

    const gEnc=h('input',{id:'ge',type:'checkbox',checked:true}),gPw=h('input',{id:'gp',type:'password',autocomplete:'new-password'}),gPw2=h('input',{id:'gp2',type:'password',autocomplete:'new-password'});
    const gPwField=fld(h,'gp','Senha do backup',gPw),gPw2Field=fld(h,'gp2','Repita a senha do backup',gPw2);
    gEnc.onchange=()=>{gPwField.hidden=gPw2Field.hidden=!gEnc.checked};
    const gGen=h('button',{class:'primary',type:'button',onclick:async()=>{
      clearDrive();let pass=null;
      try{
        if(gEnc.checked){if(gPw.value.length<8)throw new Error('A senha do backup deve ter ao menos 8 caracteres.');if(gPw.value!==gPw2.value)throw new Error('As senhas do backup não coincidem.');pass=gPw.value}
        else if(!confirm('Este backup NÃO será criptografado: conterá todos os dados e documentos em formato legível. Continuar?'))return;
        gGen.disabled=true;
        if(!G.isConnected())await G.connect();
        const z=await B.createBackup(pass),stamp=new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
        const name=`scipione-cred-backup-${stamp}${pass?'-criptografado':''}.zip`;
        const uploaded=await G.uploadBackup(z,{name,encrypted:!!pass});
        gPw.value=gPw2.value='';
        dOk.textContent=`Backup enviado ao Google Drive: ${uploaded.name}.`;
        await loadDrive();
      }catch(x){driveFail(x)}finally{gGen.disabled=false}
    }},'Enviar backup ao Google Drive');
    const gFile=h('select',{id:'gdf'},h('option',{value:''},'Carregando backups...'));
    const gRefresh=h('button',{class:'ghost',type:'button',onclick:()=>loadDrive()},'Atualizar lista');
    const gPass=h('input',{id:'gdp',type:'password',autocomplete:'off'}),gMode=h('select',{id:'gdm'},h('option',{value:'merge'},'Mesclar dados'),h('option',{value:'replace'},'Substituir tudo'));
    const gInfo=h('div');
    const gCheck=h('button',{class:'primary',type:'button',onclick:async()=>{
      clearDrive();gInfo.replaceChildren();driveParsed=null;
      const f=driveFiles.find(x=>x.id===gFile.value);
      if(!f){dErr.textContent='Selecione um backup do Google Drive.';return}
      gCheck.disabled=true;
      try{
        const bytes=await G.downloadBackup(f);
        driveParsed=await B.readBackup(bytes,gPass.value||undefined);
        const c=driveParsed.manifest.counts;
        const go=h('button',{class:'primary',onclick:async()=>{
          clearDrive();const rep=gMode.value==='replace';
          if(!confirm(rep?'ATENÇÃO: todos os clientes, dívidas, documentos e histórico atuais serão APAGADOS e substituídos pelo backup. Se necessário, gere um backup do estado atual antes. Continuar?':'Os dados do backup serão adicionados. Clientes com o mesmo CPF/CNPJ não serão duplicados. Continuar?'))return;
          go.disabled=true;
          try{const s=await B.restore(driveParsed.data,gMode.value);dOk.textContent=`Restauração concluída: ${s.clients} cliente(s), ${s.debts} dívida(s), ${s.documents} documento(s), ${s.history} registro(s) de histórico e ${s.installment_plans||0} parcelamento(s).`;gInfo.replaceChildren();driveParsed=null}
          catch(x){dErr.textContent='Nada foi alterado. '+x.message;go.disabled=false}
        }},'Restaurar');
        gInfo.replaceChildren(h('p',{},`Backup de ${when(driveParsed.manifest.createdAt)}: ${c.clients} cliente(s), ${c.debts} dívida(s), ${c.documents} documento(s), ${c.history} registro(s) de histórico e ${c.installment_plans||0} parcelamento(s). Integridade verificada.`),h('div',{class:'actions'},go));
      }catch(x){driveFail(x)}finally{gCheck.disabled=false}
    }},'Verificar backup');

    async function loadDrive(){
      gFile.disabled=true;gRefresh.disabled=true;gFile.replaceChildren(h('option',{value:''},'Carregando backups...'));
      try{
        driveFiles=await G.listBackups();
        if(!driveFiles.length){gFile.replaceChildren(h('option',{value:''},'Sem backups'));return}
        const current=driveFiles.some(f=>f.id===gFile.value)?gFile.value:driveFiles[0].id;
        gFile.replaceChildren(...driveFiles.map(f=>h('option',{value:f.id,selected:f.id===current},`${f.name} · ${when(f.createdTime)} · ${G.formatSize(f.size)}`)));
        gFile.disabled=false;
      }catch(x){driveFail(x);gFile.replaceChildren(h('option',{value:''},'Não foi possível listar'))}
      finally{gRefresh.disabled=false;gFile.disabled=false}
    }

    driveBody.append(
      h('h3',{class:'subhead'},'Enviar backup'),
      h('label',{class:'check'},gEnc,'Criptografar com senha (recomendado)'),
      h('div',{class:'form-grid'},gPwField,gPw2Field),
      h('p',{class:'muted'},'A senha é independente da senha do cofre e será necessária para restaurar este arquivo.'),
      h('div',{class:'actions'},gGen),
      h('h3',{class:'subhead'},'Restaurar do Google Drive'),
      h('div',{class:'form-grid'},fld(h,'gdf','Backup no Google Drive',gFile,true),fld(h,'gdp','Senha do backup (se criptografado)',gPass,true),fld(h,'gdm','Modo de restauração',gMode,true)),
      h('div',{class:'actions'},gRefresh,gCheck),gInfo);
    loadDrive();
  }

  const askQuickPassword=message=>new Promise(resolve=>{
    const id='quick-backup-password',input=h('input',{id,type:'password',autocomplete:'off',enterkeyhint:'go',required:true});
    const close=h('button',{type:'button',class:'iconbtn quick-backup-close','aria-label':'Fechar janela de senha',title:'Fechar',onclick:()=>dialog.close()},icon('close',20));
    const submit=h('button',{type:'button',class:'primary quick-backup-submit',disabled:true,onclick:()=>{if(input.value){dialog.returnValue='submit';dialog.close()}}},'Continuar');
    const dialog=h('dialog',{class:'quick-backup-password','aria-label':'Senha do Backup Rápido'},h('div',{class:'quick-backup-heading'},h('h2',{},'Backup Rápido'),close),h('p',{class:'muted'},message),fld(h,id,'Senha do backup',input),submit);
    input.addEventListener('input',()=>{submit.disabled=!input.value});
    input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();if(input.value){dialog.returnValue='submit';dialog.close()}}});
    dialog.addEventListener('close',()=>{const value=dialog.returnValue==='submit'?input.value:null;input.value='';dialog.remove();resolve(value)},{once:true});
    document.body.append(dialog);dialog.showModal();input.focus();
  });
  const quickErr=h('p',{class:'error',role:'alert'}),quickOk=h('p',{class:'info',role:'status'});
  const quickBackup=h('button',{class:'primary',type:'button',onclick:async()=>{
    quickErr.textContent=quickOk.textContent='';let password=await askQuickPassword('Escolha uma senha de sua preferência com pelo menos 8 caracteres. Não há exigência de tipos específicos de caracteres. Ela criptografa o ZIP e localiza seu backup.');
    if(password===null)return;
    quickBackup.disabled=true;quickOk.textContent='Gerando e enviando o ZIP criptografado…';
    try{const result=await QB.uploadQuickBackup(password);quickOk.textContent=`Backup Rápido criptografado enviado ao Supabase (${(result.bytes/1024/1024).toFixed(2)} MB).`;}
    catch(x){quickOk.textContent='';quickErr.textContent=x.message||'Não foi possível enviar o Backup Rápido.';}
    finally{password=null;quickBackup.disabled=false}
  }},'Backup');
  const quickRestore=h('button',{class:'ghost',type:'button',onclick:async()=>{
    quickErr.textContent=quickOk.textContent='';let password=await askQuickPassword('Informe a mesma senha usada ao criar o Backup Rápido.');
    if(password===null)return;
    quickRestore.disabled=true;quickOk.textContent='Localizando e validando o backup…';
    try{
      const parsed=await QB.downloadQuickBackup(password);
      const choice=prompt('Backup validado. Digite MESCLAR para adicionar os dados ou SUBSTITUIR para trocar todos os dados atuais. Cancele para não restaurar.');
      if(choice===null){quickOk.textContent='';return}
      const mode=choice.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      if(mode!=='mesclar'&&mode!=='substituir')throw new Error('Opção inválida. Digite MESCLAR ou SUBSTITUIR.');
      const rep=mode==='substituir';
      if(rep&&!confirm('ATENÇÃO: todos os clientes, dívidas, documentos e histórico atuais serão APAGADOS e substituídos pelo backup. Se necessário, gere um backup atual antes. Continuar?')){quickOk.textContent='';return}
      if(!rep&&!confirm('Os dados do backup serão adicionados. Clientes com o mesmo CPF/CNPJ não serão duplicados. Continuar?')){quickOk.textContent='';return}
      const summary=await B.restore(parsed.data,mode);
      quickOk.textContent=`Restauração concluída: ${summary.clients} cliente(s), ${summary.debts} dívida(s), ${summary.documents} documento(s), ${summary.history} registro(s) de histórico e ${summary.installment_plans||0} parcelamento(s).`;
    }catch(x){quickOk.textContent='';quickErr.textContent=x.message||'Não foi possível restaurar o Backup Rápido.';}
    finally{password=null;quickRestore.disabled=false}
  }},'Restaurar');
  const quickBackupCard=h('section',{class:'card quick-backup-card'},h('div',{class:'section-head'},h('h2',{},'Backup Rápido (Supabase)')),
    h('p',{class:'muted'},'Salva um ZIP criptografado no bucket privado. Funciona com internet; backup local e Google Drive continuam independentes.'),
    h('div',{class:'actions'},quickBackup,quickRestore),quickErr,quickOk);

  const driveCard=h('section',{class:'card drive-card'},
    h('div',{class:'section-head'},h('h2',{},icon('cloud',20),'Google Drive'),driveStatus),
    dErr,dOk,driveBody);

  renderDrive();G.preload();
  show(top(h,'backup','Backup e restauração',home),
    quickBackupCard,
    h('section',{class:'card'},h('h2',{},'Novo backup'),
      h('label',{class:'check'},enc,'Criptografar com senha (recomendado)'),
      h('div',{class:'form-grid'},bp,bp2),
      h('p',{class:'muted'},'Esta senha é independente da senha do cofre e é necessária para restaurar. Backup sem criptografia contém tudo em formato legível.'),
      h('div',{class:'actions'},gen)),
    h('section',{class:'card'},h('h2',{},'Restaurar ou importar'),
      h('div',{class:'form-grid'},fld(h,'rf','Arquivo de backup (.zip)',filePicker(h,file,'Escolher arquivo'),true),fld(h,'rp','Senha do backup (se criptografado)',rpw,true)),
      h('div',{class:'actions'},check),info),err,ok,driveCard);
}
