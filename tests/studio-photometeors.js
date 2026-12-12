const papers={
 bows:['Lynch & Schwartz · Rainbows and fogbows','https://doi.org/10.1364/AO.30.003415'],
 diffraction:['Shaw & Neiman · Coronas and cloud iridescence','https://pubmed.ncbi.nlm.nih.gov/12570269/'],
 ice:['Forster & Mayer · Ice crystals in observed 22° halos','https://acp.copernicus.org/articles/22/15179/2022/'],
 glory:['Laven · Atmospheric glories','https://doi.org/10.1364/AO.44.005667'],
 aerosol:['Asano · Pinatubo aerosol size from Bishop’s rings','https://doi.org/10.1029/93GL00512'],
 bending:['Young · Inferior mirages: an improved model','https://doi.org/10.1364/AO.54.00B170'],
 shimmer:['Horizontal-path image motion measurements','https://opg.optica.org/ao/abstract.cfm?uri=ao-61-32-9646'],
 stars:['Osborn et al. · Atmospheric scintillation','https://academic.oup.com/mnras/article/452/2/1707/1067913'],
 flash:['Young · Green flashes and mirages','https://opg.optica.org/opn/abstract.cfm?uri=opn-10-3-31'],
 twilight:['Lee & Hernández-Andrés · Twilight purple light','https://doi.org/10.1364/AO.42.000445'],
 rays:['Van Den Broeke et al. · Conditions for crepuscular rays','https://doi.org/10.1175/2010MWR3162.1']
};
const entries=[
 ['bow','Primary and secondary rainbows','Sunlit rain opposite the morning Sun. The inner bow has red on its outer edge. The fainter secondary reverses that order, with a darker band between the two.','bows',['Double bow in Alaska','Double bow over Seattle','Double bow over Kyiv']],
 ['fog','Fogbow','Morning sunlight entering fine droplets in humid marine air. Diffraction spreads the colours across each other and leaves a broad, pale arc opposite the Sun.','bows',['Morning fog over a field','Florida fogbow','Full-circle fogbow']],
 ['corona','Solar corona','Look through a thin liquid-cloud veil toward the Sun. Droplets of similar size produce compact rings around the bright centre. Smaller droplets spread the rings farther apart.','diffraction',['Solar diffraction corona','Rings at Beinn Mhòr','Corona at the Golden Gate']],
 ['irisation','Cloud irisation','In a forming cloud, droplet size can change across a filament. The same diffraction that forms a corona produces patches of colour tracing the cloud edge. The camera looks slightly to one side of the Sun.','diffraction',['Irising altocumulus','Parker Canyon, Arizona','Irisation along a cloud edge']],
 ['halo','22° solar halo','Look toward the Sun through a high ice veil. Refraction through hexagonal crystals concentrates light along a roughly 22° circle, with red on the inside. Gaps in cirrus leave gaps in the halo.','ice',['Halo over Großkrotzenburg','China Beach halo','Cirrostratus with a 22° halo']],
 ['lunarhalo','22° lunar halo','A bright February Moon shines through high ice cloud. The ice sets the same angular radius as in daylight. The available moonlight determines how much of the ring is visible.','ice',['Moon ring over Tasmania','Halo in Manitoba','Colorado Moon halo']],
 ['lunarcorona','Lunar corona','The same Moon and hour, seen through thin liquid cloud. Compare the compact coloured rings with the much wider lunar ice halo.','diffraction',['Lunar corona','Coloured lunar rings','Moon over Marki']],
 ['glory','Glory','At 2.2 km above sea level, look down with the Sun behind you. Light scattered back by the illuminated cloud forms small rings around the antisolar point. Their radius depends on droplet size.','glory',['Glory around an aircraft shadow','Glory at An Teallach','Glory and Brocken spectre']],
 ['bishop','Bishop’s ring','A volcanic aerosol layer scatters sunlight into a broad, faint aureole with a reddish outer region. This view sets volcanic aerosol optical depth to 0.28. The ordinary beach starts at zero.','aerosol',['Eyjafjallajökull aerosol, 2010','Krakatoa eyewitness plate, 1884','Davis’s diffraction geometry, 1886']],
 ['mirage','Inferior mirage','Cool air over warmer Gulf water, light wind and a low eye position bend grazing sightlines. Inspect the distorted, inverted lower image of the setting Sun. The third reference also shows how the same islands appear under other refractive conditions.','bending',['Grand Traverse Bay','Miraged solar limb','Farallon Islands in three conditions']],
 ['shimmer','Heat shimmer','Heated sand and turbulent air distort a distant dune sightline. The live view shows the motion. The aircraft reference makes the same kind of distortion especially easy to see in an exhaust plume.','shimmer',['Jet-exhaust shimmer','Warm beach in Brittany','Heat shimmer in Namibia']],
 ['scintillation','Stellar scintillation','On a clear January evening, Sirius is low over the beach. The longer turbulent path increases its fluctuations in brightness and colour. In the live view, watch the point near the centre. The other two references record the changing colours over time.','stars',['Sirius recording · still frame','Sirius colour trail','Fifteen-second Sirius exposure']],
 ['flash','Green flash','At last solar contact, dispersion and a near-surface mirage can expose a short green upper rim. This magnified view starts at that instant over warm water, with a short camera exposure (−2.15 EV) to resolve the limb. Move the solar hour away from contact to see it vanish.','flash',['Evolution of the solar rim','Green flash at the horizon','Inferior-mirage green flash']],
 ['twilight','Twilight colours','After sunset the lower atmosphere lies in shadow while higher air still receives sunlight. Face the solar azimuth to compare the warm horizon with the cooler upper sky.','twilight',['Dawn at Shelly Beach','Red twilight over water','Late twilight at sea']],
 ['rays','Crepuscular rays','A low Sun illuminates humid air through gaps in broken cloud. Alternating lit and shaded paths appear to fan from the Sun. Their contrast depends on the cloud arrangement and the amount of scattering air.','rays',['Sun over Lake Hāwea','Rays in Florida','Pearl Harbor sunset']]
];

