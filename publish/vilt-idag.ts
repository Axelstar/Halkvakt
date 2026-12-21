// "Flest viltolyckor i dag" on the wildlife pages (kort #687, form B): today's two windows, worked out in the visitor's own
// browser from the sun at the middle of the municipality. Nothing is fetched and nothing is stored.
//
// The windows are DECISIONS #1131's simplified ones: from an hour before sunrise to half an hour after it, and from sunset to
// four hours after it. The share beside them is counted from the accidents themselves, never from the window.
//
// viltIdag is written into the page as it stands here (String(viltIdag)), so the tests run the same code as the visitor. It
// may therefore use nothing from outside itself.

export type Idag = {
  manad: number; rad: number[]; summa: number; fonster: { morgon: string; kvall: string } | null;
  inne: boolean[]; andel: number | null; nuMorgon: boolean; nuKvall: boolean; toppar: number[];
};

export function viltIdag(M: number[][], LAT: number, LON: number, nuMs: number): Idag {
  const TZ = "Europe/Stockholm", MIN = 60000;
  const delar = (ms: number) => {
    const p: Record<string, number> = {};
    new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(new Date(ms)).forEach((x) => { p[x.type] = parseInt(x.value, 10); });
    return p;
  };
  // Sunrise and sunset (ms, UTC) of a day, to five minutes: NOAA's formula. null when the sun does not rise or does not set.
  const sol = (y: number, m: number, d: number) => {
    const bas = Date.UTC(y, m - 1, d), dag = Math.round((bas - Date.UTC(y, 0, 1)) / 864e5) + 1, g = (2 * Math.PI / 365) * (dag - 0.5);
    const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dek = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) -
      0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const la = (LAT * Math.PI) / 180, x = Math.cos((90.833 * Math.PI) / 180) / (Math.cos(la) * Math.cos(dek)) - Math.tan(la) * Math.tan(dek);
    if (x > 1 || x < -1) return null;
    const ha = (Math.acos(x) * 180) / Math.PI, fem = (min: number) => bas + Math.round(min / 5) * 5 * MIN;
    return { upp: fem(720 - 4 * (LON + ha) - eqt), ned: fem(720 - 4 * (LON - ha) - eqt) };
  };
  const fonster = (y: number, m: number, d: number) => {
    const s = sol(y, m, d);
    return s && { morgon: [s.upp - 60 * MIN, s.upp + 30 * MIN], kvall: [s.ned, s.ned + 240 * MIN] };
  };
  const kl = (ms: number) => { const p = delar(ms); return ("0" + p.hour).slice(-2) + "." + ("0" + p.minute).slice(-2); };

  const nu = delar(nuMs), idag = fonster(nu.year, nu.month, nu.day);
  const g = delar(Date.UTC(nu.year, nu.month - 1, nu.day - 1, 12)), igar = fonster(g.year, g.month, g.day);
  const rad = M[nu.month - 1], summa = rad.reduce((a, b) => a + b, 0);
  // The month's two hours with most accidents, for the days without a sunrise or a sunset.
  const toppar = rad.map((n, h) => [n, h]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 2).map((x) => x[1]).sort((a, b) => a - b);
  const ut: Idag = { manad: nu.month, rad, summa, fonster: null, inne: [], andel: null, nuMorgon: false, nuKvall: false, toppar };
  if (!idag) return ut;

  ut.fonster = { morgon: kl(idag.morgon[0]) + "–" + kl(idag.morgon[1]), kvall: kl(idag.kvall[0]) + "–" + kl(idag.kvall[1]) };
  ut.nuMorgon = nuMs >= idag.morgon[0] && nuMs < idag.morgon[1];
  // A summer evening's window runs past midnight: yesterday's may still be open.
  ut.nuKvall = (nuMs >= idag.kvall[0] && nuMs < idag.kvall[1]) || (!!igar && nuMs >= igar.kvall[0] && nuMs < igar.kvall[1]);
  // How much of each clock hour lies in today's windows, past midnight too.
  const par = [idag.morgon, idag.kvall].map((f) => { const p = delar(f[0]), a = p.hour * 60 + p.minute; return [a, a + (f[1] - f[0]) / MIN]; });
  let inne = 0;
  for (let h = 0; h < 24; h++) {
    const a = h * 60;
    let del = 0;
    par.forEach((f) => [-1440, 0, 1440].forEach((s) => { del += Math.max(0, Math.min(a + 60, f[1] + s) - Math.max(a, f[0] + s)); }));
    del = Math.min(60, del);
    ut.inne.push(del >= 30);
    inne += (rad[h] * del) / 60;
  }
  ut.andel = summa > 0 ? Math.round((100 * inne) / summa) : null;
  return ut;
}

/** The boxes, the sentence and the bars, filled from the page's own numbers. The boxes are hidden until the script has run, so a
 *  page without it (a search engine, a printout) says the general sentence and shows no empty clock times.
 *  D: lat, lon, M = accidents per month and hour, E = 1 for a month whose row is the municipality's own and 0 for the county's,
 *  lan = the county's name, ar = the years. */
export const IDAG_SKRIPT = `(function(){
var viltIdag=${String(viltIdag)};
var D=window.HV_VILT,r=viltIdag(D.M,D.lat,D.lon,Date.now()),egen=!!D.E[r.manad-1];
var man=['januari','februari','mars','april','maj','juni','juli','augusti','september','oktober','november','december'][r.manad-1];
var namn=man.charAt(0).toUpperCase()+man.slice(1),var_=egen?'i kommunen':'i '+D.lan;
function el(id){return document.getElementById(id);}
el('idag-dag').textContent=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm',weekday:'long',day:'numeric',month:'long'});
if(r.fonster){
el('idag-m').textContent='kl. '+r.fonster.morgon;el('idag-k').textContent='kl. '+r.fonster.kvall;
[['idag-morgon',r.nuMorgon],['idag-kvall',r.nuKvall]].forEach(function(x){if(x[1]){el(x[0]).classList.add('nu');el(x[0]).querySelector('em').hidden=false;}});
el('idag-rutor').hidden=false;
if(r.andel!==null)el('idag-andel').textContent='I '+man+' har '+r.andel+' % av viltolyckorna '+var_+' skett under de här timmarna, som är fem och en halv av dygnets timmar.';
}else{var a=r.toppar[0],b=r.toppar[1];
el('idag-andel').textContent='Solen går inte '+(r.manad>3&&r.manad<10?'ned':'upp')+' här i dag. I '+man+' har flest viltolyckor '+var_+' skett kl. '+(b===a+1?a+'–'+(b+1):a+'–'+(a+1)+' och kl. '+b+'–'+(b+1))+'.';
r.toppar.forEach(function(h){r.inne[h]=true;});}
var max=Math.max.apply(null,r.rad)||1;
r.rad.forEach(function(n,h){var i=document.createElement('i');i.style.height=Math.max(2,Math.round(100*n/max))+'%';if(r.inne[h])i.className='inne';
i.setAttribute('data-tip',namn+' kl. '+h+'–'+(h+1)+': '+n.toLocaleString('sv-SE')+(n===1?' olycka ':' olyckor ')+D.ar);el('idag-staplar').appendChild(i);});
el('idag-figtext').textContent=namn+' '+var_+', timme för timme: '+r.summa.toLocaleString('sv-SE')+' olyckor '+D.ar+'.'+' De ljusa staplarna är '+(r.fonster?'dagens timmar':'timmarna')+' ovan.'+
(egen?'':' Kommunen har för få olyckor i '+man+' för egna tal.');
el('idag-fig').hidden=false;
})();`;
