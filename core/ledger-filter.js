'use strict';
const LedgerFilter = (() => {
  function bounds(period, today) {
    const date = new Date(today + 'T00:00:00Z');
    const year = date.getUTCFullYear(), month = date.getUTCMonth(), day = date.getUTCDate();
    const iso = (m, d) => new Date(Date.UTC(year, m, d)).toISOString().slice(0, 10);
    if (period === 'all') return ['', ''];
    if (period === 'today') return [today, today];
    if (period === 'yesterday') return [iso(month, day-1), iso(month, day-1)];
    const previous = period.startsWith('previous-') ? 1 : 0;
    if (period.endsWith('week')) {
      const monday = day - (date.getUTCDay()+6)%7 - previous*7;
      return [iso(month,monday), iso(month,monday+6)];
    }
    const width = period.endsWith('year') ? 12 : period.endsWith('quarter') ? 3 : 1;
    const first = Math.floor(month/width)*width - previous*width;
    return [iso(first,1), iso(first+width,0)];
  }
  function select(rows, rules) {
    const {start,end,classification,category,min,max,sort} = rules;
    const term = rules.search.trim().toLowerCase();
    const description = r => r.note || r.party || r.ref || '';
    const value = r => r.cents*(r.sign||1);
    const parts = sort.split('-');
    const list = rows.filter(r => {
      if ((start && r.date<start)||(end && r.date>end)||(min!==null && value(r)<min)||(max!==null && value(r)>max)) return false;
      const lines = Finance.lines(r);
      if (!lines.some(l => (!category || category===l.category) && (!classification || l.classification===classification || (classification==='all-expenses' && ['expense','interest'].includes(l.classification))))) return false;
      return !term || [r.id,r.category,r.party,r.method,r.note,r.ref,r.vehicle,r.equipment,r.settlement,r.job,...lines.map(l=>l.category)].join(' ').toLowerCase().includes(term);
    });
    return list.sort((a,b)=>{
      const cmp=parts[0]==='amount' ? value(a)-value(b) : parts[0]==='description' ? description(a).localeCompare(description(b)) : a[parts[0]].localeCompare(b[parts[0]]);
      return (parts[1]==='desc' ? -cmp : cmp) || a.id.localeCompare(b.id);
    });
  }
  return {bounds,select};
})();
