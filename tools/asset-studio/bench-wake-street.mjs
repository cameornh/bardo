import {street} from './wake-street.js';
import {channel} from './shore-wake.js';

const cases={
 beach:{},reverse:{sign:-1},rotate:{axis:'z'},shorterStep:{hz:30},
 noRock:{rock:false},viscous:{nu:.012},noHead:{head:0},smallKick:{seed:1e-5,seconds:160},long:{seconds:240},
 centered:{mode:'centered'},original:{mode:'original'}
};
if(process.argv.includes('--refine')){
 cases.double={scale:2};cases.triple={scale:3};
}
for(const [name,options] of Object.entries(cases)){
 const {result}=street(options);
 console.log(JSON.stringify({name,...result}));
}
for(const [name,options] of Object.entries({forward:{},reverse:{sign:-1},open:{shape:'open'},basin:{shape:'basin'}})){
 const {stats}=channel({shared:true,seconds:60,...options});
 console.log(JSON.stringify({name,experiment:'foam and basin',...stats}));
}
