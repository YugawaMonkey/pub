'use strict';
(()=>{
 const byId=id=>document.getElementById(id);
 const years=window.ROUTE_HISTORY_YEARS.filter(y=>y.status==='ready'&&y.page).sort((a,b)=>b.year-a.year);
 function oldLink(){
   const value=new URLSearchParams(location.hash.slice(1)).get('year');
   const entry=years.find(e=>String(e.year)===value);
   if(entry)location.replace(entry.page);
 }
 oldLink();
 window.addEventListener('hashchange',oldLink);
 const {sum,dataset,base}=window.ROUTES;
 const number=x=>x.toLocaleString('ja-JP',{minimumFractionDigits:1,maximumFractionDigits:1});
 const date=s=>s.replaceAll('-','.');
 byId('period').textContent=date(sum.first)+' 〜 '+date(sum.last);
 byId('distance').textContent=number(sum.km);
 byId('days').textContent=sum.days;
 byId('hours').textContent=number(sum.movingHours);
 byId('trips').textContent=sum.trips;
 byId('prefs').textContent=sum.pref;
 const cards=byId('cards');
 for(const y of years){
   const info=dataset[y.year],link=document.createElement('a');
   link.className='year-card';
   link.href=y.page;
   link.setAttribute("aria-label",(y.label||y.year+"年")+"の地図と統計、"+number(info.km)+" km、記録"+info.days+"日、宿泊旅行"+info.trips+"回");
   const extra=info.first.slice(0,4)!=y.year?`<em>${info.first.slice(0,4)}年${+info.first.slice(5,7)}月から</em>`:'';
   link.innerHTML=`<div><div class="year">${y.year}<small>年</small>${extra}</div><div class="year-data"><span>${number(info.km)} km</span><span>${info.days}日</span><span>旅行 ${info.trips}回</span></div></div><div class="go"><svg aria-hidden="true"><use href="#arrow"/></svg></div>`;
   cards.appendChild(link);
 }
 // Each path is independent, including the two sides of a recording gap.
 function unpack(str){
   let i=0,x=0,y=0;
   const path=[];
   function delta(){
     let v=0,b,shift=0;
     do{b=str.charCodeAt(i++)-63;v|=(b&31)<<shift;shift+=5;}while(b>=32);
     return v&1?~(v>>>1):v>>>1;
   }
   while(i<str.length){y+=delta();x+=delta();path.push([y/1e6,x/1e6]);}
   return path;
 }
 const map=L.map('map',{zoomControl:false,preferCanvas:true,zoomSnap:.1,zoomDelta:1,scrollWheelZoom:false,minZoom:4,maxZoom:18,attributionControl:true,zoomAnimation:false});
 L.control.zoom({position:'topright',zoomInTitle:'拡大',zoomOutTitle:'縮小'}).addTo(map);
 const reset=byId('reset');
 const home=L.control({position:'topright'});
 home.onAdd=()=>{L.DomEvent.disableClickPropagation(reset);return reset;};
 home.addTo(map);
 const bounds=L.latLngBounds(sum.bounds.slice(0,2),sum.bounds.slice(2));
 function fit(){
   map.invalidateSize({pan:false});
   const pad=matchMedia('(max-width:900px)').matches?0:byId('map').parentNode.querySelector('.totals').offsetWidth+24;
   map.fitBounds(bounds,{paddingTopLeft:[pad+16,25],paddingBottomRight:[pad?60:12,32],animate:false});
 }
 fit();
 reset.onclick=fit;
 let timer;
 window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(fit,140)});
 map.createPane('coast').style.zIndex=150;
 L.geoJSON(base,{pane:'coast',interactive:false,style:{weight:.9,color:'#9eb9bc',fillOpacity:1,fillColor:'#f7f8f2'}}).addTo(map);
 const tiles=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',{maxZoom:18,minZoom:5,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>'});
 let errors=0;
 tiles.on('tileerror',()=>{if(++errors>3)byId('warning').hidden=false});
 tiles.on('tileload',()=>{errors=0;byId('warning').hidden=true});
 tiles.addTo(map);
 const palette=getComputedStyle(document.documentElement);
 const tracks=[];
 for(const mode of ['stop','unknown','car','train','walk']){
   const paths=years.flatMap(y=>dataset[y.year].tracks[mode].map(unpack));
   const weight=mode==='stop'?2.4:mode==='unknown'?3.2:4.2;
   const opts={interactive:false,smoothFactor:.65,opacity:.98,dashArray:mode==='unknown'?'6 7':null};
   const line=L.polyline(paths,{...opts,color:palette.getPropertyValue('--'+mode).trim(),weight});
   if(mode!=='stop')L.polyline(line.getLatLngs(),{...opts,color:'white',weight:weight+2.6,opacity:.94}).addTo(map);
   tracks.push(line);
 }
 for(const line of tracks)line.addTo(map);
})();
