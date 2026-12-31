export const flatback={id:'flatback-mud-crab',name:'Flatback mud crab',scientific:'Eurypanopeus depressus',
 shields:[0],salt:.62,length:.008,spread:.006,width:1.34,height:.402,density:1160,food:'sedimentFood',half:.42,
 rate:.032,assimilation:.29,maintenance:.00068,exposure:.0016,seed:69173};

// Parallel shields share a continuous trunk. All lateral coordinates are
// in units of carapace length. Stretch the clearance envelope to the outer
// edges but count the lens shared by the two ellipsoids only once. After
// scaling to unit spheres the plane of intersection is at x = separation.
const spacing=.38,separation=spacing/flatback.width;
export const doubleCrab={...flatback,id:'double-crab',name:'Double crab',scientific:'Imagined species',
 animal:true,zone:'Shallows',pace:.036,shields:[-spacing/2,spacing/2],width:flatback.width+spacing,
 volumeWidth:flatback.width*(1+1.5*separation-.5*separation**3),rate:.012,seed:92737};

// Tidal banks supply a different pool of settlers from the rock shelf.
// Width and height are in lengths of the shield, before the legs and claws.
export const marshMudCrab={id:'marsh-mud-crab',name:'Marsh mud crab',scientific:'Panopeus obesus',
 animal:true,zone:'Marsh & swale',pace:.047,shields:[0],salt:.54,length:.014,spread:.014,width:1.34,height:.431,
 density:1160,food:'meiofauna',half:.001,rate:.012,assimilation:.41,maintenance:.00061,exposure:.00094,seed:73433,
 clearance:1.1,meal:'picking tiny prey from the mud'};

export const goby={id:'naked-goby',name:'Naked goby',scientific:'Gobiosoma bosc',
 salt:.5,length:.026,spread:.019,width:.158,height:.174,density:1043,food:'meiofauna',half:.001,
 rate:.027,assimilation:.43,maintenance:.00064,exposure:.009,seed:85931};
export const colonists=[flatback,goby];
const withSketches=[...colonists,doubleCrab];
const bank=[marshMudCrab];
const byId=new Map([...withSketches,...bank].map(s=>[s.id,s]));
export const reefColonists=(sketches,base)=>base?.stem?bank:sketches?withSketches:colonists;
export const reefTraits=a=>byId.get(a.speciesId);

// In a paired shield the large crusher sits on the outside. The feeding
// claws face one another, leaving a gap between the tips at full reach.
export const scoopSide=(a,offset)=>offset?-Math.sign(offset):a.rank<.5?1:-1;
