import {readdirSync,readFileSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';

export function testPages(root){
 const pages=[];
 function visit(dir){
  for(const file of readdirSync(join(root,dir),{withFileTypes:true})){
   const path=dir+'/'+file.name;
   if(file.isDirectory()){visit(path);continue;}
   if(!file.name.endsWith('.html'))continue;
   const report=path.startsWith('tests/results/');
   const group=report?'Saved reports':/^studio-|^asset-/.test(file.name)?'Asset studio':
    /^water-|^sea-/.test(file.name)?'Water':/^sand-|^beach-|^live-|^rtx-/.test(file.name)?'Beach and sand':'Other experiments';
   const title=readFileSync(join(root,path),'utf8').match(/<title[^>]*>([^<]+)<\/title>/i)?.[1].trim();
   const label=report?dir.split('/').at(-1):file.name.slice(0,-5);
   pages.push({path,group,label,title});
  }
 }
 visit('tests');
 pages.push({path:'graphics-health.html',group:'Other experiments',label:'graphics-only-check'});
 return pages.sort((a,b)=>a.label.localeCompare(b.label));
}

// Only filenames and titles enter the studio. Each test runs in its own page.
export function testPagesPlugin(){
 let out,root;
 return {name:'studio-test-pages',config(config){
  root=resolve(config.root||'.');
  const pages=testPages(root);
  return {define:{__STUDIO_TEST_PAGES__:JSON.stringify(pages)},
   build:{rollupOptions:{input:['index.html',...pages.map(p=>p.path).filter(p=>p.startsWith('tests/')&&!p.startsWith('tests/results/'))].map(p=>join(root,p))}}};
 },configResolved(config){out=resolve(root,config.build.outDir);},
 writeBundle(){cpSync(join(root,'tests/results'),join(out,'tests/results'),{recursive:true});}};
}