function element(tag,text){
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 return node;
}
function link(href,label){
 const a=element('a',label);a.href=href;return a;
}
function figure(src,label,alt){
 const f=element('figure'),a=link(src);
 a.className='image';
 const img=element('img');img.src=src;img.alt=alt;img.loading='lazy';
 a.append(img);
 const caption=element('figcaption');caption.append(element('strong',label));
 f.append(a,caption);
 return {f,caption};
}
async function show(){
 const read=async name=>{
  const response=await fetch('/optics-references/'+name);
  if(!response.ok)throw Error(response.statusText);
  return response.json();
 };
 const [first,more]=await Promise.all([read('credits.json'),read('observations/credits.json')]);
 const gallery=document.querySelector('#gallery'),jump=document.querySelector('#jump');
 for(const [id,name,conditions,paper,labels] of entries){
  const article=element('article'),header=element('header');article.id=id;
  if(id==='lunarhalo'){const anchor=element('span');anchor.id='observations';gallery.append(anchor);}
  const beachUrl='/?scene=asset-studio&test=wetland&seed=2187&photometeor=';
  const url=beachUrl+id;
  header.append(element('h2',name),link(url,'Open this beach view ↗'));
  article.append(header,element('p',conditions));
  const row=element('div');row.className='comparison';
  const shot=figure('/optics-references/beach/'+id+'.webp','Shell Island Beach',name+' in the Shell Island Beach simulation');
  shot.caption.append('Simulation capture');row.append(shot.f);
  const records=[first[id],more[id+'-2'],more[id+'-3']];
  for(const [i,record] of records.entries()){
   const src=record.file.endsWith('.webm')?'/optics-references/observations/scintillation-still.webp':record.file;
   const {f,caption}=figure(src,labels[i],labels[i]+' · '+name);
   caption.append(link(record.source,record.author||'Original source'),' · ',link(record.licenseUrl,record.license));
   if(record.file.endsWith('.webm'))caption.append(' · ',link(record.file,'Play recording'));
   row.append(f);
  }
  article.append(row);
  if(id==='mirage'){
   const variants=element('div');variants.className='mirage-views';
   for(const [key,title,description] of [
    ['mirage-red','Red sunset over the Gulf','Later solar contact in hazier air, photographed at −1.8 EV.'],
    ['mirage-land','From the Gulf toward the dunes','460 m offshore, looking back across warm water from 1.8 m above mean sea level.']
   ]){
    const variant=figure('/optics-references/beach/'+key+'.webp',title,description);
    variant.caption.append(description,' · ',link(beachUrl+key,'Open this beach view ↗'));
    variants.append(variant.f);
   }
   article.append(variants);
  }
  const [title,href]=papers[paper],research=element('p');research.className='papers';
  research.append('Research · ',link(href,title));
  if(id==='flash')research.append(' · ',link('https://aty.sdsu.edu/papers/JOSA/GF-vis.html','Young · Visual adaptation and green flashes'));
  if(id==='bishop')research.append(' · ',link('https://old.meteoros.de/bishop/bishope.htm','Pinatubo field photograph'));
  const bench=['bow','fog','corona','irisation','halo'].indexOf(id);
  const related={mirage:['thermal-mirage.html','Thermal mirage test'],flash:['studio-green-flash.html','Green flash test'],twilight:['studio-twilight.html','Twilight test']};
  if(bench>=0)research.append(' · ',link('studio-spectral-optics.html?study=sky&weather='+bench,'Spectral bench'));
  if(related[id])research.append(' · ',link(...related[id]));
  article.append(research);gallery.append(article);jump.add(new Option(name,id));
 }
 jump.onchange=()=>{if(jump.value)location.hash=jump.value;};
 gallery.setAttribute('aria-busy','false');
 const target=document.getElementById(location.hash.slice(1));
 if(target){jump.value=target.id;target.scrollIntoView();}
}
show().catch(()=>{const gallery=document.querySelector('#gallery');gallery.setAttribute('aria-busy','false');gallery.textContent='The reference index could not be loaded. Reload the gallery from the local preview.';});
