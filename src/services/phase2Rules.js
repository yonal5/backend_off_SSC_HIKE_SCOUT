export const documentFields = ['birthCertificate','postalIdentity','parentsAcceptance','healthApplication'];
export const clean = (v, max=200) => typeof v === 'string' ? v.trim().slice(0,max) : '';
export const isId = v => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);
export const dateValue = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v)) ? new Date(v) : null;
export function registrationState(settings={}, now=Date.now()) {
  const deadline = settings.deadline ? new Date(settings.deadline).getTime() : null;
  return { open: settings.registrationOpen !== false && (deadline===null || (Number.isFinite(deadline) && now < deadline)), deadline: settings.deadline || null, eventDate: settings.eventDate || null, message: settings.message || '' };
}
export function checklist(profile, participants, records) {
  const categories = new Map();
  for (const r of records) {
    if (!['Observation','Challenge'].includes(r.category)) continue;
    const key=String(r.participant); if (!categories.has(key)) categories.set(key,new Set()); categories.get(key).add(r.category);
  }
  const scouts = participants.map(p=>({id:String(p._id), name:p.fullName, rank:p.scoutRank||'', review:p.reviewStatus||'Pending', eligibility:p.eligibilityStatus||'Pending review', recordCategories:[...(categories.get(String(p._id))||[])], detailsComplete:Boolean(p.fullName?.trim() && Number.isInteger(p.age) && p.age>0 && ['Male','Female'].includes(p.gender))}));
  const checks = [
    ['School details', ['schoolName','schoolAddress','district','schoolPhone','scoutGroup'].every(k=>Boolean(profile[k]?.trim()))],
    ['Exactly eight scouts',scouts.length===8],
    ['Declared scout count matches',profile.participantCount===scouts.length && scouts.length===8],
    ['Scout details complete',scouts.length===8 && scouts.every(p=>p.detailsComplete)],
    ['Every scout has one record category',scouts.length===8 && scouts.every(p=>p.recordCategories.length===1)],
    ...documentFields.map(k=>[k,profile.applicationDocuments?.[k]===true]),
    ['All scouts approved and eligible',scouts.length===8 && scouts.every(p=>p.review==='Approved' && p.eligibility==='Eligible')]
  ].map(([label,ok])=>({label,ok}));
  return {checks,scouts,complete:checks.every(c=>c.ok),passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export function validWindow(start,end) {return Boolean(start && end && end>start);}
