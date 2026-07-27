'use strict';
let DATA, map, markersLayer, selected = null, chart = null;
const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('es-MX');

function yearLabel(key){return key.replace('mat_','').replace('_','–');}
function classification(base,current){const pct=base ? ((current-base)/base)*100 : 0; return pct>5?'growth':pct<-5?'decline':'stable';}
function signed(n){return `${n>0?'+':''}${nf.format(n)}`;}
function pctSigned(n){return `${n>0?'+':''}${n.toFixed(1)} %`;}
function markerIcon(cls){return L.divIcon({className:'',html:`<div class="marker-div marker-${cls}" style="width:18px;height:18px"></div>`,iconSize:[18,18],iconAnchor:[9,9]});}

async function init(){
  const res=await fetch('data/beta_b.json'); DATA=await res.json();
  map=L.map('map',{zoomControl:true}).setView([19.38,-99.13],11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
  markersLayer=L.layerGroup().addTo(map);
  populateControls(); bindEvents(); render();
}
function populateControls(){
  DATA.years.forEach(y=>$('yearSelect').add(new Option(yearLabel(y),y)));
  $('yearSelect').value=DATA.years[DATA.years.length-1];
  [...new Set(DATA.inmuebles.map(x=>x.alcaldia))].sort().forEach(x=>$('alcaldiaSelect').add(new Option(x,x)));
  [...new Set(DATA.inmuebles.map(x=>x.nivel))].sort().forEach(x=>$('nivelSelect').add(new Option(x,x)));
}
function bindEvents(){
  ['searchInput','alcaldiaSelect','nivelSelect','yearSelect'].forEach(id=>$(id).addEventListener(id==='searchInput'?'input':'change',render));
  $('clearBtn').addEventListener('click',()=>{ $('searchInput').value='';$('alcaldiaSelect').value='';$('nivelSelect').value='';$('yearSelect').value=DATA.years[DATA.years.length-1]; selected=null; closeDetail(); render();});
  $('downloadBtn').addEventListener('click',()=>{const a=document.createElement('a');a.href='data/proyecciones_beta_b.csv';a.download='proyecciones_beta_b_por_cct_e_inmueble.csv';a.click();});
}
function filtered(){
  const q=$('searchInput').value.trim().toLowerCase(), alc=$('alcaldiaSelect').value, niv=$('nivelSelect').value;
  return DATA.inmuebles.filter(x=>(!alc||x.alcaldia===alc)&&(!niv||x.nivel===niv)&&(!q||[x.inmueble,x.codigo_dga,x.idinmueble,...x.ccts.flatMap(c=>[c.cct,c.nombre])].join(' ').toLowerCase().includes(q)));
}
function render(){
  const items=filtered(), year=$('yearSelect').value, baseYear=DATA.years[0]; markersLayer.clearLayers();
  const bounds=[];
  items.forEach(x=>{const base=x.proyecciones[baseYear], curr=x.proyecciones[year], cls=classification(base,curr); const m=L.marker([x.lat,x.lon],{icon:markerIcon(cls)}).addTo(markersLayer); bounds.push([x.lat,x.lon]);
    m.bindPopup(`<div class="popup-title">${x.inmueble}</div><div class="popup-meta">${x.alcaldia} · ${x.codigo_dga}</div><div class="popup-number">${nf.format(curr)}</div><div class="popup-meta">Matrícula ${yearLabel(year)}</div>`);
    m.on('click',()=>showDetail(x));
  });
  if(bounds.length) map.fitBounds(bounds,{padding:[28,28],maxZoom:14});
  updateStats(items,year); $('resultCount').textContent=`${items.length} inmueble${items.length===1?'':'s'} visible${items.length===1?'':'s'}`;
  if(selected && items.some(x=>x.idinmueble===selected.idinmueble)) showDetail(items.find(x=>x.idinmueble===selected.idinmueble),false);
}
function updateStats(items,year){
  const baseYear=DATA.years[0], base=items.reduce((a,x)=>a+x.proyecciones[baseYear],0), curr=items.reduce((a,x)=>a+x.proyecciones[year],0), diff=curr-base, pct=base?diff/base*100:0;
  $('statInmuebles').textContent=nf.format(items.length); $('statCct').textContent=nf.format(items.reduce((a,x)=>a+x.ccts.length,0)); $('statBase').textContent=nf.format(base); $('statYear').textContent=nf.format(curr); $('statYearLabel').textContent=`Matrícula ${yearLabel(year)}`; $('statChange').textContent=`${signed(diff)} (${pctSigned(pct)})`;
}
function showDetail(x,activate=true){
  selected=x; const year=$('yearSelect').value, baseYear=DATA.years[0], base=x.proyecciones[baseYear], curr=x.proyecciones[year], diff=curr-base, pct=base?diff/base*100:0, cls=classification(base,curr);
  $('emptyDetail').hidden=true;$('detailContent').hidden=false;$('detailName').textContent=x.inmueble;$('detailMeta').textContent=`${x.alcaldia} · DGA ${x.codigo_dga} · ${x.ccts.length} CCT`;$('detailBadge').textContent=x.nivel;$('detailBase').textContent=nf.format(base);$('detailYearLabel').textContent=yearLabel(year);$('detailYear').textContent=nf.format(curr);$('detailVariation').textContent=`${signed(diff)} · ${pctSigned(pct)}`;$('detailVariation').className=cls;
  $('cctList').innerHTML=x.ccts.map(c=>{const cb=c.proyecciones[baseYear],cy=c.proyecciones[year],d=cy-cb,p=cb?d/cb*100:0;return `<article class="cct-item"><button type="button"><strong>${c.cct}</strong><span>${c.turno||'Turno no especificado'} · ${c.nivel}</span></button><div class="cct-projection"><b>${nf.format(cb)}</b> → <b>${nf.format(cy)}</b> (${signed(d)}, ${pctSigned(p)})</div></article>`}).join('');
  document.querySelectorAll('.cct-item button').forEach(b=>b.addEventListener('click',()=>b.parentElement.classList.toggle('open')));
  drawChart(x); if(activate)$('detailPanel').classList.add('active');
}
function closeDetail(){$('detailPanel').classList.remove('active');$('emptyDetail').hidden=false;$('detailContent').hidden=true;}
function drawChart(x){
  const labels=DATA.years.map(yearLabel), values=DATA.years.map(y=>x.proyecciones[y]); if(chart)chart.destroy(); chart=new Chart($('trendChart'),{type:'line',data:{labels,datasets:[{label:'Matrícula',data:values,borderWidth:2,pointRadius:3,tension:.25}]},options:{responsive:true,plugins:{legend:{display:false}},scales:{y:{beginAtZero:false,ticks:{precision:0}},x:{ticks:{maxRotation:45,minRotation:45}}}}});
}
init().catch(err=>{console.error(err);document.body.innerHTML='<p style="padding:2rem">No fue posible cargar el visor. Ejecuta el proyecto desde GitHub Pages o un servidor local.</p>';});
