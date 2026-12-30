// One optional part of a bill. It opens by itself when it already holds something.
export const billSection=(draft,key,title,filled,body,name='')=>`<details class="bill-section ${name}" data-section="${key}" ${(draft.open?.[key]??Boolean(filled))?'open':''}><summary><h2>${title}</h2><span class="bill-section-tag" data-tag="${key}"></span></summary><div class="bill-section-body form-stack">${body}</div></details>`;
// Clinical records stay separate from the billing projection. Never infer doses or diagnoses.
export function createClinicalWorkflow(b) {
  const {esc,field,area,select,button}=b;
  const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
  const parse=(value,fallback=[])=>{try{return value?JSON.parse(value):fallback;}catch{return fallback;}};
  const healthFields=[['conditions','Previous / ongoing conditions'],['previousTreatments','Previous treatments / issues'],['allergies','Allergies / reactions'],['currentMedicines','Current medicines'],['operations','Past operations'],['familyHistory','Family history']];
  const visitNoteFields=[['complaints','Complaints'],['history','Relevant history'],['allergies','Allergies'],['diagnosis','Diagnosis'],['prescription','Prescription / treatment'],['plan','Plan & advice']];
  const combineNotes=(record,fields)=>fields.filter(([key])=>record[key]).map(([key,label])=>`${label}: ${record[key]}`).join('\n\n');
  const historyNote=history=>history.note??combineNotes(history,healthFields);
  const visitNote=visit=>visit.patientNote??combineNotes(visit,visitNoteFields);
  const pharmacy=()=>b.state.clinic.pharmacyEnabled!=='N';
  function healthForm(patient={}) {
    const history=patient.healthHistory||{};
    return `<details class="sop-section mt"><summary>Health history <span class="muted small">optional</span></summary>
      <div class="form-grid clinical-note-fields">
        ${area('Patient note','healthNote',historyNote(history),'maxlength="35000"',false)}
        ${area('Vitals','healthVitals',history.vitals,'maxlength="10000"',false)}
      </div>
    </details>`;
  }
  function healthView(history={}) {
    const fields=[['Patient note',historyNote(history)],['Vitals',history.vitals]].filter(([,value])=>value);
    if (!fields.length) return '';
    return `<details class="sop-section mt"><summary>Patient background</summary><dl class="visit-fields">${fields.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></details>`;
  }
  function medicineDirectionsForm(m) {
    const food=select('Food timing · optional','clinicalFood',[['','Not specified'],'Before food','After food','With food'],m.mealTiming||'','data-clinical="mealTiming"');
    const needed=field('Only when needed for · optional','clinicalAsNeeded',m.asNeededFor||'','text','maxlength="200" data-clinical="asNeededFor" placeholder="e.g. pain, only if prescribed"');
    return food+needed;
  }
  function medicineDirections(m,timing=false) {
    return [timing?m.frequency:'',m.mealTiming,m.asNeededFor?`Only when needed for: ${m.asNeededFor}`:'',m.instructions].filter(Boolean).join(' · ');
  }
  const prescribedQuantity=m=>`${m.quantity}${m.unit&&m.unit!=='item'?' '+m.unit:''}`;
  function row(kind,row={}) {
    const medicine=kind==='medicine', catalogue=medicine?b.state.prescribingMedicines:b.state.clinicalTreatments;
    const nameKey=medicine?'medicineName':'name';
    return `<fieldset class="sop-entry" data-clinical-kind="${kind}" data-row-id="${esc(row.rowId||crypto.randomUUID())}"><legend>${medicine?'Medicine':'Treatment'}</legend><div class="form-grid">${select(medicine?'Saved medicine':'Saved treatment','clinicalService',[['','Enter another name'],...(catalogue||[]).map(s=>[s.serviceId,s.name])],row.serviceId||'','data-clinical="serviceId"')}${field(medicine?'Medicine name':'Treatment name','clinicalName',row[nameKey]||'','text',`required maxlength="200" data-clinical="${nameKey}"`)}${field('Quantity','clinicalQuantity',row.quantity??'1','number','required min="0.01" max="10000" step="0.01" data-clinical="quantity"')}${medicine?`<input type="hidden" data-clinical="unit" value="${esc(row.unit||'item')}">`:field('Unit','clinicalUnit',row.unit||'procedure','text','required maxlength="30" data-clinical="unit"')}${medicine?`${field('Strength · optional','clinicalStrength',row.strength||'','text','maxlength="200" data-clinical="strength"')}${field('Dose','clinicalDose',row.dose||'','text','maxlength="200" data-clinical="dose" placeholder="As prescribed"')}${field('Timing / frequency','clinicalFrequency',row.frequency||'','text','maxlength="200" data-clinical="frequency"')}${field('Duration','clinicalDuration',row.duration||'','text','maxlength="200" data-clinical="duration"')}${medicineDirectionsForm(row)}${area('Instructions · optional','clinicalInstructions',row.instructions||'','maxlength="1000" data-clinical="instructions"')}`:`${field('Area / site · optional','clinicalTooth',row.tooth||'','text','maxlength="30" data-clinical="tooth"')}${area('Care notes','clinicalWork',row.workDone||'','maxlength="5000" data-clinical="workDone" placeholder="Reason for visit, findings, care given or advice"')}${area('Next step · optional','clinicalNext',row.nextStep||'','maxlength="2000" data-clinical="nextStep"')}<label class="advance-option full"><input type="checkbox" data-clinical="billable" ${row.billable===false?'':'checked'}> Add to bill (saved treatments only)</label>`}</div>${button('Remove','clinical-row-remove','','small ghost')}</fieldset>`;
  }
  function editor(visit) {
    return `${healthView(parse(visit.healthSnapshotJson,{}))}<section class="sop-section mt"><div class="between"><h3>Treatment record</h3>${button('Add treatment','clinical-treatment-add','','small','plus')}</div><div id="clinical-treatments">${parse(visit.treatmentsJson).map(r=>row('treatment',r)).join('')}</div><p class="muted small">Record the consultation, care given or advice. Add an area or site only if relevant. Untick Add to bill for a prepaid course or a no-charge review.</p></section><section class="sop-section mt"><div class="between"><h3>Prescription</h3>${button('Add medicine','clinical-medicine-add','','small','plus')}</div><div id="clinical-medications">${parse(visit.medicationsJson).map(r=>row('medicine',r)).join('')}</div><p class="muted small">Only the clinician enters medicine, dose and timing. ${pharmacy()?'Reception confirms actual supply before billing.':'Print this prescription for an outside pharmacy. Medicines will not be charged.'}</p></section><section class="sop-section mt"><h3>Reports & images</h3><div id="clinical-files">${files(visit.visitId)}</div><div class="form-grid mt">${select('File category','fileCategory',['Report','Image','X-ray','Before','After','Other'],'Report')}${field('Area / site for file · optional','fileTooth','','text','maxlength="30"')}<label class="full">Attach image or report<input type="file" id="clinical-file" accept="image/png,image/jpeg,application/pdf"></label></div><p class="muted small">PNG, JPEG or PDF, up to 10 MB each. The original is saved to this visit.</p><div id="clinical-upload-status" role="status"></div></section><label class="advance-option mt"><input type="checkbox" name="prepareBill" checked> Prepare bill for reception when finished</label>`;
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
      if(service){name.value=service.name;unit.value=service.unit;if(medicine)$('[data-clinical="strength"]',el).value=service.description?.length<=200?service.description:'';}else if(medicine)unit.value='item';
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
  const readPrescription = value => typeof value === 'string' ? parse(value, null) : value;
  function prescription(value) {
    const rx = readPrescription(value);
    if(!rx?.medicines?.length)return '';
    const detailed=rx.medicines.some(m=>m.dose||m.duration),instructions=rx.medicines.some(m=>medicineDirections(m,true));
    return `<section class="prescription-print mt"><h2>Prescription</h2><p class="muted small">${esc(rx.doctorName)} · ${esc(b.day(rx.date))}</p><table><thead><tr><th>Medicine</th>${detailed?'<th>Dose & timing</th><th>Duration / Qty</th>':`<th>Qty</th>${instructions?'<th>Instructions</th>':''}`}</tr></thead><tbody>${rx.medicines.map(m=>`<tr><td><strong>${esc(m.medicineName)}</strong>${m.strength?`<div>${esc(m.strength)}</div>`:''}${detailed&&medicineDirections(m)?`<p class="small">${esc(medicineDirections(m))}</p>`:''}</td>${detailed?`<td>${esc(m.dose)}<br>${esc(m.frequency)}</td><td>${esc(m.duration)}<br>${esc(prescribedQuantity(m))}</td>`:`<td>${esc(prescribedQuantity(m))}</td>${instructions?`<td>${esc(medicineDirections(m,true))}</td>`:''}`}</tr>`).join('')}</tbody></table>${pharmacy()?'<p class="muted small mt">Prescribed quantities may differ from quantities supplied on the bill.</p>':''}</section>`;
  }
  function showPrescription(patient, value, footerExtra = '') {
    const rx = readPrescription(value);
    if (!rx?.medicines?.length) return;
    const clinic = b.state.clinic;
    const contact = [b.clinicAddress(), clinic.phone].filter(Boolean).map(esc).join('<br>');
    const details = [
      ['Patient', patient.name], ['Prescriber', rx.doctorName],
      ['Patient ID', patient.mrn], ['Date', b.day(rx.date)]
    ];
    const rows = rx.medicines.map(medicine => {
      const timing = [medicine.dose, medicine.frequency].filter(Boolean).join(' · ');
      const duration = medicine.duration ? `Duration: ${medicine.duration}` : '';
      const directions = [timing, medicineDirections(medicine), duration].filter(Boolean);
      return `<tr>
        <td><strong>${esc(medicine.medicineName)}</strong>${medicine.strength ? `<small>${esc(medicine.strength)}</small>` : ''}</td>
        <td>${directions.length ? directions.map(line => `<div>${esc(line)}</div>`).join('') : '—'}</td>
        <td>${esc(prescribedQuantity(medicine))}</td>
      </tr>`;
    }).join('');
    const title = `Prescription · ${patient.mrn}`;
    b.drawer('Prescription', `${patient.name} · ${patient.mrn}`, `
      <section class="bill-preview prescription-sheet" aria-labelledby="prescription-sheet-title" data-title="${esc(title)}">
        <header class="prescription-letterhead">
          <div class="prescription-clinic">
            ${clinic.billLogo ? `<img src="${esc(clinic.billLogo)}" alt="">` : ''}
            <div><p class="prescription-clinic-name">${esc(clinic.name)}</p>${contact ? `<p class="prescription-contact">${contact}</p>` : ''}</div>
          </div>
          <h2 id="prescription-sheet-title">Prescription</h2>
        </header>
        <dl class="prescription-details">${details.map(([label, detail]) => `<div><dt>${label}</dt><dd>${esc(detail || '—')}</dd></div>`).join('')}</dl>
        <section class="prescription-print">
          <h3>Medications</h3>
          <table>
            <thead><tr><th scope="col">Medicine</th><th scope="col">Directions</th><th scope="col">Quantity</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          ${pharmacy() ? '<p class="muted small mt">Prescribed quantities may differ from quantities supplied on the bill.</p>' : ''}
        </section>
        <footer class="prescription-signature">Prescriber signature</footer>
      </section>
    `, 'Print prescription', null, true, footerExtra);
  }
  function visitDetails(v,canEdit,related=true) {
    const treatments=parse(v.treatmentsJson),medicines=parse(v.medicationsJson);
    return `<div class="card-body sop-history">${treatments.length?`<h3>Treatments</h3>${treatments.map(t=>`<div class="sop-note"><strong>${esc(t.name)}${t.tooth?` · ${esc(t.tooth)}`:''}</strong><p>${esc(t.workDone)}</p>${t.recordedWork===false?'<p class="muted small">Billed item · work details not recorded</p>':''}${t.nextStep?`<p class="muted">Next: ${esc(t.nextStep)}</p>`:''}</div>`).join('')}`:''}${related&&medicines.length?prescription({doctorName:b.memberName(v.doctorUserId),date:v.completedAt||v.startedAt,medicines})+(v.status==='Completed'?button('Print prescription','clinical-prescription',v.visitId,'small','print'):''):''}${healthView(parse(v.healthSnapshotJson,{}))}${related&&(b.state.attachments||[]).some(f=>f.visitId===v.visitId)?`<h3 class="mt">Reports & images</h3>${files(v.visitId,canEdit&&v.status==='Completed')}`:''}</div>`;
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
    const bills=(b.state.invoices||[]).filter(invoice=>invoice.patientId===patientId && !invoice.visitId && !invoice.hasCareRecord && invoice.status!=='Cancelled');
    if(!bills.length)return '';
    return `<details class="sop-section bill-only-care"><summary>Bills without visit notes (${bills.length})</summary><p class="muted small">These are billed items. Add care notes while billing to keep a clinical record. Reports and images can be attached to a visit.</p>${bills.sort((a,c)=>String(c.createdAt).localeCompare(String(a.createdAt))).map(invoice=>`<div class="sop-note"><strong>${esc(b.day(invoice.issuedAt||invoice.createdAt))} · ${esc(invoice.invoiceNumber||'Draft bill')}</strong><p>${esc((b.state.lines||[]).filter(line=>line.invoiceId===invoice.invoiceId).map(line=>line.description).join(', '))}</p><a class="text-btn" href="#/billing/invoices/${encodeURIComponent(invoice.invoiceId)}">View bill</a></div>`).join('')}</details>`;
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
    if(picker.innerHTML!==options)picker.innerHTML=options;picker.closest('details').hidden=sourceOptions(draft).length<2&&!draft.visitId;
  }
  function chooseSource(draft,visitId) {
    const visit=visitId ? source(visitId) : null;
    if(visitId && (!visit || visit.patientId!==draft.patientId || (visit.invoiceId && visit.invoiceId!==draft.invoiceId)))throw new Error('Choose an available completed visit for this patient.');
    draft.lines.forEach(line=>{if(line.sourceRowId)delete line.invoiceLineId;delete line.sourceRowId;delete line.sourceRowKind;});
    draft.care={...(draft.care||{}),medications:[]};draft.visitId=visit?.visitId||null;draft.prescriptionJson=visit?.prescriptionJson||null;draft.dirty=true;
  }
  function readBillCare() {
    if(!b.canManage('clinical'))return undefined;
    const saved=b.billDraft?.care||{},noteField=$('#bill-form [name="careWorkDone"]');
    const care={...saved,...(noteField?{note:noteField.value,site:$('#bill-form [name="careTooth"]').value}:{}),doctorUserId:$('[name="billCareDoctor"]')?.value||saved.doctorUserId};
    if(b.billDraft?.visitId)return {...care,medications:[]};
    care.medications=readPrescriptionRows($('#bill-form'));
    return care;
  }
  function readPrescriptionRows(root) {
    const catalogue=b.state.prescribingMedicines||b.state.medicines||[];
    return $$('.bill-rx-row',root).map(el=>{
      const name=$('[data-rx-name]',el).value.trim(),saved=catalogue.find(m=>m.serviceId===el.dataset.serviceId&&m.name.toLowerCase()===name.toLowerCase());
      const when=$('[data-rx-when]',el).value,at=$('[data-rx-at]',el).value,frequency=when==='time'?(at?timeLabel(at):''):when==='needed'?'':when;
      return {rowId:el.dataset.rowId,fromBill:el.dataset.fromBill==='true'||undefined,serviceId:saved?.serviceId||(el.dataset.originalName?.toLowerCase()===name.toLowerCase()?el.dataset.serviceId:undefined),medicineName:saved?.name||name,quantity:$('[data-rx-quantity]',el).value,unit:$('[data-rx-unit]',el).value,mealTiming:$('[data-rx-meal]',el).value,asNeededFor:$('[data-rx-needed]',el).value,when,instructions:$('[data-rx-instructions]',el).value,strength:el.dataset.strength||(saved?.description?.length<=200?saved.description:''),dose:el.dataset.dose||'',frequency,duration:el.dataset.duration||''};
    }).filter(m=>m.medicineName||m.instructions||m.mealTiming||m.asNeededFor||m.when||m.quantity!=='1');
  }
  // A set time is kept as readable text so it prints exactly as chosen.
  const timeLabel=value=>{const [h,m]=value.split(':');return `At ${Number(h)%12||12}:${m} ${Number(h)<12?'AM':'PM'}`;};
  function timeValue(label) {
    const m=/^At (\d{1,2}):(\d{2}) (AM|PM)$/.exec(label||'');
    return m?`${String(Number(m[1])%12+(m[3]==='PM'?12:0)).padStart(2,'0')}:${m[2]}`:'';
  }
  // Selling a medicine on the bill also puts it in the prescription, using the same link as "Supply here".
  function linkMedicine(draft,line) {
    const medicine=(b.state.medicines||[]).find(m=>m.serviceId===line?.serviceId);
    if(!medicine||line.sourceRowId||draft.visitId||!pharmacy()||!b.canManage('clinical'))return false;
    const care=draft.care||(draft.care={});care.medications||=[];
    let med=care.medications.find(m=>m.serviceId===medicine.serviceId&&!draft.lines.some(l=>l.sourceRowId===m.rowId));
    if(med)line.quantity=String(med.quantity);
    else {
      if(care.medications.length>=30)return false;
      med={rowId:crypto.randomUUID(),fromBill:true,serviceId:medicine.serviceId,medicineName:medicine.name,unit:medicine.unit,quantity:line.quantity};
      care.medications.push(med);
    }
    line.sourceRowId=med.rowId;line.sourceRowKind='medicine';(draft.open||={}).rx=true;
    return true;
  }
  // Only a medicine that came from the bill leaves with its bill line; one the clinician wrote stays.
  function unlinkMedicine(draft,rowId) {
    if(!rowId)return false;
    if(draft.care?.medications)draft.care.medications=draft.care.medications.filter(m=>m.rowId!==rowId||!m.fromBill);
    return true;
  }
  function rxSupply(m,draft) {
    return pharmacy()&&m.serviceId&&!m.fromBill?`<label class="advance-option"><input type="checkbox" data-supply-id="${esc(m.rowId)}" ${draft.lines.some(l=>l.sourceRowId===m.rowId)?'checked':''}> Supply here</label>`:'';
  }
  function billMedicine(m,draft,template=false) {
    const at=timeValue(m.frequency),needed=m.when==='needed'||(!m.when&&!m.frequency&&Boolean(m.asNeededFor)),timed=m.when==='time'||Boolean(at);
    const times=['Once a day','Twice a day','Three times a day'];if(m.frequency&&!at&&!times.includes(m.frequency))times.push(m.frequency);
    const chosen=timed?'time':needed?'needed':m.frequency||'',showNeeded=needed||Boolean(m.asNeededFor);
    const option=(value,label)=>`<option value="${esc(value)}" ${value===chosen?'selected':''}>${esc(label)}</option>`;
    const medicine = `<input data-rx-name aria-label="Prescription medicine" list="${template?'template':'bill'}-rx-options" value="${esc(m.medicineName||'')}" maxlength="200" placeholder="Medicine" ${m.fromBill?'readonly':''}>`;
    const quantity = `<input data-rx-quantity aria-label="Prescribed quantity" type="number" min="0.01" max="10000" step="0.01" required value="${esc(m.quantity??1)}">`;
    return `<div class="bill-rx-row" data-row-id="${esc(m.rowId||crypto.randomUUID())}" ${m.fromBill?'data-from-bill="true"':''} data-service-id="${esc(m.serviceId||'')}" data-original-name="${esc(m.medicineName||'')}" data-strength="${esc(m.strength||'')}" data-dose="${esc(m.dose||'')}" data-duration="${esc(m.duration||'')}"><input type="hidden" data-rx-unit value="${esc(m.unit||'item')}"><div class="bill-rx-fields">${template ? `<label>Medicine${medicine}</label><label>Qty${quantity}</label>` : medicine+quantity}<button class="btn small ghost" type="button" data-action="${template?'clinical-template-medicine-remove':'clinical-bill-medicine-remove'}" data-id="${esc(m.rowId||'')}" aria-label="Remove from prescription">×</button></div><div class="bill-rx-directions"><select data-rx-when aria-label="When to take">${option('','When to take')}${times.map(t=>option(t,t)).join('')}${option('time','At a set time…')}${option('needed','Only when needed…')}</select><input data-rx-at type="time" aria-label="Time to take" value="${esc(at)}" ${timed?'required':'hidden'}><input data-rx-needed aria-label="Only when needed for" list="${template?'template':'bill'}-rx-reasons" maxlength="200" placeholder="For, e.g. pain" value="${esc(m.asNeededFor||'')}" ${showNeeded?'required':'hidden'}><select data-rx-meal aria-label="Food timing · optional">${[['','Food: not specified'],['Before food','Before food'],['After food','After food'],['With food','With food']].map(([value,label])=>`<option value="${value}" ${value===(m.mealTiming||'')?'selected':''}>${label}</option>`).join('')}</select></div><textarea data-rx-instructions aria-label="Prescription instructions" maxlength="1000" rows="1" placeholder="Other instructions · optional">${esc(m.instructions||'')}</textarea><div class="bill-rx-supply">${template?'':rxSupply(m,draft)}</div></div>`;
  }
  function careNoteEditor(draft) {
    const care=draft.care||{};
    // A finished visit already holds its own notes, so only show this for one that was started here.
    if(!b.canManage('clinical')||(draft.visitId&&!care.note&&!care.site))return '';
    return billSection(draft,'note','Care note',care.note||care.site,`<div class="bill-treatment-care"><label><textarea name="careWorkDone" aria-label="Care notes" maxlength="5000" rows="3" placeholder="Reason for visit, findings, care given or advice">${esc(care.note||'')}</textarea></label><label>Area / site · optional<input name="careTooth" aria-label="Area / site · optional" maxlength="30" value="${esc(care.site||'')}" placeholder="e.g. Upper left tooth"></label></div>`);
  }
  function clinicianPicker(draft) {
    return b.canManage('clinical')&&!draft.visitId&&!['OWNER','DOCTOR'].includes(b.state.user.role)?`<div class="bill-section bill-clinician">${select('Clinician for notes and prescription','billCareDoctor',[['','Choose clinician'],...b.state.members.filter(m=>['OWNER','DOCTOR'].includes(m.role)).map(m=>[m.userId,m.displayName])],draft.care?.doctorUserId||'')}</div>`:'';
  }
  function updateTags(form,draft) {
    const medicines=(draft.visitId?parse(draft.prescriptionJson,{})?.medicines:draft.care?.medications?.filter(m=>m.medicineName))?.length||0;
    const tags={note:draft.care?.note||draft.care?.site?'Added':'',rx:medicines?`${medicines} medicine${medicines===1?'':'s'}`:'',due:draft.dueDate?b.day(draft.dueDate):''};
    $$('[data-tag]',form).forEach(el=>el.textContent=tags[el.dataset.tag]||'');
  }
  function supplyEditor(draft) {
    const visit=source(draft.visitId),rx=parse(draft.prescriptionJson,null),canEdit=b.canManage('clinical'),medicines=draft.care?.medications||[];
    const options=availableSources(draft);
    const saved=`<details class="bill-saved-prescription" ${draft.visitId?'open':''} ${options.length||draft.visitId?'':'hidden'}><summary>Use a saved prescription</summary>${select('Visit / prescription','prescriptionVisitId',sourceOptions(draft),draft.visitId||'',draft.patientId?'':'disabled')}</details>`;
    const edit=!draft.visitId&&canEdit?`<datalist id="bill-rx-reasons"><option value="Pain"></option><option value="Fever"></option><option value="Swelling"></option></datalist><datalist id="bill-rx-options">${(b.state.prescribingMedicines||[]).map(m=>`<option value="${esc(m.name)}"></option>`).join('')}</datalist><div id="bill-rx-rows">${(medicines.length?medicines:[{}]).map(m=>billMedicine(m,draft)).join('')}</div>${button('Add prescription medicine','clinical-bill-medicine-add','','small','plus')}`:rx?prescription(rx).replace('<h2>Prescription</h2>',''):`<p class="muted small">${draft.visitId?'No prescription in this saved visit.':'A clinician can add prescription medicines here.'}</p>`;
    const supply=visit?.medications?.length&&pharmacy()?visit.medications.filter(m=>m.serviceId).map(m=>`<div class="sop-ready"><strong>${esc(m.medicineName)}</strong>${rxSupply(m,draft)}</div>`).join(''):'';
    return billSection(draft,'rx','Prescription',draft.visitId||medicines.length,`${!draft.visitId&&canEdit?templatePicker():''}${edit}${supply}${saved}<p class="muted small">${pharmacy()?'Medicines on this bill are added here. Tick Supply here for others given by the clinic.':'Outside pharmacy: medicines print on the bill without medicine charges or stock changes.'}</p>`,'bill-prescription');
  }
  const templates=()=>[...(b.state.prescriptionTemplates||[])].sort((a,c)=>a.name.localeCompare(c.name));
  function templateTools() {
    return b.canManage('clinical')?`<div class="card-body between"><p class="muted small">Save medicine lists by treatment name and reuse them while billing.</p>${button('Prescription templates','clinical-templates','','small')}</div>`:'';
  }
  function templatePicker() {
    const lists=templates();
    return `<div class="sop-section form-stack">${lists.length?`${select('Prescription template','prescriptionTemplate',[['','Choose by treatment / template name'],...lists.map(t=>[t.templateId,t.name])],'')}<div class="row">${button('Add to prescription','clinical-template-apply','','small')}${button('Manage templates','clinical-templates','','small ghost')}</div>`:`<div class="between"><span class="muted small">Reuse medicines with a named template.</span>${button('Create template','clinical-template-new','','small')}</div>`}<p class="muted small">Adds medicines only. Review for this patient before saving.</p></div>`;
  }
  function templateListContent() {
    return templates().map((template) => `<section class="sop-section mb"><strong>${esc(template.name)}</strong><p class="muted small">${esc(parse(template.medicationsJson).map((medicine) => medicine.medicineName).join(', '))}</p><div class="row">${button('Edit','clinical-template-edit',template.templateId,'small')}${button('Archive','clinical-template-archive',template.templateId,'small ghost')}</div></section>`).join('') || '<p class="muted">No templates yet. Create your first medicine list.</p>';
  }
  async function templateList() {
    if(!b.canManage('clinical'))throw new Error('Clinical Manage access is required.');
    if($('#bill-form'))b.captureBillDraft();
    await b.refresh();
    b.drawer('Prescription templates','Name each list for its treatment. Select it in Prescription while billing.',`<div class="between mb">${button('Create template','clinical-template-new','','small primary','plus')}</div>${templateListContent()}`,'',null);
  }
  function templateForm(template=null) {
    if(!b.canManage('clinical'))throw new Error('Clinical Manage access is required.');
    if($('#bill-form'))b.captureBillDraft();
    const medicines = template ? parse(template.medicationsJson) : [{}];
    const body = `<div class="form-stack prescription-template-form">
      ${field('Template name / treatment','templateName',template?.name||'','text','required maxlength="100" placeholder="Enter your own treatment name"')}
      <datalist id="template-rx-options">${(b.state.prescribingMedicines||[]).map(m=>`<option value="${esc(m.name)}"></option>`).join('')}</datalist>
      <datalist id="template-rx-reasons"><option value="Pain"></option><option value="Fever"></option><option value="Swelling"></option></datalist>
      <div id="template-rx-rows">${medicines.map(m=>billMedicine({...m,rowId:crypto.randomUUID()},{},true)).join('')}</div>
      <div class="prescription-template-actions">
        ${button('Add medicine','clinical-template-medicine-add','','small','plus')}
        <p class="muted small">No medicine prices needed.</p>
      </div>
    </div>`;
    b.drawer(template?'Edit prescription template':'Create prescription template','Save a medicine list to reuse while billing.',body,'Save template',async(data,key)=>{
      const medications=readPrescriptionRows($('#drawer-form'));
      await b.mutate('prescription.template.save',{...(template?{templateId:template.templateId,revision:template.revision}:{}),name:data.templateName,medications},key);
      b.closeDrawer();b.render();b.notify('Prescription template saved.');
    });
    bindPrescriptionInputs($('#drawer-form'));
  }
  async function applyTemplate() {
    const id=$('#bill-form [name="prescriptionTemplate"]')?.value;
    if(!id)throw new Error('Choose a prescription template.');
    b.captureBillDraft();const draft=b.billDraft;
    await b.refresh();
    if(b.billDraft!==draft||draft.visitId||!b.canManage('clinical'))throw new Error('Reopen the bill to review this prescription.');
    const template=templates().find(t=>t.templateId===id);
    if(!template)throw new Error('This template is no longer available. Choose another template.');
    const copied=parse(template.medicationsJson).map(m=>{
      if(m.serviceId){
        const saved=(b.state.prescribingMedicines||[]).find(s=>s.serviceId===m.serviceId);
        if(!saved||saved.name!==m.medicineName||saved.unit!==m.unit)throw new Error('A template medicine changed or was archived. Edit the template and review its medicines first.');
      }
      return {...m,rowId:crypto.randomUUID()};
    });
    const medications=draft.care?.medications||[];
    if(medications.length+copied.length>30)throw new Error('Use up to 30 prescription medicines. Remove some before adding this template.');
    draft.care={...(draft.care||{}),medications:[...medications,...copied]};draft.dirty=true;(draft.open||={}).rx=true;b.render();b.notify(`${template.name} added. Review the prescription for this patient.`);
  }
  function bindPrescriptionInputs(form) {
    form.addEventListener('input',event=>{
      const row=event.target.closest('.bill-rx-row');if(!row||!event.target.matches('[data-rx-name]'))return;
      const saved=(b.state.prescribingMedicines||[]).find(m=>m.name.toLowerCase()===event.target.value.trim().toLowerCase()),unit=$('[data-rx-unit]',row);
      if(row.dataset.originalName?.toLowerCase()!==event.target.value.trim().toLowerCase()){row.dataset.strength='';row.dataset.dose='';row.dataset.duration='';}
      if(saved){unit.value=saved.unit;row.dataset.serviceId=saved.serviceId;row.dataset.originalName=saved.name;}else if(row.dataset.originalName?.toLowerCase()!==event.target.value.trim().toLowerCase())unit.value='item';
    });
    form.addEventListener('change',event=>{
      const input=event.target,row=input.closest('.bill-rx-row');if(!row||!input.matches('[data-rx-when]'))return;
      for(const [key,value] of [['at','time'],['needed','needed']]){
        const box=$(`[data-rx-${key}]`,row),on=input.value===value;box.hidden=!on;box.required=on;if(on)box.focus();else box.value='';
      }
    });
  }
  function billingHistoryCard(record) {
    const amendments=(b.state.amendments||[]).filter(a=>a.invoiceId===record.invoiceId);
    return `<article class="visit-card billing-care-record"><div class="visit-head between"><div><h3>${esc(b.stamp(record.recordedAt))}</h3><p class="muted small">${esc(b.memberName(record.doctorUserId))} · Saved with bill</p></div><div class="row">${b.canManage('clinical')?button('Add amendment','clinical-bill-care-amend',record.invoiceId,'small','plus'):''}</div></div>${visitDetails({...record,status:'Billing record',completedAt:record.recordedAt},false,false)}${amendments.length?`<div class="card-body">${amendments.map(a=>`<div class="sop-note"><strong>${esc(b.stamp(a.createdAt))} · ${esc(b.memberName(a.userId))}</strong><p>${esc(a.note)}</p></div>`).join('')}</div>`:''}</article>`;
  }
  function prescriptionHistoryCard(record) {
    const meds=parse(record.medicationsJson),date=record.recordedAt||record.completedAt||record.startedAt;
    const final=Boolean(record.invoiceId)||record.status==='Completed';
    const action=record.invoiceId?'clinical-care-prescription':'clinical-prescription',id=record.invoiceId||record.visitId;
    return `<article class="visit-card prescription-history-card"><div class="visit-head between"><div><h3>${esc(b.stamp(date))}</h3><p class="muted small">${esc(b.memberName(record.doctorUserId))}${final?'':' · Draft prescription'}</p></div>${final&&meds.length?button('Print prescription',action,id,'small','print'):''}</div><div class="card-body">${meds.length?prescription({doctorName:b.memberName(record.doctorUserId),date,medicines:meds}):`<h3>Prescription notes</h3><p>${esc(record.prescription||'')}</p>`}</div></article>`;
  }
  function filesHistory(patientId) {
    const rows=(b.state.attachments||[]).filter(f=>f.patientId===patientId).sort((a,c)=>String(c.createdAt).localeCompare(String(a.createdAt)));
    const add=b.canManage('clinical')?`<div class="card-body between"><p class="muted small">Add an X-ray, image or PDF directly to this patient.</p>${button('Add report / image','clinical-patient-file',patientId,'small primary','plus')}</div>`:'';
    if(!rows.length)return add+'<div class="card-body muted">No reports or images saved for this patient.</div>';
    return add+rows.map(f=>{
      const visit=(b.state.visits||[]).find(v=>v.visitId===f.visitId&&v.patientId===patientId);
      const bill=(b.state.billCareRecords||[]).find(r=>r.invoiceId===f.invoiceId&&r.patientId===patientId),care=visit||bill,treatment=parse(care?.treatmentsJson)[0]?.name;
      const canArchive=b.canManage('clinical')&&(b.state.user.role!=='DOCTOR'||(care?care.doctorUserId===b.state.user.userId:f.createdBy===b.state.user.userId));
      return `<article class="visit-card report-history-card"><div class="visit-head"><h3>${esc(f.category)} · ${esc(f.fileName)}</h3><p class="muted small">Added ${esc(b.stamp(f.createdAt))} · ${esc(b.memberName(f.createdBy))}</p>${care?`<p class="small">Related care: ${esc(treatment||'Consultation')} · ${esc(b.stamp(care.recordedAt||care.startedAt))} · ${esc(b.memberName(care.doctorUserId))}</p>`:'<p class="small muted">Patient file · no linked visit</p>'}</div><div class="card-body between"><div><a class="text-btn" href="/attachment?attachmentId=${encodeURIComponent(f.attachmentId)}" target="_blank" rel="noopener">${esc(f.category)} · ${esc(f.fileName)}</a>${f.tooth?`<p class="small mt">Area / site: ${esc(f.tooth)}</p>`:''}<p class="muted small">${Math.ceil(Number(f.byteSize)/1024)} KB</p></div>${canArchive?button('Archive','clinical-file-archive',f.attachmentId,'small ghost'):''}</div></article>`;
    }).join('');
  }
  function patientFileForm(patientId) {
    if(!b.canManage('clinical'))throw new Error('Clinical Manage access is required.');
    const patient=b.patient(patientId);if(!patient)throw new Error('Choose a patient.');
    const care=[...(b.state.visits||[]).filter(v=>v.patientId===patientId).map(v=>({...v,key:'visit:'+v.visitId,date:v.startedAt})),...(b.state.billCareRecords||[]).filter(r=>r.patientId===patientId).map(r=>({...r,key:'bill:'+r.invoiceId,date:r.recordedAt}))]
      .filter(r=>b.state.user.role!=='DOCTOR'||r.doctorUserId===b.state.user.userId).sort((a,c)=>String(c.date).localeCompare(String(a.date)));
    const options=[['','Patient only · no linked visit'],...care.map(r=>[r.key,`${b.day(r.date)} · ${parse(r.treatmentsJson).map(t=>t.name).filter(Boolean).join(', ')||'Consultation'} · ${b.memberName(r.doctorUserId)}`])];
    let sentFile=null,sentMeta='',sentKey='';
    b.drawer('Add report / image',`${patient.name} · ${patient.mrn}`,
      `<div class="form-stack">${select('File category','patientFileCategory',['Report','Image','X-ray','Before','After','Other'],'Report')}${select('Related care · optional','patientFileCare',options,'')}${field('Area / site · optional','patientFileSite','','text','maxlength="30"')}<label>Choose file<input type="file" id="patient-file" accept="image/png,image/jpeg,application/pdf" required></label><p class="muted small">PNG, JPG or PDF, up to 10 MB. No new consultation is created.</p></div>`,
      'Upload file',async data=>{
        const file=$('#patient-file')?.files?.[0];if(!file)throw new Error('Choose a file.');if(!file.size||file.size>10485760)throw new Error('Choose a non-empty file up to 10 MB.');
        const link=data.patientFileCare||'',meta={patientId,category:data.patientFileCategory,tooth:data.patientFileSite,...(link.startsWith('visit:')?{visitId:link.slice(6)}:link.startsWith('bill:')?{invoiceId:link.slice(5)}:{})};
        const signature=JSON.stringify(meta);if(sentFile!==file||sentMeta!==signature){sentKey=crypto.randomUUID();sentFile=file;sentMeta=signature;}
        const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('The file could not be read.'));reader.readAsDataURL(file);});
        await b.api('attachment-upload',{payload:{...meta,fileName:file.name,dataBase64:encoded},requestKey:sentKey});
        await b.refresh();b.closeDrawer();b.render();b.notify('File added to the patient.');
      });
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
    if(action==='clinical-templates')await templateList();
    else if(action==='clinical-template-new')templateForm();
    else if(action==='clinical-template-edit'){
      await b.refresh();const template=templates().find(t=>t.templateId===id);if(!template)throw new Error('Template no longer available.');templateForm(template);
    }else if(action==='clinical-template-archive'){
      const template=templates().find(t=>t.templateId===id);if(!template)throw new Error('Template no longer available.');
      const inDrawer = Boolean(el.closest('.drawer'));
      await b.mutate('prescription.template.archive',{templateId:id,revision:template.revision});
      if(inDrawer)await templateList();
      b.notify('Template archived. Saved patient prescriptions stay unchanged.');
    }else if(action==='clinical-template-apply'){
      el.disabled=true;try{await applyTemplate();}finally{if(el.isConnected)el.disabled=false;}
    }
    else if(action==='clinical-template-medicine-add'){
      const rows=$('#template-rx-rows');if(rows.children.length>=30)throw new Error('Use up to 30 prescription medicines.');rows.insertAdjacentHTML('beforeend',billMedicine({}, {}, true));
    }else if(action==='clinical-template-medicine-remove')el.closest('.bill-rx-row').remove();
    else if(action==='clinical-patient-file')patientFileForm(id);
    else if(action==='clinical-bill-medicine-add'){
      b.captureBillDraft();const care=b.billDraft.care||(b.billDraft.care={medications:[]});if(care.medications.length>=30)throw new Error('Use up to 30 prescription medicines.');care.medications.push({rowId:crypto.randomUUID(),medicineName:'',quantity:1,unit:'item'});b.render();
    }else if(action==='clinical-bill-medicine-remove'){
      const row=el.closest('.bill-rx-row'),rowId=row.dataset.rowId,fromBill=row.dataset.fromBill==='true';row.remove();b.captureBillDraft();
      if(fromBill)b.billDraft.lines.filter(l=>l.sourceRowId===rowId).forEach(l=>{delete l.invoiceLineId;delete l.sourceRowId;delete l.sourceRowKind;});
      else b.billDraft.lines=b.billDraft.lines.filter(l=>l.sourceRowId!==rowId);
      b.render();
    }else if(action==='clinical-bill-care-amend')b.simpleAction('Add amendment','The original care record stays unchanged.',area('Amendment','note','','required maxlength="10000"'),'Save amendment','bill.care.amend',{invoiceId:id});
    else if(action==='clinical-care-prescription'){
      const record=b.state.billCareRecords.find(r=>r.invoiceId===id);
      showPrescription(b.patient(record.patientId), {doctorName:b.memberName(record.doctorUserId),date:record.recordedAt,medicines:parse(record.medicationsJson)});
    }else if(action==='clinical-patient-start'||action==='clinical-bill-record'){
      await recordPatient(id,action==='clinical-bill-record');
    }else if(action==='clinical-treatment-add'||action==='clinical-medicine-add'){
      const medicine=action==='clinical-medicine-add';
      const target=$(medicine?'#clinical-medications':'#clinical-treatments');
      if(target.children.length>=30)throw new Error('Use up to 30 rows.');
      target.insertAdjacentHTML('beforeend',row(medicine?'medicine':'treatment'));
    }else if(action==='clinical-row-remove')el.closest('[data-clinical-kind]').remove();
    else if(action==='clinical-prescription'){
      const visit=b.state.visits.find(v=>v.visitId===id);
      showPrescription(b.patient(visit.patientId), {doctorName:b.memberName(visit.doctorUserId),date:visit.completedAt,medicines:parse(visit.medicationsJson)});
    }else if(action==='clinical-file-archive')b.simpleAction('Archive file','The original remains in the clinical archive.',area('Reason','reason','','required maxlength="1000"'),'Archive file','attachment.archive',{attachmentId:id});
    else if(action==='clinical-bill-dismiss')b.simpleAction('No bill needed','Keep this clinical visit without a billing request.','<p>The clinical record remains unchanged.</p>','Confirm','visit.billDismiss',{visitId:id});
    else if(action==='clinical-bill'){
      const visit=source(id);if(!visit)throw new Error('Refresh billing to load this visit.');
      const lines=visit.treatments.map(billingLine);
      if(!b.startBill(visit.patientId,false,false,id))return true;
      Object.assign(b.billDraft,{visitId:id,prescriptionJson:visit.prescriptionJson,lines:lines.length?lines:[{description:'',quantity:'1',unit:'item',unitPrice:''}]});
      b.render();
    }
    return true;
  }
  function bindBill(form) {
    bindPrescriptionInputs(form);
    form.addEventListener('input',event=>{
      const line=event.target.name==='quantity'?event.target.closest('.bill-line.item'):null;
      if(line?.dataset.sourceRowId){
        // Follow the bill quantity until the clinician prescribes a different amount.
        const rx=$$('.bill-rx-row',form).find(el=>el.dataset.fromBill&&el.dataset.rowId===line.dataset.sourceRowId),prescribed=rx&&$('[data-rx-quantity]',rx);
        const before=b.billDraft.lines.find(l=>l.sourceRowId===line.dataset.sourceRowId)?.quantity;
        if(prescribed&&(prescribed.value===before||Number(event.target.value)>Number(prescribed.value)))prescribed.value=event.target.value;
      }
      const row=event.target.closest('.bill-rx-row');if(!row)return;
      const care=readBillCare(),m=care?.medications.find(m=>m.rowId===row.dataset.rowId),slot=$('.bill-rx-supply',row);
      if(event.target.matches('[data-rx-name]')&&slot)slot.innerHTML=m?rxSupply(m,b.billDraft):'';
    });
    form.addEventListener('change',event=>{
      const input=event.target,rxRow=input.closest('.bill-rx-row');
      if(rxRow&&!input.matches('[data-supply-id]')){
        b.captureBillDraft();const draft=b.billDraft,med=draft.care?.medications.find(m=>m.rowId===rxRow.dataset.rowId),line=draft.lines.find(l=>l.sourceRowId===rxRow.dataset.rowId),dom=$$('.bill-line.item',form).find(el=>el.dataset.sourceRowId===rxRow.dataset.rowId);
        if(line&&dom){
          if(!med?.serviceId){dom.remove();}
          else {const next=billingLine(med),same=next.serviceId===line.serviceId;next.quantity=same?String(Math.min(Number(line.quantity),Number(med.quantity))):next.quantity;if(same)next.unitPrice=line.unitPrice;for(const key of ['serviceId','description','unit','quantity','unitPrice'])$('[name="'+key+'"]',dom).value=next[key];dom.dataset.catalogueUnitPrice=String(next.catalogueUnitPrice);}
          b.captureBillDraft();
        }
        return;
      }
      if(input.name==='prescriptionVisitId'){
        b.captureBillDraft();
        try{chooseSource(b.billDraft,input.value);b.render();}catch(error){b.notify(error.message);b.render();}
        return;
      }
      if(!input.matches('[data-supply-id]'))return;
      b.captureBillDraft();const draft=b.billDraft;
      try{
        if(input.checked){const item=(draft.visitId?source(draft.visitId)?.medications:draft.care?.medications)?.find(m=>m.rowId===input.dataset.supplyId);const line=billingLine(item);draft.lines=draft.lines.filter(l=>l.serviceId||l.description?.trim()||Number(l.unitPrice)>0);draft.lines.push(line);}
        else draft.lines=draft.lines.filter(l=>l.sourceRowId!==input.dataset.supplyId);
        draft.dirty=true;b.render();
      }catch(error){input.checked=false;b.notify(error.message);}
    });
  }
  return {templateTools,templateListContent,healthForm,healthView,visitNote,editor,readRows,bindEditor,visitDetails,prescription,showPrescription,pending,supplyEditor,careNoteEditor,clinicianPicker,updateTags,linkMedicine,unlinkMedicine,billOnlyHistory,billingHistoryCard,prescriptionHistoryCard,filesHistory,readBillCare,updateBillSources,handle,bindBill,pharmacy};
}
