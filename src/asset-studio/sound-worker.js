import {callPhrases,callVariants,voiceSeed,synthesize} from './sound-synthesis.js';
import {BoundaryChords} from './island-shore/section-rays.js';

// Return each section and phrase as soon as it is ready. Position,
// paths, voice selection and time belong to playback.
self.onmessage=({data:{rate,sections}})=>{
 for(const [index,section] of sections.entries()){
  const query=BoundaryChords.sample(section);
  self.postMessage({index,query},[query.p.buffer,query.t.buffer,query.nodes.buffer,query.next.buffer]);
 }
 if(rate)for(const kind of callPhrases){
  const samples=Array.from({length:callVariants},(_,i)=>synthesize(kind,{},.4,voiceSeed(i),rate));
  self.postMessage({kind,samples},samples.map(s=>s.buffer));
 }
 self.postMessage({done:true});
};
