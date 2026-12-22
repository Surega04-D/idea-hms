// Clinical records stay separate from the billing projection. Never infer doses or diagnoses.
export function createClinicalWorkflow(b) {
  const {esc,field,area,select,button}=b;
  const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
  const parse=(value,fallback=[])=>{try{return value?JSON.parse(value):fallback;}catch{return fallback;}};
  const healthFields=[['conditions','Previous / ongoing conditions'],['previousTreatments','Previous treatments / issues'],['allergies','Allergies / reactions'],['currentMedicines','Current medicines'],['operations','Past operations'],['familyHistory','Family history']];
  const pharmacy=()=>b.state.clinic.pharmacyEnabled!=='N';
  function healthForm(patient={}) {
    return `<details class="sop-section mt"><summary>Health history <span class="muted small">optional</span></summary><p class="muted small">Record what the patient reports. Leave unknown details blank.</p><div class="form-grid">${healthFields.map(([key,label])=>area(label,`health_${key}`,patient.healthHistory?.[key]||'','maxlength="5000"')).join('')}</div></details>`;
  }
  const readHealth=data=>Object.fromEntries(healthFields.map(([key])=>[key,data[`health_${key}`]||'']));
  function healthView(history={}) {
    const fields=healthFields.filter(([key])=>history[key]);
    return `<details class="sop-section mt"><summary>Health history</summary>${fields.length?`<dl class="visit-fields">${fields.map(([key,label])=>`<div><dt>${label}</dt><dd>${esc(history[key])}</dd></div>`).join('')}</dl>`:'<p class="muted small">No history recorded. Confirm allergies and current medicines with the patient.</p>'}</details>`;
  }
  function row(kind,row={}) {
    const medicine=kind==='medicine', catalogue=medicine?b.state.prescribingMedicines:b.state.clinicalTreatments;
    const nameKey=medicine?'medicineName':'name';
    return `<fieldset class="sop-entry" data-clinical-kind="${kind}" data-row-id="${esc(row.rowId||crypto.randomUUID())}"><legend>${medicine?'Medicine':'Treatment'}</legend><div class="form-grid">${select(medicine?'Saved medicine':'Saved treatment','clinicalService',[['','Enter another name'],...(catalogue||[]).map(s=>[s.serviceId,s.name])],row.serviceId||'','data-clinical="serviceId"')}${field(medicine?'Medicine name':'Treatment name','clinicalName',row[nameKey]||'','text',`required maxlength="200" data-clinical="${nameKey}"`)}${field('Quantity','clinicalQuantity',row.quantity??'1','number','required min="0.01" max="10000" step="0.01" data-clinical="quantity"')}${field('Unit','clinicalUnit',row.unit||(medicine?'tablet':'procedure'),'text','required maxlength="30" data-clinical="unit"')}${medicine?`${field('Strength · optional','clinicalStrength',row.strength||'','text','maxlength="200" data-clinical="strength"')}${field('Dose','clinicalDose',row.dose||'','text','maxlength="200" data-clinical="dose" placeholder="As prescribed"')}${field('Timing / frequency','clinicalFrequency',row.frequency||'','text','maxlength="200" data-clinical="frequency"')}${field('Duration','clinicalDuration',row.duration||'','text','maxlength="200" data-clinical="duration"')}${area('Instructions · optional','clinicalInstructions',row.instructions||'','maxlength="1000" data-clinical="instructions"')}`:`${field('Tooth / area · optional','clinicalTooth',row.tooth||'','text','maxlength="30" data-clinical="tooth"')}${area('Work done','clinicalWork',row.workDone||'','maxlength="5000" data-clinical="workDone"')}${area('Next step · optional','clinicalNext',row.nextStep||'','maxlength="2000" data-clinical="nextStep"')}<label class="advance-option full"><input type="checkbox" data-clinical="billable" ${row.billable===false?'':'checked'}> Add to bill (saved treatments only)</label>`}</div>${button('Remove','clinical-row-remove','','small ghost')}</fieldset>`;
  }
  function editor(visit) {
    return `${healthView(parse(visit.healthSnapshotJson,{}))}<section class="sop-section mt"><div class="between"><h3>Treatment record</h3>${button('Add treatment','clinical-treatment-add','','small','plus')}</div><div id="clinical-treatments">${parse(visit.treatmentsJson).map(r=>row('treatment',r)).join('')}</div><p class="muted small">Record what was done, including the tooth or area. Untick Add to bill for a prepaid course or a no-charge review.</p></section><section class="sop-section mt"><div class="between"><h3>Prescription</h3>${button('Add medicine','clinical-medicine-add','','small','plus')}</div><div id="clinical-medications">${parse(visit.medicationsJson).map(r=>row('medicine',r)).join('')}</div><p class="muted small">Only the clinician enters medicine, dose and timing. ${pharmacy()?'Reception confirms actual supply before billing.':'Print this prescription for an outside pharmacy. Medicines will not be charged.'}</p></section><section class="sop-section mt"><h3>X-rays & files</h3><div id="clinical-files">${files(visit.visitId)}</div><div class="form-grid mt">${select('File category','fileCategory',['X-ray','Before','After','Report'],'X-ray')}${field('Tooth / area for file · optional','fileTooth','','text','maxlength="30"')}<label class="full">Attach image or report<input type="file" id="clinical-file" accept="image/png,image/jpeg,application/pdf"></label></div><p class="muted small">PNG, JPEG or PDF, up to 10 MB each. The original is saved to this visit.</p><div id="clinical-upload-status" role="status"></div></section><label class="advance-option mt"><input type="checkbox" name="prepareBill" checked> Prepare bill for reception when finished</label>`;
  }
  function readRows(kind) {
    return $$(`[data-clinical-kind="${kind}"]`).map(el=>{
      const result={rowId:el.dataset.rowId};
      $$('[data-clinical]',el).forEach(input=>result[input.dataset.clinical]=input.type==='checkbox'?input.checked:input.value);
      return result;
    });
  }
  function files(visitId,canArchive=false) {
    const files=(b.state.attachments||[]).filter(f=>f.visitId===visitId);
    return files.length?`<div class="sop-files">${files.map(f=>`<div class="between"><a class="text-btn" href="/attachment?attachmentId=${encodeURIComponent(f.attachmentId)}" target="_blank" rel="noopener">${esc(f.category)} · ${esc(f.fileName)}${f.tooth?` · ${esc(f.tooth)}`:''}</a><span class="muted small">${Math.ceil(Number(f.byteSize)/1024)} KB</span>${canArchive?button('Archive','clinical-file-archive',f.attachmentId,'small ghost'):''}</div>`).join('')}</div>`:'<p class="muted small">No files attached.</p>';
  }
  function bindEditor(visitId) {
    const form=$('#drawer-form');
    form?.addEventListener('change',event=>{
      if(!event.target.matches('[data-clinical="serviceId"]'))return;
      const el=event.target.closest('[data-clinical-kind]'),medicine=el.dataset.clinicalKind==='medicine';
      const service=(medicine?b.state.prescribingMedicines:b.state.clinicalTreatments).find(s=>s.serviceId===event.target.value);
      const name=$(`[data-clinical="${medicine?'medicineName':'name'}"]`,el),unit=$('[data-clinical="unit"]',el);
      name.readOnly=Boolean(service);unit.readOnly=Boolean(service);
      if(service){name.value=service.name;unit.value=service.unit;if(medicine)$('[data-clinical="strength"]',el).value=service.description?.length<=200?service.description:'';}
    });
    const input=$('#clinical-file');
    input?.addEventListener('change',async()=>{
      const file=input.files?.[0];if(!file)return;
      const status=$('#clinical-upload-status');
      if(file.size>10485760){status.textContent='Choose a file up to 10 MB.';input.value='';return;}
      input.disabled=true;$$('button[type="submit"]',form).forEach(x=>x.disabled=true);status.textContent='Saving file…';
      try{
        const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('The file could not be read.'));reader.readAsDataURL(file);});
        await b.api('attachment-upload',{payload:{visitId,fileName:file.name,dataBase64:data,tooth:$('[name=fileTooth]',form).value,category:$('[name=fileCategory]',form).value},requestKey:crypto.randomUUID()});
        await b.refresh();
        if(form.isConnected){$('#clinical-files').innerHTML=files(visitId);status.textContent='File saved.';}
      }catch(error){status.textContent=error.message;}
      finally{input.disabled=false;input.value='';$$('button[type="submit"]',form).forEach(x=>x.disabled=false);}
    });
  }
  function prescription(value) {
    const rx=typeof value==='string'?parse(value,null):value;
    if(!rx?.medicines?.length)return '';
    return `<section class="prescription-print mt"><h2>Prescription</h2><p class="muted small">${esc(rx.doctorName)} · ${esc(b.day(rx.date))}</p><table><thead><tr><th>Medicine</th><th>Dose & timing</th><th>Duration / Qty</th></tr></thead><tbody>${rx.medicines.map(m=>`<tr><td><strong>${esc(m.medicineName)}</strong>${m.strength?`<div>${esc(m.strength)}</div>`:''}${m.instructions?`<p class="small">${esc(m.instructions)}</p>`:''}</td><td>${esc(m.dose)}<br>${esc(m.frequency)}</td><td>${esc(m.duration)}<br>${esc(m.quantity)} ${esc(m.unit)}</td></tr>`).join('')}</tbody></table><p class="muted small mt">Prescribed quantities may differ from quantities supplied on the bill.</p></section>`;
  }
  function visitDetails(v,canEdit) {
    const treatments=parse(v.treatmentsJson),medicines=parse(v.medicationsJson);
    return `<div class="card-body sop-history">${treatments.length?`<h3>Treatments</h3>${treatments.map(t=>`<div class="sop-note"><strong>${esc(t.name)}${t.tooth?` · ${esc(t.tooth)}`:''}</strong><p>${esc(t.workDone)}</p>${t.nextStep?`<p class="muted">Next: ${esc(t.nextStep)}</p>`:''}</div>`).join('')}`:''}${medicines.length?prescription({doctorName:b.memberName(v.doctorUserId),date:v.completedAt||v.startedAt,medicines})+(v.status==='Completed'?button('Print prescription','clinical-prescription',v.visitId,'small','print'):''):''}${healthView(parse(v.healthSnapshotJson,{}))}${(b.state.attachments||[]).some(f=>f.visitId===v.visitId)?`<h3 class="mt">X-rays & files</h3>${files(v.visitId,canEdit&&v.status==='Completed')}`:''}</div>`;
  }
  function pending() {
    const requests=(b.state.billRequests||[]).filter(r=>r.status==='Ready');
    if(!requests.length)return '';
    return `<section class="card mb"><div class="card-head"><h2>Ready to bill</h2><span class="muted small">${requests.length} finished visits</span></div><div class="card-body">${requests.map(r=>`<div class="sop-ready between"><div><strong>${esc(b.patient(r.patientId)?.name)}</strong><div class="muted small">${esc(b.day(r.createdAt))}</div></div><div class="row">${b.canManage('billing')?button('No bill needed','clinical-bill-dismiss',r.visitId,'small ghost')+button('Create bill','clinical-bill',r.visitId,'small primary'):''}</div></div>`).join('')}</div></section>`;
  }
  const source=visitId=>(b.state.billSources||[]).find(s=>s.visitId===visitId);
  function billingLine(item) {
    const service=[...(b.state.services||[]),...(b.state.medicines||[])].find(s=>s.serviceId===item.serviceId);
    if(!service || service.active!=='Y')throw new Error('A prescribed item is archived. Ask the clinician to review the catalogue before billing.');
    if(service.name!==(item.name||item.medicineName) || service.unit!==item.unit)throw new Error('The catalogue name or unit changed after this visit. Ask the clinician to review the item.');
    return {sourceRowId:item.sourceRowId||item.rowId,sourceRowKind:item.sourceRowKind||'medicine',serviceId:service.serviceId,description:service.name,unit:service.unit,quantity:String(item.quantity),unitPrice:service.unitPrice==null?'':String(service.unitPrice),catalogueUnitPrice:service.unitPrice??''};
  }
  function billOnlyHistory(patientId) {
    const bills=(b.state.invoices||[]).filter(invoice=>invoice.patientId===patientId && !invoice.visitId && invoice.status!=='Cancelled');
    if(!bills.length)return '';
    return `<details class="sop-section bill-only-care"><summary>Bills without visit notes (${bills.length})</summary><p class="muted small">These are billed items. Treatment details and X-rays need a clinician's visit record.</p>${bills.sort((a,c)=>String(c.createdAt).localeCompare(String(a.createdAt))).map(invoice=>`<div class="sop-note"><strong>${esc(b.day(invoice.issuedAt||invoice.createdAt))} · ${esc(invoice.invoiceNumber||'Draft bill')}</strong><p>${esc((b.state.lines||[]).filter(line=>line.invoiceId===invoice.invoiceId).map(line=>line.description).join(', '))}</p><a class="text-btn" href="#/billing/invoices/${encodeURIComponent(invoice.invoiceId)}">View bill</a></div>`).join('')}</details>`;
  }
  function availableSources(draft) {
    return (b.state.billSources||[]).filter(visit=>visit.patientId===draft.patientId && (!visit.invoiceId || visit.invoiceId===draft.invoiceId || visit.visitId===draft.visitId));
  }
  function sourceOptions(draft) {
    return [['','No visit selected'],...availableSources(draft).map(v=>[v.visitId,`${b.stamp(v.date||parse(v.prescriptionJson,{})?.date)} · ${v.doctorName||parse(v.prescriptionJson,{})?.doctorName||'Completed visit'}${v.prescriptionJson?' · Prescription':''}`])];
  }
  function updateBillSources(form) {
    const picker=$('[name="prescriptionVisitId"]',form),draft=b.billDraft;
    if(!picker || !draft || document.activeElement===picker)return;
    const options=sourceOptions(draft).map(([value,label])=>`<option value="${esc(value)}" ${value===(draft.visitId||'')?'selected':''}>${esc(label)}</option>`).join('');
    if(picker.innerHTML!==options)picker.innerHTML=options;
  }
  function chooseSource(draft,visitId) {
    const visit=visitId ? source(visitId) : null;
    if(visitId && (!visit || visit.patientId!==draft.patientId || (visit.invoiceId && visit.invoiceId!==draft.invoiceId)))throw new Error('Choose an available completed visit for this patient.');
    draft.lines.forEach(line=>{if(line.sourceRowId)delete line.invoiceLineId;delete line.sourceRowId;delete line.sourceRowKind;});
    draft.visitId=visit?.visitId||null;draft.prescriptionJson=visit?.prescriptionJson||null;draft.dirty=true;
  }
  function supplyEditor(draft) {
    const visit=source(draft.visitId),rx=parse(draft.prescriptionJson,null);
    const pending=b.state.visits?.find(v=>v.visitId===draft.pendingClinicalVisitId && v.patientId===draft.patientId && v.status==='In progress');
    const picker=select('Visit / prescription','prescriptionVisitId',sourceOptions(draft),draft.visitId||'',draft.patientId?'':'disabled');
    const details=rx?prescription(rx).replace('<h2>Prescription</h2>',''):`<p class="muted small">${draft.visitId?'No prescription recorded for this visit.':draft.patientId?'Select a completed visit to include its prescription on the bill.':'Select the patient to see their prescriptions.'}</p>`;
    const supply=visit?.medications?.length && pharmacy()?`<div class="mt"><p class="muted small">Tick only medicines supplied here. Reduce quantities in bill items when supplying less.</p>${visit.medications.filter(m=>m.serviceId).map(m=>`<div class="sop-ready"><strong>${esc(m.medicineName)}</strong><label class="advance-option"><input type="checkbox" data-supply-id="${esc(m.rowId)}" ${draft.lines.some(l=>l.sourceRowId===m.rowId)?'checked':''}> Supply here</label></div>`).join('')}</div>`:'';
    return `<section class="card bill-prescription"><div class="card-head"><h2>Prescription</h2>${draft.patientId&&b.canManage('clinical')?button(pending?'Continue visit':'Record visit','clinical-bill-record',draft.patientId,'small','plus'):''}</div><div class="card-body form-stack">${picker}${details}${rx?`<p class="muted small">The prescription prints below the bill total.${!pharmacy()?' Outside pharmacy: no medicine charge or stock deduction.':''}</p>`:''}${pending?'<p class="info-box">Visit notes are saved as a draft. Complete the visit to include its prescription.</p>':''}${supply}</div></section>`;
  }
  async function recordPatient(patientId,fromBill=false) {
    if(!b.canManage('clinical'))throw new Error('Clinical Manage access is required.');
    if(fromBill)b.captureBillDraft();
    const open=async doctorUserId=>{
      const out=await b.mutate('visit.start',{patientId,...(doctorUserId?{doctorUserId}:{})});
      if(fromBill&&b.billDraft?.patientId===patientId)b.billDraft.pendingClinicalVisitId=out.id;
      b.closeDrawer();
      b.visitForm(out.id,fromBill?async saved=>{
        const draft=b.billDraft;
        if(!draft || draft.patientId!==saved.patientId){b.go(`patients/${saved.patientId}/history`);return;}
        if(saved.complete){chooseSource(draft,saved.visitId);draft.pendingClinicalVisitId=null;}
        b.render();
      }:null);
    };
    if(['OWNER','DOCTOR'].includes(b.state.user.role))await open();
    else b.drawer('Record visit','Choose the clinician treating this patient.',select('Clinician','doctorUserId',b.state.members.filter(m=>['OWNER','DOCTOR'].includes(m.role)).map(m=>[m.userId,m.displayName]),'','required'),'Continue',async data=>open(data.doctorUserId));
  }
  async function handle(action,id,el) {
    if(!action.startsWith('clinical-'))return false;
    if(action==='clinical-patient-start'||action==='clinical-bill-record'){
      await recordPatient(id,action==='clinical-bill-record');
    }else if(action==='clinical-treatment-add'||action==='clinical-medicine-add'){
      const medicine=action==='clinical-medicine-add';
      const target=$(medicine?'#clinical-medications':'#clinical-treatments');
      if(target.children.length>=30)throw new Error('Use up to 30 rows.');
      target.insertAdjacentHTML('beforeend',row(medicine?'medicine':'treatment'));
    }else if(action==='clinical-row-remove')el.closest('[data-clinical-kind]').remove();
    else if(action==='clinical-prescription'){
      const visit=b.state.visits.find(v=>v.visitId===id),patient=b.patient(visit.patientId);
      b.drawer('Prescription',`${patient.name} · ${patient.mrn}`,`<section class="bill-preview"><h2>${esc(b.state.clinic.name)}</h2><p>${esc(patient.name)} · ${esc(patient.mrn)}</p>${prescription({doctorName:b.memberName(visit.doctorUserId),date:visit.completedAt,medicines:parse(visit.medicationsJson)})}</section>`,'Print prescription',null,true);
    }else if(action==='clinical-file-archive')b.simpleAction('Archive file','The original remains in the clinical archive.',area('Reason','reason','','required maxlength="1000"'),'Archive file','attachment.archive',{attachmentId:id});
    else if(action==='clinical-bill-dismiss')b.simpleAction('No bill needed','Keep this clinical visit without a billing request.','<p>The clinical record remains unchanged.</p>','Confirm','visit.billDismiss',{visitId:id});
    else if(action==='clinical-bill'){
      const visit=source(id);if(!visit)throw new Error('Refresh billing to load this visit.');
      const lines=visit.treatments.map(billingLine);
      if(!b.startBill(visit.patientId,false,false,id))return true;
      Object.assign(b.billDraft,{visitId:id,prescriptionJson:visit.prescriptionJson,lines:lines.length?lines:[{description:'',quantity:'1',unit:'item',unitPrice:''}]});
      b.render();
    }else if(action==='clinical-queue-start'){
      const existing=b.state.visits.find(v=>v.queueEntryId===id);
      if(existing){b.visitForm(existing.visitId);return true;}
      const start=async doctorUserId=>{const out=await b.mutate('visit.start',{queueEntryId:id,...(doctorUserId?{doctorUserId}:{})});b.closeDrawer();b.visitForm(out.id);};
      if(['OWNER','DOCTOR'].includes(b.state.user.role))await start();
      else b.drawer('Start consultation','Select the treating clinician.',select('Clinician','doctorUserId',b.state.members.filter(m=>['OWNER','DOCTOR'].includes(m.role)).map(m=>[m.userId,m.displayName]),'','required'),'Start visit',async data=>start(data.doctorUserId));
    }
    return true;
  }
  function bindBill(form) {
    form.addEventListener('change',event=>{
      const input=event.target;
      if(input.name==='prescriptionVisitId'){
        b.captureBillDraft();
        try{chooseSource(b.billDraft,input.value);b.render();}catch(error){b.notify(error.message);b.render();}
        return;
      }
      if(!input.matches('[data-supply-id]'))return;
      b.captureBillDraft();const draft=b.billDraft;
      try{
        if(input.checked){const item=source(draft.visitId)?.medications.find(m=>m.rowId===input.dataset.supplyId);const line=billingLine(item);draft.lines=draft.lines.filter(l=>l.serviceId||l.description?.trim()||Number(l.unitPrice)>0);draft.lines.push(line);}
        else draft.lines=draft.lines.filter(l=>l.sourceRowId!==input.dataset.supplyId);
        draft.dirty=true;b.render();
      }catch(error){input.checked=false;b.notify(error.message);}
    });
  }
  return {healthForm,readHealth,healthView,editor,readRows,bindEditor,visitDetails,prescription,pending,supplyEditor,billOnlyHistory,updateBillSources,handle,bindBill,pharmacy};
}
