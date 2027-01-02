import {infauna,sandFilters} from './burrowing-valves.js';
import {moundView} from './island-shore/mound-survey.js';
import {bindVertexWobble,vertexWobbleControls} from './vertex-wobble.js';
import {prepareAeolianBed} from './island-shore/aeolian.js';
import {standingStock} from './coastal-props.js';
import {LiquidHeat} from './liquid-heat.js';
import {bindPerformance,collapseControls,performanceControls} from './performance-controls.js';
import {FireDynamics} from './fire-dynamics.js';
import {emitters} from './fire-spectrum.js';
import {fireControls} from './fire-controls.js';
import {lightningControls} from './lightning-controls.js';
import {skyControls,skyObservation,frameObservation} from './sky-observations.js';
import {BeachHands} from './island-shore/hands.js';
import {gels} from './island-shore/gels.js';
import {bindGrabGesture,handReach,beachHandSizes} from './grab-gesture.js';
import {physicalGrip} from './physical-hand.js';
import {grabBulkMaterials} from './bulk-grip.js';
import {stormRecord} from './barrier-geology.js';
import {installIslandFinishes,installSpectralPresets} from './spectral-presets.js';
import {upgradeOrganismLabels} from './organism-materials.js';
import {studioFinishes as finishes} from './spectral-optics.js';
import {bindPainterly,painterlyControls,livePainterlyDefaults} from './painterly-finish.js';
import {bindThermalRadius} from './thermal-patch-radius.js';
import {bindPatchUnion,patchUnionControls} from './patch-union.js';
import {bindDepthUnion,depthUnionControls} from './scene-depth-union.js';
import {bindBeachDetail,beachRenderingControls} from './beach-detail.js';
import {StudioClock} from './studio-clock.js';
import {AirCurrents} from './air-current.js';
import {LightningHeat} from './lightning-heat.js';
import {phaseOffsetDeg} from './coastal-astronomy.js';
import {lunarClockHours} from './coastal-irradiance.js';
import {startDecisionWorker} from './wildlife-decision-runner.js';
import {startWildlifeWorker} from './wildlife-runner.js';
import {startPerception} from './perception.js';
import {BeachPresentation,DrawQueue,beachDecisionSteps} from './playback-pacing.js';
import {advanceIsland,BeachTurns} from './island-clock.js';
import {startWindWorker} from './wind-runner.js';
import {bindScreenBlend,screenBlendControls,writeScreenBlendParams} from './screen-blend.js';
import {briefSquidSurvey} from './coastal-migration.js';
import {advanceSurveyCalendar,seekSquidVisit} from './squid-visit.js';
import {microSurvey as microLife,sampleView} from './coastal-microhabitat.js';
import {followWildlife} from './wildlife-follow.js';
import {imaginedById,occupiedInterior,occupiedRock,tubeWormView,wildlifeView,smallWildlifeView,smallWildlifeSeat} from './wildlife-camera.js';
import {supportedOptic} from './polished-view.js';
import {installEquipment,placementPose} from './studio-equipment.js';
import {grabBodies,dropBodies} from './sphere-grip.js';
import {StudioWalk,bindWalkMouse} from './walk.js';
import {bindMaterialHover} from './material-hover.js';
import {bindFieldTools,fieldControls} from './material-field-controls.js';
import {MarkBrush,strokePattern,bindBrushControls,brushControls,sculptToolbar,showBrushControls,toolOptions} from './paint-brush.js';
import {SculptGuide,brushPlacement,onStrokePlane,strokePlane} from './sculpt-guide.js';
import {branch,placements} from './curve-tree.js';
import {MAX_MARKS,brushCopies,strokePoints} from './gaussian-marks.js';
import {studioTests,workbenchStore} from './workbenches.js';
import {assemblyControls,bindAssemblyControls} from './assembly-controls.js';
import {insertSelection} from './assembly.js';
import {familySampler} from './family.js';
import {familyControls,bindFamilyControls} from './family-controls.js';
import {exportAsset,importAsset,importFamily,familyKind} from './asset-package.js';
import {anchorRetention} from './attachment-material.js';
import {structureBody} from './fracture.js';
import {disturbDeposit} from './deposit-tools.js';
import {nearVolume} from './sediment-hand.js';
import {liftGround,moveChunk,releaseChunk,strikeGround} from './ground-interaction.js';
import {AuthoredWaveContacts} from './authored-wave-contacts.js';
import {looseKind} from './loose-matter.js';
import {windAt} from './wind.js';
import {Wetland} from './wetland.js';
import {raftSpecies,findSwimmer} from './raft-fauna.js';
import {raftView} from './shore-sources.js';
import {worldAtShore,findVault} from './coastal-fauna.js';
import {vaultKinds} from './lantern-hermit.js';
import {DEFAULT_COASTAL_CLIMATE,climateAtmosphere,coastalDatum,gulfTideState,stationPressure,lunarGeometry,seasonalRegime} from './coastal-climate.js';
import {WindSand} from './wind-sand.js';
import {WindSea} from './ocean.js';
import {implicitStamp} from './implicit-surface.js';
import {asset,part,stamp,material,clone,uid,addStudioPresets,validateLibrary,History,recordKey,sampleTrack,MATERIAL_FIELDS,LIMITS,DEFAULT_PART_BLEND,MAX_LIBRARY_BYTES,MAX_WIND_SPEED,worldPartCount} from './model.js';
import {motionSound,handlingSound} from './sound-contacts.js';
import {heldMass} from './sound-work.js';
import {StudioSound} from './studio-sound.js';
import {BirdCalls} from './bird-gape.js';
import {StudioPhysics} from './physics.js';
import {PhysicsPreparation} from './physics-preparation.js';
import {jointDefaults,recordForceKey,sampleForces} from './physics-data.js';
import {LibraryStore} from './storage.js';
import {Baker} from './baker.js';
import {StudioView,partMatrix} from './view.js';
import * as THREE from 'three';
import {nightCommunity,nightId,darkness} from './night-life/residents.js';
import {strokeLimit,removeLastStroke} from './sculpt-strokes.js';
import {StudioHistory} from './studio-history.js';
import './style.css';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const poseInputs=()=>['position','rotation','scale'].map((key)=>`<label>${key==='rotation'?'Rotation (°)':key==='position'?'Position (m)':'Scale'}<span class="studio-vector">${['X','Y','Z'].map((axis,i)=>`<input aria-label="${key} ${axis}" data-pose="${key}" data-axis="${i}" type="number" step="${key==='rotation'?1:.05}" ${key==='scale'?'min=".01" max="100"':''}>`).join('')}</span></label>`).join('');
export async function startStudioApp(boot={mark(){},finish(){},fail:console.error},session){
 // Snapshot harnesses supply their own options. The normal studio uses the live finish.
 let {store,cpuOnly=false,curves=true,sceneUnion=false,patchUnion=session===undefined,painterly=session===undefined,testId=new URLSearchParams(location.search).get('test')}=session??{};
 const live=session===undefined,stampLimit=live?strokeLimit:LIMITS.stamps;
 // Preserve bookmarks from the shoreline development build.
 if(live&&testId==='wetland-shore'){
  const url=new URL(location.href);
  testId='wetland';url.searchParams.set('test',testId);
  window.history.replaceState(window.history.state,'',url);
 }
 const liveBeach=live&&testId==='wetland';
 const baseTest=studioTests.find(t=>t.id===testId)||studioTests[0];
 const params=new URLSearchParams(location.search),rawSeed=params.get('seed');
 const test=baseTest.selectSpace?{...baseTest,...baseTest.selectSpace(params.get('space'))}:baseTest;
 const seed=test.seed===undefined?undefined:(/^\d{1,10}$/.test(rawSeed)&&Number(rawSeed)<=0xffffffff?Number(rawSeed):test.seed);
 store??=test.create?workbenchStore(test,params.get('ground'),seed,live):new LibraryStore();
 document.title='Asset / material studio';document.body.innerHTML=`<main id="asset-studio">
 <header><label class="studio-test-label">Studio test<select id="studio-test">${studioTests.map(t=>'<option value="'+t.id+'">'+t.name+'</option>').join('')}</select></label><select id="studio-mode" aria-label="Workspace"><option value="world">World · place assets</option><option value="asset">Asset · sculpt / paint / animate</option></select><button id="studio-full-pause" aria-pressed="false" aria-keyshortcuts="P" title="Freeze or resume the entire scene (P)">Pause all</button><button id="studio-controls" aria-expanded="true">Hide controls</button><button id="studio-undo">Undo</button><button id="studio-redo">Redo</button><button id="studio-save">Save locally</button><button id="studio-export">Export library</button><button id="studio-import">Import library</button><input id="studio-file" type="file" accept="application/json,.json" hidden></header>
 <section class="studio-viewport"><canvas id="studio-canvas" aria-label="Asset studio 3D viewport" tabindex="0"></canvas><span id="studio-crosshair" aria-hidden="true" hidden>+</span><span id="studio-hover-material" hidden></span><div id="studio-hint">Left: active tool · right drag: orbit · middle drag: pan · wheel: zoom · F: frame placements</div>${sculptToolbar}<div class="studio-readouts"><div id="studio-notice" role="status" aria-live="polite"></div><div id="studio-comparison"></div><div id="studio-rates"></div></div></section>
 <aside>
 ${test.id==='wetland'?beachRenderingControls(sceneUnion||patchUnion,live?vertexWobbleControls:''):
   live?'<fieldset><legend>Rendering</legend>'+vertexWobbleControls+'</fieldset>':''}
 <fieldset id="studio-optics-panel"><legend>Light and reflections</legend>
 <label ${test.lightStudy?'hidden':''}>Surface<select id="studio-optic-mode" ><option value="shell">Polished shell</option><option value="strokes">Gaussian rays</option></select></label>
 <label><input type="checkbox" id="studio-headlamp">Camera light</label>
 <label><input type="checkbox" id="studio-bounce">Local bounced light</label>
 <label ${test.poolJets||test.id==='wetland'?'':'hidden'}><input type="checkbox" id="studio-water-bounce" checked> Water reflection</label>
 <label ${test.poolJets?'':'hidden'}>Ripple strength <output id="studio-ripple-label"></output><input type="range" id="studio-ripple" min="0" max="2" step=".05" value="1"></label>
 <div id="studio-light-study" ${test.opticExperiment?'':'hidden'}>
 <label>Sun intensity <output id="studio-direct-label"></output><input type="range" id="studio-direct" min="0" max="4" step=".05" value="${test.lightStudy?2:1}"></label>
 <label>Sky fill <output id="studio-fill-label"></output><input type="range" id="studio-fill" min="0" max="2" step=".01" value="${test.lightStudy ? .1 : 1}"></label>
 </div>
 <label>Bounce gain <output id="studio-gain-label"></output><input type="range" id="studio-gain" min="0" max="50" step=".1" value="${live?1.5:3}"></label>
 <small id="studio-optic-info"></small></fieldset>
 ${patchUnion?patchUnionControls:sceneUnion?depthUnionControls:''}
 ${painterly?painterlyControls:''}
 ${screenBlendControls}
 <fieldset><legend>Sound</legend><label class="studio-check"><input id="studio-sound" type="checkbox" checked> Enable studio sound</label><label>Volume<input id="studio-volume" type="range" min="0" max="100" step="1" value="60"></label><output id="studio-sound-status" aria-live="polite"></output>${test.auditions?`<div id="studio-auditions">${test.spaces?'<label>Listening space<select id="studio-space">'+test.spaces.map(s=>'<option value="'+s.id+'">'+escape(s.name)+'</option>').join('')+'</select></label>':''}<div class="studio-audition-buttons">${test.auditions.map(({label})=>'<button type="button">'+escape(label)+'</button>').join('')}</div><output id="studio-audition-result" aria-live="polite"></output></div>`:''}</fieldset>
 <fieldset><legend>Asset library</legend><label>Asset<select id="studio-assets"></select></label><div class="studio-row"><button id="studio-new">New</button><button id="studio-copy-asset">Duplicate</button><button id="studio-edit">Edit asset</button></div><label id="studio-view-preset-row" hidden>Frame from<select id="studio-view-preset"><option value="">Current angle</option><option value="threeQuarter">Three-quarter</option><option value="front">Front</option><option value="side">Side</option><option value="top">Top</option></select></label><label>Name<input id="studio-asset-name" maxlength="100"></label><details id="studio-stage"><summary>Stage placement</summary><label>Uniform size (×)<input id="studio-stage-size" type="number" step=".05" min=".01" max="100" value="1"></label>${['offset','rotation'].map(kind=>'<label>'+(kind==='offset'?'Offset from placement point (m)':'Orientation (°)')+'<span class="studio-vector">'+['X','Y','Z'].map(axis=>'<span class="studio-stage-axis"><small>'+axis+'</small><input type="number" aria-label="Stage '+kind+' '+axis+'" id="studio-stage-'+kind+axis+'" step="'+(kind==='offset'?'.1':'1')+'" value="0"></span>').join('')+'</span></label>').join('')}</details><div class="studio-row"><button id="studio-place">Place selected asset</button><button id="studio-frame">Frame placements</button></div><div class="studio-row"><button id="studio-export-asset">Export asset</button><button id="studio-import-asset">Add from file</button><input id="studio-asset-file" type="file" accept="application/json,.json" hidden></div>${familyControls}<small id="studio-library-note">Edits update all placements of an asset. Duplicate it for an independent version.</small></fieldset>
 ${assemblyControls}
 <fieldset id="studio-world-controls"><legend>World</legend><label><input type="checkbox" id="studio-walk">First person</label>${test.seed===undefined?'':`<label>Garden seed<input id="studio-garden-seed" type="number" min="0" max="4294967295" step="1" value="${seed}" required></label><button id="studio-regrow">Regrow test</button><details open id="studio-climate-controls"><summary>Climate &amp; coastal fields</summary><label>Transect view<select id="studio-transect"><option value="overview">Coastal transect overview</option><option value="beach">Gulf beach &amp; berm pioneers</option>${live?'<option value="strandlines">Former strandlines and pioneer grass</option><option value="lagoon">Back-barrier lagoon</option><option value="overwash">Storm overwash fan</option><option value="cove">Across the inlet</option><option value="inlet">Tidal inlet</option><option value="tidal-flats">Tidal flats</option><option value="barrier-survey">Barrier island from above</option><option value="wilsons-plover">Wilson’s plover</option><option value="american-oystercatcher">American oystercatcher</option><option value="diamondback-terrapin">Diamondback terrapin (bay)</option>':''}<option value="wash">Pebbles and shells at the wash line</option><option value="wildlife">Shore wildlife</option><option value="nearshore">Nearshore wildlife &amp; seafloor</option><option value="school">Baitfish school</option><option value="minnows">Swale minnows</option><option value="gnats">Sand gnats</option><option value="drifters">Jellies &amp; man o’ war</option>${live?'<option value="squid">Atlantic brief squid</option><option value="beetle">Beach tiger beetle</option>':''}<option value="meadow">Turtle grass meadow</option>${live?'<option value="shoal">Shoal grass patch</option><option value="spionid">Spionid worm</option><optgroup label="Microhabitats">'+microLife.map(s=>'<option value="'+s.id+'">'+s.name+'</option>').join('')+'</optgroup>':''}${live?'<option value="nacre">Pen shell nacre</option>':''}<option value="ledge">Sea-whip ledge</option><option value="foredune">Foredune crest &amp; sea oats</option><option value="swale">Interdunal swale pond &amp; reeds</option><option value="scrub">Backdune rosemary &amp; sand live oak</option><option value="palms">Maritime palm hammock</option></select></label><button id="studio-find-fauna" type="button">Find wildlife</button><label>Coastal field overlay<select id="studio-coastal-overlay"><option value="natural">Natural appearance</option><option value="moisture">Soil moisture &amp; water table</option><option value="saltSpray">Marine salt spray</option><option value="windExposure">Wind speedup &amp; lee shelter</option><option value="sandMobility">Aeolian sand mobility</option><option value="salinity">Groundwater salinity</option><option value="nutrients">Marine-to-dune nutrient flux</option><option value="primaryProd">Primary productivity &amp; vigor</option></select></label><label>Ecosystem cycle<select id="studio-eco-cycle"><option value="manual">Manual climate (steady)</option><option value="realtime">Live diurnal &amp; tide (1×)</option><option value="diurnal">Diurnal &amp; tidal cycle (240×)</option><option value="seasonal">Seasonal phenology (1 yr / 90 s)</option></select></label><label>Weather regime<select id="studio-weather-regime"><option value="steady">Manual sliders (steady)</option><option value="auto">Auto Gulf synoptic cycle</option><option value="fair">Fair · Gulf sea breeze</option><option value="fog">Coastal marine fog</option><option value="cold-front">Passing cold front</option><option value="thunderstorm">Subtropical thunderstorm</option><option value="tropical-storm">Gulf tropical storm</option><option value="hurricane">Major Gulf hurricane</option></select></label><div class="studio-row"><button id="studio-lightning-btn" type="button">Trigger lightning</button></div><label>Solar hour (h)<output id="studio-climate-solarHour-label"></output><input id="studio-climate-solarHour" type="range" min="0" max="24" step=".1"></label><label><input type="checkbox" id="studio-link-sky" checked>Match moon and tide to solar hour</label><label>Lunar phase<output id="studio-climate-moonPhase-label"></output><input id="studio-climate-moonPhase" type="range" min="0" max="360" step="1"></label><div class="studio-row" style="justify-content:space-between"><small>New</small><small>Full</small><small>New</small></div><button type="button" id="studio-natural-moon">Match phase to date</button><label>Day of year<output id="studio-climate-dayOfYear-label"></output><input id="studio-climate-dayOfYear" type="range" min="1" max="365" step="1"></label><label><span id="studio-sea-label">Sea level offset (m)</span><output id="studio-climate-seaLevelOffset-label"></output><input id="studio-climate-seaLevelOffset" type="range" min="-.5" max="1" step=".02"></label><label>Annual rainfall (m/yr)<output id="studio-climate-precipitation-label"></output><input id="studio-climate-precipitation" type="range" min=".2" max="3.5" step=".05"></label><label>Cloud cover<output id="studio-climate-cloudCover-label"></output><input id="studio-climate-cloudCover" type="range" min="0" max="1" step=".02"></label>${live&&test.id==='wetland'?`<label>Volcanic aerosol optical depth<output id="studio-climate-volcanicAod-label"></output><input id="studio-climate-volcanicAod" type="range" min="0" max=".5" step=".01"></label>`:''}<label>Surface pressure (hPa)<output id="studio-climate-surfacePressure-label"></output><input id="studio-climate-surfacePressure" type="range" min="940" max="1045" step=".01"></label><output id="studio-climate-readout" class="studio-field-readout"></output><output id="studio-ecology-readout" class="studio-field-readout"></output><div class="studio-row"><button type="button" id="studio-save-eco">Save ecology</button><button type="button" id="studio-load-eco">Restore ecology</button></div></details>`}<label>Ground material<select id="studio-ground"></select></label><label>Wind speed (m/s)<output id="studio-wind-speed-label"></output><input id="studio-wind-speed" type="range" min="0" max="${MAX_WIND_SPEED}" step=".5"></label><label>Wind heading (°)<output id="studio-wind-heading-label"></output><input id="studio-wind-heading" type="range" min="-180" max="180" step="1"></label><label>Wind turbulence<output id="studio-wind-turbulence-label"></output><input id="studio-wind-turbulence" type="range" min="0" max="1" step=".05"></label><button data-world-tool="splash" id="studio-splash">Ground impulse</button><button data-world-tool="lift" id="studio-lift">Grab / drop sphere</button><label>Grab radius (m)<output id="studio-grab-radius-label">0.45</output><input id="studio-grab-radius" type="range" min=".12" max="2.4" step=".01" value=".45"></label><label>Ground impulse force (N)<output id="studio-impact-label">5000</output><input id="studio-impact" type="range" min="100" max="50000" step="100" value="5000"></label><label>Placed object<select id="studio-instances"></select></label><div class="studio-row"><button id="studio-copy-instance">Duplicate placement</button><button id="studio-delete-instance">Remove</button></div><small>Wind drives waves and loose sand. Press Play to apply wind and water forces to parts and joints. Heading 0° blows toward +X, 90° toward +Z.</small></fieldset>
 <fieldset id="studio-asset-controls" hidden><legend>Sculpt / paint</legend><label>Part<select id="studio-parts"></select></label><div class="studio-row"><button id="studio-add-part">Add part</button><button id="studio-delete-part">Remove part</button></div><label>Part name<input id="studio-part-name" maxlength="100"></label><label>Blend with adjacent parts<output id="studio-part-blend-label"></output><input id="studio-part-blend" aria-label="Blend with adjacent parts" type="range" min="0" max="1" step=".01"></label><label>Tool<select id="studio-tool"><option value="camera">Camera</option><option value="select" selected>Select</option><option value="nudge">Nudge with force</option><option value="field">Material interaction</option><option value="add">Add volume</option><option value="subtract">Carve</option><option value="paint">Paint material</option>${toolOptions}<option value="insert">Place library selection</option><option value="translate">Move</option><option value="rotate">Rotate</option><option value="scale">Scale</option></select></label><label>Brush shape<select id="studio-shape"><option value="sphere">Sphere / ellipsoid</option><option value="box">Box</option><option value="capsule">Capsule</option></select></label><label>Brush radius (m)<output id="studio-radius-label">0.35</output><input id="studio-radius" type="range" min=".05" max="2" step=".01" value=".35"></label><label>Soft blend (m)<input id="studio-blend" type="range" min="0" max=".6" step=".01" value=".12"></label>${brushControls(live)}<label>Surface spacing (m)<input id="studio-spacing" type="number" min=".05" max=".5" step=".01"></label><label class="studio-check"><input id="studio-gpu" type="checkbox" checked> GPU sculpt sampling, when validated</label><small>Brushes use the selected part’s local axes. Hold Shift to swap Add and Carve. Use [ and ] to resize the brush.</small></fieldset>
 <fieldset><legend id="studio-pose-title">Placement transform</legend><div id="studio-world-tools" class="studio-row"><button data-world-tool="stage">Stage</button><button data-world-tool="camera">Camera</button><button data-world-tool="translate">Move</button><button data-world-tool="rotate">Rotate</button><button data-world-tool="scale">Scale</button><button data-world-tool="select">Select</button><button data-world-tool="nudge">Nudge</button></div>${poseInputs()}<div id="studio-pivot-controls" hidden><label>Part pivot (m)<span class="studio-vector">${['X','Y','Z'].map((axis,i)=>`<input type="number" step=".05" aria-label="Pivot ${axis}" data-pivot="${i}">`).join('')}</span></label><small>Pivot is in the asset's local coordinates. Part animation rotates and scales around it.</small></div></fieldset>
 ${fieldControls(live)}
 <fieldset><legend>Physics preview</legend><div class="studio-row"><button id="studio-physics-reset">Reset physics</button><button id="studio-nudge">Nudge tool</button></div><label>Gravity (m/s²)<input id="studio-gravity" type="number" min="0" max="30" step=".1" value="9.81"></label><label>Drag strength (N per metre)<input id="studio-force-strength" type="number" min="1" max="100000" step="100" value="5000"></label><label>Force continues after release (s)<input id="studio-force-duration" type="number" min="0" max="5" step=".05" value=".25"></label><label class="studio-check"><input id="studio-motors" type="checkbox" checked> Apply joint animation forces</label><small>Press Play physics, then drag a surface to apply force there. Longer drags apply more force, up to 100,000 N. Holding sustains it; off-centre forces also turn the part. Reset returns to the authored arrangement.</small><pre id="studio-physics-status">Physics is stopped. Authoring poses are preserved.</pre></fieldset>
 <fieldset><legend>Selected part · body / joint</legend><label>Part<select id="studio-physics-part"></select></label><label class="studio-check"><input id="studio-fixed" type="checkbox"> Anchor this part in the world</label><label>Connect to<select id="studio-joint-parent"></select></label><label>Joint type<select id="studio-joint-type"><option value="ball">Ball joint</option><option value="flexure">Elastic flexure</option><option value="hinge">Hinge</option><option value="spring">Stretchable spring</option><option value="fixed">Fixed connection</option></select></label><label class="studio-check"><input id="studio-joint-contacts" type="checkbox"> Collide with parent part</label><label>Anchor in asset coordinates (m)<span class="studio-vector"><input data-anchor="0" type="number" step=".05" aria-label="Joint anchor X"><input data-anchor="1" type="number" step=".05" aria-label="Joint anchor Y"><input data-anchor="2" type="number" step=".05" aria-label="Joint anchor Z"></span></label><button id="studio-anchor-pivot">Use part pivot</button><label>Hinge axis<span class="studio-vector"><input data-joint-axis="0" type="number" min="-1" max="1" step=".1" aria-label="Hinge axis X"><input data-joint-axis="1" type="number" min="-1" max="1" step=".1" aria-label="Hinge axis Y"><input data-joint-axis="2" type="number" min="-1" max="1" step=".1" aria-label="Hinge axis Z"></span></label><label>Angular looseness (°)<input id="studio-joint-looseness" type="number" min="0" max="180" step="1"></label><label>Angular elasticity (N·m/rad)<input id="studio-joint-stiffness" type="number" min="0" max="100000" step="10"></label><label>Angular damping (N·m·s/rad)<input id="studio-joint-damping" type="number" min="0" max="10000" step="1"></label><label>Spring extension stiffness (N/m)<input id="studio-joint-extensionStiffness" type="number" min="1" max="1000000" step="100"></label><label>Joint breaking load (N)<input id="studio-joint-breakForce" type="number" min="1" max="1000000000" step="100"></label><small id="studio-joint-note"></small></fieldset>
 <fieldset><legend>Joint force animation</legend><label>Force (N), parent-local axes<span class="studio-vector"><input data-drive="force" data-drive-axis="0" type="number" min="-100000" max="100000" step="10" value="0" aria-label="Animation force X"><input data-drive="force" data-drive-axis="1" type="number" min="-100000" max="100000" step="10" value="0" aria-label="Animation force Y"><input data-drive="force" data-drive-axis="2" type="number" min="-100000" max="100000" step="10" value="0" aria-label="Animation force Z"></span></label><label>Torque (N·m), parent-local axes<span class="studio-vector"><input data-drive="torque" data-drive-axis="0" type="number" min="-100000" max="100000" step="10" value="0" aria-label="Animation torque X"><input data-drive="torque" data-drive-axis="1" type="number" min="-100000" max="100000" step="10" value="0" aria-label="Animation torque Y"><input data-drive="torque" data-drive-axis="2" type="number" min="-100000" max="100000" step="10" value="0" aria-label="Animation torque Z"></span></label><small>Record force keys at times on the timeline. Values interpolate and loop; they never chase a target pose. Forces act equally and oppositely on connected parts. A fixed connection has no movable joint axes. Previously saved pose keys remain in the library as authoring data.</small></fieldset>
 <fieldset><legend>Material library / paint material</legend><label>Material<select id="studio-materials"></select></label><div class="studio-row"><button id="studio-new-material">New material</button><button id="studio-copy-material">Duplicate</button></div><label>Name<input id="studio-material-name" maxlength="100"></label><label>Base color<input id="studio-color" type="color"></label><label>Phase<select id="studio-phase"><option value="solid">Solid</option><option value="granular">Granular</option><option value="liquid">Liquid</option><option value="gas">Gas</option></select></label><label>Surface rendering<select id="studio-surface-mode"><option value="auto">Automatic</option><option value="gaussian">Gaussian surface</option></select></label>${live?`<label>Structural finish<select id="studio-structural-finish">${finishes.map(f=>'<option value="'+f.id+'">'+f.name+'</option>').join('')}</select></label><label>Optical spacing multiplier<input id="studio-optical-scale" type="number" min=".65" max="1.4" step=".01"></label><label>Glass Abbe number (0 disables dispersion)<input id="studio-abbe" type="number" min="0" max="120" step="1"></label>`:''}<div id="studio-material-fields"></div><small>Color and appearance update immediately. Density, friction and rebound affect contacts. Loose sand settles into piles and liquid spreads into pools. Liquidity weakens joint support. Fracture grain runs fibres along the part’s X axis or stacks layers along Y. Overload time controls how long a stressed bond holds.</small></fieldset>
 <details><summary>Diagnostics / local files</summary><label class="studio-check"><input id="studio-cpu-shortcuts" type="checkbox" checked> Faster exact CPU sculpting / picking</label><label class="studio-check"><input id="studio-incremental" type="checkbox" checked> Reuse unchanged sculpt regions</label><pre id="studio-diagnostics"></pre><p>With the local server, saves also go to <code>.local/asset-studio/library.json</code> with a previous-file backup. Export JSON to keep a portable copy or commit selected libraries later. No automatic upload.</p><button id="studio-validate">Check GPU against CPU</button><pre id="studio-validation"></pre></details>
 </aside>
 <footer><button id="studio-play">Play physics</button><button id="studio-key">Record force key</button><button id="studio-delete-key">Delete key</button><label>Time <output id="studio-time-label">0.00 s</output><input id="studio-time" type="range" min="0" max="3" step=".01" value="0"></label><label>Duration (s)<input id="studio-duration" type="number" min=".1" max="120" step=".1" value="3"></label><select id="studio-keys" aria-label="Part keyframes"><option value="">No part keys</option></select></footer>
 </main>`;
 const $=id=>document.getElementById('studio-'+id),loaded=await store.load();let library=installEquipment(loaded.library),mode='world',selectedAsset=library.assets[0].id,selectedPart=library.assets[0].parts[0].id,selectedMaterial=library.materials[0].id,selectedInstance=library.world.instances[0]?.id,worldTool=live&&[undefined,'nudge','select'].includes(test.tool)?'lift':test.tool??'select',time=0,playTime=0,playing=false,previewPose=false,stroke=false,lastStroke=null,history=live?new StudioHistory():new History(),saveTimer,saveChain=Promise.resolve(),disposed=false,frame=0,dirty=new Set(),baking=false,validating=false,bakeMs=0,stop=false,physics=null,forceDrag=null,simulationTotal=0;
 const notice=(s)=>{$('notice').textContent=s;},backend=s=>{$('diagnostics').textContent=s;},currentAsset=()=>library.assets.find(a=>a.id===selectedAsset)||library.assets[0],currentPart=()=>currentAsset().parts.find(p=>p.id===selectedPart)||currentAsset().parts[0],currentMaterial=()=>library.materials.find(m=>m.id===selectedMaterial)||library.materials[0],currentInstance=()=>library.world.instances.find(i=>i.id===selectedInstance),currentPose=()=>mode==='asset'?currentPart().transform:currentInstance()?.transform;
 if(library.world.instances.length){selectedAsset=library.world.instances[0].assetId;selectedPart=currentAsset().parts[0].id;}
 const preparation=new PhysicsPreparation(buildPhysics);
 const begin=()=>{resetPhysics();history.push(library);};
 if(live)installIslandFinishes(installSpectralPresets(library));
 // A repeatable astronomical starting time for any live beach survey.
 // Currents, water level, light and weather retain their usual clocks.
 if(liveBeach&&library.world.climate){
  for(const [key,min,max] of [['solarHour',0,24],['dayOfYear',1,366]]){
   const raw=params.get(key),v=Number(raw);
   if(raw?.trim()&&v>=min&&v<=max)library.world.climate[key]=key==='dayOfYear'?Math.round(v):v;
  }
 }
 const observationId=live&&test.id==='wetland'&&params.get('photometeor');
 const studyId=live&&test.id==='wetland'&&!observationId&&params.get('skyStudy');
 const waveStudy=['lenticular','wave-control'].includes(studyId)?await import('./lenticular-view.js'):null;
 if(waveStudy)library.world.climate=waveStudy.waveStudyClimate(library.world.climate);
 const observation=observationId?await import('./photometeor-views.js'):null;
 const observationAir=observation?.observationClimate(observationId,library.world.climate);
 const hasSky=live&&test.seed!==undefined;
 const skyStudy=hasSky&&!observationId&&!waveStudy&&skyObservation(params.get('skyEvent'),library.world.climate);
 if(skyStudy){
  library.world.climate=skyStudy.climate;
  library.world.wind={...library.world.wind,speed:skyStudy.climate.prevailingWindSpeed};
 }
 if(observationAir){
  observation.addObservationSliders(observationAir,$('climate-volcanicAod').closest('label'));
  library.world.climate=observationAir;
  library.world.wind={...library.world.wind,speed:observationAir.prevailingWindSpeed};
 }
 const vertexGrid=live?bindVertexWobble($,params):null;
 const view=new StudioView($('canvas'),(object,transient)=>{if(!object)return;const pose=currentPose();if(!pose)return;if(mode==='asset'){const pivot=new THREE.Vector3(...currentPart().pivot),p=pivot.clone().multiply(object.scale).applyQuaternion(object.quaternion);pose.position=object.position.clone().sub(pivot).add(p).toArray();}else pose.position=object.position.toArray();pose.rotation=[object.rotation.x,object.rotation.y,object.rotation.z].map(x=>x*180/Math.PI);pose.scale=object.scale.toArray().map(x=>Math.max(.01,Math.min(100,x)));if(mode==='asset')object.matrix.copy(partMatrix(pose,currentPart().pivot));syncPose();if(!transient)changed(false);},begin,{liveStudio:true,volumeTransport:live,vertexGrid,powerPreference:live&&test.id==='wetland'?'high-performance':'low-power'}),baker=new Baker(backend,{incremental:true,longHistories:live});
 if(patchUnion){
  const base=live?1:0;
  const radius=Number(params.get('patchRadius')??base);
  view.patchUnionSettings=bindPatchUnion($,Number.isFinite(radius)?radius:base,live?18:12);
  view.patchUnionSettings.localSubpixel=live&&test.id==='wetland';
  if(live)bindThermalRadius(view,$('patch-radius-value'));
 }
 else if(sceneUnion)view.sceneUnionSettings=bindDepthUnion($,test.id==='wetland');
 if(painterly){view.painterlySettings=bindPainterly($,params,live?livePainterlyDefaults:undefined);view.gpuPatchUnion=true;}
 bindScreenBlend(view,$,params);
 $('headlamp').onchange=()=>{view.headlamp=$('headlamp').checked;};
 const optics=$('optic-mode'),bounce=$('bounce');
 optics.value=params.get('optics')==='shell'?'shell':params.get('optics')==='strokes'||test.opticExperiment?'strokes':'shell';
 bounce.checked=params.has('bounce')?params.get('bounce')==='1':true;
 function applyOptics(){
  view.polished.setMode(optics.value);
  view.indirectOptics=bounce.checked;
  view.reflectPool=$('water-bounce').checked;
  $('water-bounce').disabled=!bounce.checked;
  describeOptics();
 }
 function describeOptics(){
  const surface=view.polished.strokes?'GPU · rays per Gaussian':'GPU · rays per pixel';
  $('optic-info').textContent=(view.opticalParts?.length?surface+' · ':'')+
   (bounce.checked?'GPU · surface bounce · CPU · local ray paths':'Local bounce off');
 }
 function studyLights(){
  const [direct,fill,gain]=['direct','fill','gain'].map(id=>{
   const v=Number($(id).value);$(id+'-label').value=v.toFixed(2)+'×';return v;
  });
  view.shadowUniforms.bounceStrength.value=gain;
  if(!test.opticExperiment)return;
  view.uniforms.sunColor.value.setRGB(1.1,1.02,.88).multiplyScalar(direct);
  if(test.lightStudy)view.uniforms.sunDirection.value.set(-.13,.82,1).normalize();
  view.defaultEnvironment.forEach((v,i)=>{
   view.baseEnvironment[i].copy(v).multiplyScalar(fill);
   view.uniforms.environment.value[i].copy(view.baseEnvironment[i]);
  });
 }
 $('ripple').oninput=()=>{$('ripple-label').value=Number($('ripple').value).toFixed(2)+'×';};
 $('ripple').oninput();
 for(const id of ['direct','fill','gain'])$(id).oninput=studyLights;
 optics.onchange=bounce.onchange=$('water-bounce').onchange=applyOptics;
 applyOptics();
 const hover=bindMaterialHover(view,$('hover-material'));
 const fields=bindFieldTools($,{
  physics:async()=>{if(!physics)await startPhysics();return physics;},current:()=>physics,notice,
  choose:()=>{if(mode==='world')worldTool='field';else $('tool').value='field';attach();},
  display:mode=>{view.fieldDisplay=mode;},
  selectedKey:()=>(mode==='asset'?'editor':selectedInstance)+':'+selectedPart
 });
 view.spectralOptics=live;
 view.sketchWildlife=liveBeach&&params.get('sketches')!=='0';
 view.stormElectricity=live&&test.id==='wetland';
 if(hasSky)view.upperSky=skyStudy?.settings??{};
 view.windDrivenSpray=live&&test.id==='wetland';
 view.balancedBeach=test.id==='wetland'&&params.get('detail')!=='full';
 if(live)view.defaultResolution=.85;
 if(test.id==='wetland')view.beachDetail=bindBeachDetail($,view,live);
 if(live)view.resize();
 if(liveBeach){
  const {IslandShore}=await import('./island-shore/index.js');
  view.islandShore=new IslandShore(view,$('transect'),cpuOnly||params.has('shoreCPU'));
 }
 view.streamCanopy=test.id==='wetland'&&typeof Worker!=='undefined'&&params.get('canopy')!=='sync';
 view.coastalCurves=curves&&test.id==='wetland'&&params.get('plants')!=='shared'&&params.get('curves')!=='off';
 const markBrush=new MarkBrush($,view,notice);
 const ghost=new SculptGuide();view.scene.add(ghost);
 bindBrushControls($);
 const families=bindFamilyControls($,{library:()=>library,asset:currentAsset,options,begin,changed,download:downloadJSON,notice});
 const assembly=bindAssemblyControls($,{
  library:()=>library,asset:currentAsset,options,notice,setTool:tool=>setBrush(tool),
  setVariation(recipe){begin();currentAsset().variation=recipe;changed(false);},
  insert(selection,hit){
   const p=currentPart();
   const point=hit?.point.toArray()||p.pivot.map((x,i)=>x+p.transform.position[i]);
   const result=insertSelection(library,{...selection,destinationId:selectedAsset,hostId:hit?.partId||selectedPart,
    point,normal:hit?.normal.toArray(),localPoint:hit&&view.localPoint(hit.point,hit.partId)});
   begin();library=result.library;selectedPart=result.partId;markBrush.selected=result.markId||null;
   if(hit&&sound.active){
    const joined=currentPart(),shape=joined.stamps.find(s=>s.materialId);
    const mat=library.materials.find(m=>m.id===(result.markId?joined.marks?.find(m=>m.id===result.markId)?.materialId:shape?.materialId))??currentMaterial();
    const size=Math.max(.04,shape?.size[0]??.1),host=library.materials.find(m=>m.id===hit.materialId);
    sound.report(motionSound(hit.point,mat,host,size,size**3*mat.density,.22));
   }
   if(!hit)$('tool').value='translate';
   changed();ensureVisible();
   notice(result.markId?'Attached one detail.':('Inserted '+result.count+(result.count===1?' part.':' parts.')));
  }
 });
 const sea=new WindSea(),sand=new WindSand(),authoredWater=new AuthoredWaveContacts();
 let sandTime=0,ecoCycleMode='manual',weatherMode='steady',autoEngagedWeather=false,baseSeaLevelOffset=0,baseClimateSnap=null,baseWindSnap=null,ecoDayCarry=0,lastAtmSyncMs=0,lastSeaWindMs=0,lastSeaWindSpd=-1,lastSeaWindHdg=999,lastSeaWindTurb=-1;
 if(live)view.birdCalls=new BirdCalls();
 const sound=new StudioSound(view,test.roomLayout,live);
 const clock=view.studioClock=new StudioClock(performance.now());
 let turns;
 const lightning=view.stormElectricity?lightningControls(view,$,clock):null;
 const fireStudy=lightning?fireControls(view,$,notice,async()=>{
  if(clock.paused||(!liveBeach&&preparation.building))return null;
  if(!physics)await startPhysics();
  return playing&&!clock.paused?physics:null;
 }):null;
 let squidSeek=null,seenSquidVisit=0;
 const toggleSound=$('sound'),soundStatus=$('sound-status');
 // Each beach visit starts quiet, even in a tab cloned from an audible visit.
 if(liveBeach)toggleSound.checked=false;
 else try{toggleSound.checked=sessionStorage.getItem('studio-sound-muted')!=='yes';}catch{}
 let soundGeneration=0;
 function stopSound(message=''){
  soundGeneration++;physics?.setImpactListener(null);sound.stop();toggleSound.checked=false;soundStatus.textContent=message;
  if(test.auditions)$('audition-result').textContent='';
 }
 async function enableSound(){
  if(clock.paused||!toggleSound.checked||disposed)return false;
  const generation=soundGeneration;
  try{
   if(!sound.active)await sound.start();
   if(generation!==soundGeneration||disposed||!sound.active)return false;
   if(physics&&physics.soundContacts?.report!==sound.report)physics.setImpactListener(sound.report);
   soundStatus.textContent='Spatial audio · CPU acoustic paths';
   return true;
  }catch(error){
   if(generation===soundGeneration&&!disposed&&error.name!=='NotAllowedError')stopSound('Sound unavailable · '+error.message);
   return false;
  }
 }
 soundStatus.textContent=toggleSound.checked?'Sound on · interact to start audio':'';
 const unlockAudio=e=>{
  if(!sound.active&&toggleSound.checked&&!e.repeat&&!toggleSound.parentElement.contains(e.target))void enableSound();
 };
 for(const type of ['pointerdown','click','keydown'])document.addEventListener(type,unlockAudio,true);
 toggleSound.onchange=()=>{
  if(!liveBeach)try{sessionStorage.setItem('studio-sound-muted',toggleSound.checked?'no':'yes');}catch{}
  if(toggleSound.checked)void enableSound();else stopSound();
 };
 void enableSound();
 if(test.auditions){
  if(test.spaces){
   $('space').value=test.spaceId;
   $('space').onchange=()=>{
    const url=new URL(location.href);url.searchParams.set('space',$('space').value);
    location.assign(url.href);
   };
  }
  const result=$('audition-result');
  for(const [i,button] of $('auditions').querySelectorAll('button').entries())button.onclick=async()=>{
   if(!toggleSound.checked){result.textContent='Enable studio sound to listen.';return;}
   if(!await enableSound()||mode!=='world')return;
   const {label,listen}=test.auditions[i],cue=listen(view);
   if(cue.message){result.textContent=cue.message;return;}
   if(cue.ear){
    if(walk.enabled)endWalk();
    view.camera.position.copy(cue.ear);view.controls.target.copy(cue.target);view.controls.update();
   }
   if(!cue.point){
    result.textContent=physics&&!playing?'Resume physics to hear the shore wash.':label+' · listening';
    return;
   }
   // Refresh before the strike so the first sample uses the seat just selected.
   sound.updateListener();sound.syncAcoustics(physics);
   const path=sound.play(cue.kind,cue.point,cue.material,cue.level,cue.size,0);
   if(!path){
    result.textContent=view.camera.position.distanceTo(cue.point)>65?'Move closer to the source.':'Let the current sound finish, then try again.';
    return;
   }
   const loss=-20*Math.log10(Math.max(1e-12,path.transmission));
   result.textContent=label+' · '+path.direct.toFixed(1)+' m · '+loss.toFixed(1)+' dB path loss · '+path.sourceMedium.name+' → '+path.listenerMedium.name+' · '+(path.seconds*1000).toFixed(1)+' ms · '+path.echoes.length+' early returns';
   if(path.bend)result.textContent+=' · around edge '+path.bend.length.toFixed(2)+' m, '+(path.bend.seconds*1000).toFixed(1)+' ms';
  };
 }
 $('volume').oninput=()=>sound.setVolume(Number($('volume').value)/100);
 const handleAudioVisibility=()=>sound.visibility();
 document.addEventListener('visibilitychange',handleAudioVisibility);
 window.addEventListener('pagehide',()=>{for(const type of ['pointerdown','click','keydown'])document.removeEventListener(type,unlockAudio,true);document.removeEventListener('visibilitychange',handleAudioVisibility);sound.stop();},{once:true});
 const wind=()=>library.world.wind||{speed:0,heading:0};
 const climate=()=>library.world.climate;
 function captureBaseWeather(){
  const c=climate();
  if(!c)return;
  baseSeaLevelOffset=c.seaLevelOffset??0;
  baseClimateSnap={...c};
  baseWindSnap={...wind()};
 }
 function syncClimateUI(atm=null){
  const c=climate();
  if(!c)return;
  const w=view.wetland?.weather??null;
  const info=atm??climateAtmosphere(c,view.groundSurface,w);
  const pHpa=stationPressure(c,w);
  const tide=gulfTideState(c,0,wind(),pHpa);
  const autoPressure=w && w.mode!=='steady';
  const liveLevel=ecoCycleMode!=='manual'||autoPressure;
  $('sea-label').textContent=liveLevel?'Live sea level (m)':'Sea level offset (m)';
  const level=$('climate-seaLevelOffset');
  level.disabled=!!liveLevel;
  level.min=liveLevel?'-.65':'-.5';level.max=liveLevel?'1.85':'1';level.step=liveLevel?'.001':'.02';
  $('climate-surfacePressure').disabled=!!autoPressure;
  for(const k of ['solarHour','dayOfYear','seaLevelOffset','precipitation','cloudCover','surfacePressure','volcanicAod','middleCover','iceCover','showerMmHr']){
   const el=$('climate-'+k),lbl=$('climate-'+k+'-label');
   if(el)el.value=k==='surfacePressure'?pHpa:k==='seaLevelOffset'&&liveLevel?
    coastalDatum(tide):c[k]??DEFAULT_COASTAL_CLIMATE[k]??0;
   if(el&&['middleCover','iceCover','showerMmHr'].includes(k))el.disabled=weatherMode!=='steady';
   if(lbl){lbl.value=k==='dayOfYear'?Math.round(el.value):Number(el.value).toFixed(k==='solarHour'?1:k==='seaLevelOffset'&&liveLevel?3:2);}
  }
  const phase=$('climate-moonPhase');
  if(phase&&info.lunar){
   const degrees=Math.round(info.lunar.phase*360);
   if(!phase.dataset.editing)phase.value=degrees;
   const label=info.lunar.phaseLabel+' · '+Math.round(info.lunar.illumination*100)+'%';
   $('climate-moonPhase-label').value=label;
   phase.setAttribute('aria-valuetext',label);
   $('natural-moon').disabled=!c.moonOffsetDeg;
  }
  const readout=$('climate-readout');
  if(readout){
   const {solar,lunar,hydrology,seaBreeze}=info;
   const eco=view.garden?.ecology;
   const seas=eco?.season??info.season??seasonalRegime(c.dayOfYear,c.airTemperature);
   const tideSign=tide.tideHeightM>=0?'+':'';
   const surgeSign=tide.stormSurgeM>=0?'+':'';
   const moonPct=Math.round((lunar?.illumination??0)*100);
   const wLine=w&&w.mode!=='steady'
    ? `\nWeather: ${w.phaseLabel} · ${w.pressureHpa.toFixed(0)} hPa · Rain ${w.rainRateMmHr.toFixed(0)} mm/h · Wet ${Math.round(w.surfaceWetness*100)}% · Vis ${w.visibilityM>=1000?(w.visibilityM/1000).toFixed(1)+' km':w.visibilityM+' m'}`
    : `\n${seaBreeze.label} · ${pHpa.toFixed(0)} hPa`;
   const moonLine=lunar?`Moon ${lunar.phaseLabel} (${moonPct}%) · ${lunar.elevationDeg.toFixed(1)}° altitude · ${Math.round(lunar.azimuthDeg)%360}° bearing`:'';
   readout.textContent=`Sun ${solar.elevationDeg.toFixed(1)}° · ${solar.globalWm2.toFixed(0)} W/m² · Air ${c.airTemperature.toFixed(0)}°C / Gulf ${seas.waterTempC.toFixed(1)}°C\n${seas.seasonName} · Tide ${tideSign}${tide.tideHeightM.toFixed(2)} m (Surge ${surgeSign}${tide.stormSurgeM.toFixed(2)} m · ${tide.phaseLabel} · ${tide.regimeLabel}) · Lens +${hydrology.lensHeight.toFixed(2)} m${wLine}\n${moonLine}`;
  }
  const ecoReadout=$('ecology-readout');
  if(ecoReadout)ecoReadout.textContent=view.garden?.ecology?.formatSummary(view.garden.fauna)??'';
  if($('air-temp')&&$('air-rh')){
   // Let a manual edit finish before the next weather readout refreshes it.
   if(!live||document.activeElement!==$('air-temp'))$('air-temp').value=c.airTemperature.toFixed(0);
   $('air-rh').value=Math.round(c.relativeHumidity*100);
  }
 }
 function updateClimateField(key,value){
  if(!library.world.climate)return;
  const climate=library.world.climate;
  if(key==='moonPhase'){
   key='moonOffsetDeg';
   value=phaseOffsetDeg(climate,value);
  }
  if(key==='solarHour'){
   const hours=lunarClockHours(climate);
   const midnight=(climate.dayOfYear-1)*24;
   const year=Math.round((hours-midnight)/8760);
   climate.lunarHours=$('link-sky').checked?year*8760+midnight+value:hours;
   if($('link-sky').checked)delete climate.spinOffset;
  }
  if(key==='dayOfYear'){delete climate.lunarHours;delete climate.spinOffset;}
  library.world.climate={...climate,[key]:value};
  if(key==='seaLevelOffset')baseSeaLevelOffset=value;
  if(baseClimateSnap&&['airTemperature','relativeHumidity','cloudCover','seaLevelOffset'].includes(key))baseClimateSnap[key]=value;
  if(key==='prevailingWindSpeed')library.world.wind={...wind(),speed:value};
  if(key==='prevailingWindHeading')library.world.wind={...wind(),heading:value};
  sand.landscape?.setClimate(library.world.climate,view.groundSurface);
  const w=view.wetland?.weather??null;
  syncSeaDatum(library.world.climate,w);
  if(sand.landscape)sea.coastal={land:sand.landscape,waveDecayLen:sand.landscape.hydrology.waveDecayLen,ecoWater:sea.coastal?.ecoWater};
  if(physics?.pondSea){
   if(physics.sand?.landscape)physics.pondSea.coastal={land:physics.sand.landscape,waveDecayLen:physics.sand.landscape.hydrology.waveDecayLen,ecoWater:physics.pondSea.coastal?.ecoWater};
  }
  if(physics?.sand?.landscape){
   physics.sand.landscape.setClimate(library.world.climate,physics.groundMaterial);
   if(key==='precipitation'||key==='seaLevelOffset')physics.stand?.tiles.clear();
  }
  if(physics?.materialWorld){
   physics.materialWorld.air.temperature=273.15+library.world.climate.airTemperature;
   physics.materialWorld.air.humidity=library.world.climate.relativeHumidity;
  }
  if(key==='precipitation'||key==='seaLevelOffset')view.wetland?.reeds.tiles.clear();
  if(view.wetland?.reeds)view.wetland.reeds.signature=undefined;
  const atm=view.applyClimate(library.world.climate,view.groundSurface,w);
  syncClimateUI(atm);
  clearTimeout(saveTimer);saveTimer=setTimeout(()=>save().catch(()=>{}),400);
 }
 function updateWind(){
  const w=wind();sea.setWind(w.speed,w.heading,w.turbulence);if(physics)physics.wind=w;
  if(baseWindSnap&&weatherMode==='steady')baseWindSnap={...w};
  if(library.world.climate){
   library.world.climate={...library.world.climate,prevailingWindSpeed:w.speed,prevailingWindHeading:w.heading};
   sand.landscape?.setClimate(library.world.climate,view.groundSurface);
   physics?.sand?.landscape?.setClimate(library.world.climate,physics.groundMaterial);
   const atm=view.applyClimate(library.world.climate,view.groundSurface,view.wetland?.weather??null);syncClimateUI(atm);
  }
  for(const k of ['speed','heading','turbulence']){$('wind-'+k).value=w[k]??0;$('wind-'+k+'-label').value=w[k]??0;}
 }
 function applyWeatherRegime(nextWeather){
  const prev=weatherMode;
  weatherMode=nextWeather;
  if(prev==='steady'&&nextWeather!=='steady'){
   captureBaseWeather();
  }
  view.wetland?.weather.setMode(nextWeather);
  if($('weather-regime'))$('weather-regime').value=nextWeather;
  if(nextWeather==='steady'&&library.world.climate&&baseClimateSnap&&baseWindSnap){
   library.world.climate={
    ...library.world.climate,
    cloudCover:baseClimateSnap.cloudCover,
    relativeHumidity:baseClimateSnap.relativeHumidity,
    seaLevelOffset:baseSeaLevelOffset,
    ...(ecoCycleMode==='manual'?{airTemperature:baseClimateSnap.airTemperature}:{})
   };
   library.world.wind={...baseWindSnap};
   syncSeaDatum(library.world.climate,view.wetland?.weather);
   updateWind();
   view.wetland?.weather.step(0.016,library.world.climate,baseWindSnap,1);
   const atm=view.applyClimate(library.world.climate,view.groundSurface,view.wetland?.weather??null);
   syncClimateUI(atm);
  }
 }
 if(test.seed!==undefined){
  $('natural-moon').onclick=()=>{
   history.push(library);$('undo').disabled=false;$('redo').disabled=true;
   updateClimateField('moonOffsetDeg',0);
  };
  for(const k of ['solarHour','moonPhase','dayOfYear','seaLevelOffset','precipitation','cloudCover','surfacePressure','volcanicAod','middleCover','iceCover','showerMmHr']){
   const input=$('climate-'+k);
   if(!input)continue;
   input.oninput=()=>{
    if(!input.dataset.editing){history.push(library);input.dataset.editing='yes';$('undo').disabled=false;$('redo').disabled=true;}
    updateClimateField(k,Number(input.value));
   };
   input.onchange=()=>delete input.dataset.editing;
  }
  if($('coastal-overlay'))$('coastal-overlay').onchange=()=>view.wetland?.setOverlay($('coastal-overlay').value);
  if($('weather-regime'))$('weather-regime').onchange=()=>{
   autoEngagedWeather=false;
   applyWeatherRegime($('weather-regime').value);
  };
  if($('lightning-btn'))$('lightning-btn').onclick=async()=>{
   if(!view.garden||(!liveBeach&&preparation.building))return;
   if(lightning&&clock.paused)return notice('Resume the world with P to trigger another flash.');
   if(!physics)await startPhysics();
   if(!physics?.materialWorld?.lightning)return;
   if(!playing){notice('Resume physics to trigger lightning.');return;}
   const rect=view.canvas.getBoundingClientRect();
   const hit=view.pick({clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2});
   const dir=view.camera.getWorldDirection(new THREE.Vector3());
   const dist=115/(Math.hypot(dir.x,dir.z)||1);
   const tx=hit?.reedSite?.x??hit?.point.x??view.camera.position.x+dir.x*dist;
   const tz=hit?.reedSite?.z??hit?.point.z??view.camera.position.z+dir.z*dist;
   if(lightning){
    const b=lightning.trigger(tx,tz,walk);
    notice(b.kind==='cloud'?'In-cloud discharge. Scrub the last flash to inspect it.':'Ground strike. Scrub the last flash to inspect it.');
    return;
   }
   view.garden.weather.triggerLightning(tx,tz);
   view.applyLightningFlash?.(1.0);
   notice(hit?'Lightning struck the target. Dry fuel can ignite.':'Lightning struck ahead. Aim at the ground or an object to target it.');
  };
  $('link-sky').onchange=()=>{if($('link-sky').checked)updateClimateField('solarHour',climate().solarHour);};
  if($('eco-cycle'))$('eco-cycle').onchange=()=>{
   const nextMode=$('eco-cycle').value;
   if(ecoCycleMode==='manual'&&nextMode!=='manual'){
    captureBaseWeather();
    ecoDayCarry=0;
    if(weatherMode==='steady'){
     autoEngagedWeather=true;
     applyWeatherRegime('auto');
    }
   }
   ecoCycleMode=nextMode;
   if(view.wetland)view.wetland.calendarHours=nextMode==='manual'?null:0;
   if(nextMode==='manual'&&library.world.climate){
    if(autoEngagedWeather){
     autoEngagedWeather=false;
     applyWeatherRegime('steady');
    }else{
     library.world.climate={...library.world.climate,seaLevelOffset:baseSeaLevelOffset};
     syncSeaDatum(library.world.climate,view.wetland?.weather);
     sand.landscape?.setClimate(library.world.climate,view.groundSurface);
     const atm=view.applyClimate(library.world.climate,view.groundSurface,view.wetland?.weather??null);
     syncClimateUI(atm);
    }
   }
  };
  if($('save-eco')){
   const key='bardo.ecology.v1.'+seed;
   $('save-eco').onclick=()=>{
    const garden=view.garden;
    if(!garden)return;
    try{
     const state=garden.fauna.sim.populationSnapshot();
     const timber=garden.props?.timberWeather?.snapshot();
     localStorage.setItem(key,JSON.stringify({state,ecoDayCarry,ecoCycleMode,baseSeaLevelOffset,timber}));
     notice(timber?'Saved the local census, food web, calendar and driftwood history.':'Saved the local census, food web and calendar for this island.');
    }catch(error){notice('Could not save ecology. '+error.message);}
   };
   $('load-eco').onclick=()=>{
    const garden=view.garden;
    if(!garden)return;
    try{
     const saved=JSON.parse(localStorage.getItem(key));
     if(!saved)return notice('Save an ecology checkpoint for this island first.');
     const sim=garden.fauna.sim;
     sim.restorePopulation(saved.state,garden.land,garden.ecology);
     library.world.climate={...saved.state.climate};
     $('eco-cycle').value=saved.ecoCycleMode;
     $('eco-cycle').onchange();
     ecoDayCarry=saved.ecoDayCarry;
     updateClimateField('seaLevelOffset',saved.baseSeaLevelOffset);
     garden.props?.timberWeather?.restore(saved.timber);
     notice('Restored the local census, food web and calendar.'+(saved.timber?' Restored driftwood history.':''));
    }catch(error){notice('Could not restore ecology. '+error.message);}
   };
  }
  if($('find-fauna')){
   const find=document.createElement('button');find.textContent='Find seasonal nursery';
   $('find-fauna').after(find);
   let last='';
   find.onclick=()=>{
    const sim=view.garden?.fauna.sim;if(!sim?.land)return;
    sim.syncCalendar();
    const closest=new Map();
    for(const rec of sim.sectorRecords.values())for(const site of rec.nurseries??[]){
     if(site.phase==='inactive'||(site.phase==='eggs'&&(!site.remaining&&site.care||['buried','pouch'].includes(site.plan.type))))continue;
     const a=site.phase==='eggs'?(site.plan.type==='brooding'?site.parent:site):site.children.find(c=>c.alive!==false);
     if(!a)continue;
     const key=site.parent.speciesId+'/'+site.phase;
     const distance=view.camera.position.distanceToSquared(a);
     if(!closest.has(key)||closest.get(key).distance>distance)closest.set(key,{site,a,distance});
    }
    const order=key=>{const {plan,phase}=closest.get(key).site;return plan.type==='nest'?(phase==='eggs'?0:1):plan.type==='nursery'?2:3;};
    const keys=[...closest.keys()].sort((a,b)=>order(a)-order(b)||a.localeCompare(b));
    if(!keys.length){notice('No active nurseries nearby on this date.');return;}
    last=keys[(keys.indexOf(last)+1)%keys.length];
    const {site,a}=closest.get(last),eggs=site.phase==='eggs',bird=site.plan.type==='nest';
    const reach=eggs?(bird?.50:.10):Math.max(.20,a.len*2.8);
    const y=eggs&&bird?sim.land.height(a.x,a.z):a.y;
    const angle=bird&&!eggs?a.yaw+1.14:.58;
    view.controls.target.set(a.x,y,a.z);view.camera.position.set(a.x+reach*Math.cos(angle),y+reach*.58,a.z+reach*Math.sin(angle));view.controls.update();
    const chickStage=site.care&&a.plumageAge>=site.plan.flight?'dependent fledgling':a.hatchProgress<1?'hatching':a.plumageAge<8?'downy chick':'feathering chick';
    const eggCount=site.care?site.remaining:site.plan.count;
    const stage=eggs?(bird?'nest with '+eggCount+(eggCount===1?' egg':' eggs'):'eggs'):site.phase==='fledged'?'fledgling':bird?chickStage:site.plan.type==='nursery'?'pup':'young';
    notice(site.parent.commonName.replace(/^Juvenile /,'')+' · '+stage+' · day '+Math.floor(sim.land.climate?.dayOfYear??155));
   };
  }
  if(live && test.id==='wetland'){
   const jump=document.createElement('button');
   jump.type='button';jump.id='studio-next-squid';jump.textContent='Jump to next squid visit';jump.hidden=true;
   jump.title='Advance the beach calendar and food web under the current weather. Stop to keep the time reached.';
   $('find-fauna').after(jump);
   jump.onclick=async()=>{
    if(squidSeek){squidSeek.abort();return;}
    const garden=view.garden,sim=garden?.fauna.sim;
    if(!sim || preparation.building || !garden.ecology.migration['brief-squid'])return;
    if(walk.enabled)endWalk();
    const controller=new AbortController();
    squidSeek=controller;
    const cancelOther=e=>{if(e.target!==jump)controller.abort();};
    for(const event of ['click','input','change'])document.addEventListener(event,cancelOther,{capture:true,signal:controller.signal});
    const c=climate(),valid=()=>!disposed && view.garden===garden && c===climate() && $('transect').value==='squid';
    const elapsed=h=>Number(h.toFixed(2))+' ecological hours';
    const land=garden.land,eco=garden.ecology;
    const locate=()=>{
     if(eco.season.day!==c.dayOfYear)return null;
     const habitat=sim.land??land;
     const squid=sim.surveySquidPassage(view.camera.position,habitat,sea);
     return squid?smallWildlifeSeat(sim,habitat,'squid',squid):null;
    };
    jump.textContent='Stop squid search';
    try{
     sim.beforeWorldEdit?.('squid transect');
     if(garden.calendarHours>0){
      eco.step(garden.calendarHours,c,wind(),garden.weather,{endHour:garden.duneEndHour});
      garden.calendarHours=0;
     }
     if(!sim.loadedSectors.size && !sim.archive.size)sim.ensureSectorsAround(view.camera.position.x,view.camera.position.z,land);
     sim.ecology=eco;
     const result=await seekSquidVisit({ecology:eco,seenVisit:seenSquidVisit,locate,
      cancelled:()=>controller.signal.aborted||!valid(),
      advance:h=>{
       ecoDayCarry=advanceSurveyCalendar(c,h,ecoCycleMode==='seasonal'?ecoDayCarry:null);
       if(ecoCycleMode!=='manual')c.airTemperature=Math.max(4,Math.min(38,seasonalRegime(c.dayOfYear).meanAirTempC-2.2*Math.cos((c.solarHour-2.5)*Math.PI/12)+(garden.weather.tempDeltaC??0)));
       land.setClimate(c,view.groundSurface);
       syncSeaDatum(c,garden.weather);
       eco.liveCalendar=true;
       eco.step(h,c,wind(),garden.weather,{endHour:c.solarHour});
       sim.step(0,land,wind(),sea,eco,physics,garden.weather);
      },
      progress:h=>notice('Looking for the next squid visit · day '+c.dayOfYear+' · advanced '+elapsed(h))
     });
     if(!valid())return;
     if(result.view){
      frameTransect('squid',result.view);
      seenSquidVisit=result.visit;
      notice('Atlantic brief squid · visit '+result.visit+' · day '+c.dayOfYear+' · '+(result.hours?'advanced '+elapsed(result.hours):'active now'));
     }else if(result.cancelled)notice('Search stopped · day '+c.dayOfYear+' · advanced '+elapsed(result.hours));
     else notice('No visible squid school found in one simulated year. '+briefSquidSurvey(eco));
    }catch(error){if(valid())notice('Squid search stopped. '+error.message);}
    finally{
     controller.abort();squidSeek=null;jump.textContent='Jump to next squid visit';
     if(!disposed && view.garden===garden){
      const current=climate();
      if(physics?.sand?.landscape && physics.sand.landscape!==land)physics.sand.landscape.setClimate(current,physics.groundMaterial);
      syncClimateUI(view.applyClimate(current,view.groundSurface,garden.weather));
      syncSeaDatum(current,garden.weather);
      clock.frameAt=clock.islandAt=performance.now();
     }
    }
   };
  }
  const swimmerViews=new Map(raftSpecies.map(s=>[s.id,{id:s.id,name:s.name}]));
  for(const stage of ['juvenile','adult']){
   const id='planehead-filefish';
   swimmerViews.set(id+'-'+stage,{id,stage,name:'Planehead filefish · '+stage});
  }
  if(liveBeach&&$('transect')){
   const group=document.createElement('optgroup');
   group.label='Natural origins';
   for(const [id,label] of [['needle-palm','Needle palm'],['dwarf-palmetto','Dwarf palmetto'],
    ['yaupon-holly','Yaupon holly'],['sand-holly','Sand holly'],['red-bay','Red bay'],['sparkleberry','Sparkleberry'],['southern-live-oak','Southern live oak'],['southern-magnolia','Southern magnolia'],['northern-mockingbird','Northern mockingbird'],['yellow-rumped-warbler','Yellow-rumped warbler'],['myrtle-oak','Myrtle oak'],['chapman-oak','Chapman oak'],['woody-goldenrod','Woody goldenrod'],['frostweed','Frostweed'],['adams-needle','Adam’s needle'],['coastalplain-honeycombhead','Coastalplain honeycombhead'],['gopher-apple','Gopher apple'],['dune-blueberry','Dune blueberry'],['southeastern-blueberry-bee','Southeastern blueberry bee'],['beach-bean','Beach bean'],['beach-croton','Beach croton'],['seabeach-amaranth','Seabeach amaranth'],['dune-sandspur','Dune sandspur'],['american-bird-grasshopper','American bird grasshopper'],['seaside-spurge','Seaside spurge'],['blanketflower','Blanketflower'],['beach-evening-primrose','Beach evening primrose'],['mining-bee','Mining bee'],['american-sand-wasp','American sand wasp'],['coastal-groundcherry','Coastal groundcherry'],['seaside-goldenrod','Seaside goldenrod'],['common-buckeye','Common buckeye'],['gulf-fritillary','Gulf fritillary'],['saltmarsh-moth','Saltmarsh caterpillar moth'],['beach-darkling-beetle','Beach darkling beetle'],['coffee-bean-snail','Coffee bean snail'],['saltmarsh-isopod','Saltmarsh isopod'],['wrack-isopod','Wrack isopod'],['beach-earwig','Beach earwig'],['rove-beetle','Rove beetle'],['wrack-springtail','Wrack springtail'],['carrion-beetle','Carrion beetle'],['sweat-bee','Sweat bee'],['pickerelweed','Pickerelweed'],['gulf-coast-spikerush','Gulf coast spikerush'],['duck-potato','Duck potato'],['southern-cattail','Southern cattail'],['maidencane','Maidencane'],['sand-cordgrass','Sand cordgrass'],['green-treefrog','Green treefrog'],['water-strider','Water strider'],['backswimmer','Backswimmer'],['diving-beetle','Predaceous diving beetle'],['giant-water-bug','Giant water bug'],['eastern-pondhawk','Eastern pondhawk'],['green-anole','Green anole'],['racerunner','Six-lined racerunner'],['snakes','Eastern coachwhip'],['raccoon','Raccoon'],['ivory-barnacle','Ivory barnacle'],['eastern-oyster','Eastern oyster'],['crested-oyster','Crested oyster'],
    ['scaled-sardine','Scaled sardine'],['redhead','Redhead duck'],['lesser-scaup','Lesser scaup'],['pink-shrimp','Pink shrimp'],['blue-winged-teal','Blue-winged teal'],['gulf-marsh-fiddler','Gulf marsh fiddler crab'],['purple-marsh-crab','Purple marsh crab'],['marsh-tree-crab','Marsh tree crab'],
    ['hooked-mussel','Hooked mussel'],['lined-seahorse','Lined seahorse'],['tube-amphipod','Tube-building amphipod'],
    ['arbacia-urchin','Arbacia sea urchin'],['heart-urchin','Heart urchin'],
    ['longnose-spider-crab','Longnose spider crab'],['skeleton-shrimp','Skeleton shrimp'],
    ['burrowing-mud-shrimp','Burrowing mud shrimp'],['parchment-tube-worm','Parchment tube worm'],
    ['star-grass','Star grass'],['widgeon-grass','Widgeon grass'],['gulf-pipefish','Gulf pipefish'],
    ['ribbed-mussel','Ribbed mussel'],['gulf-menhaden','Gulf menhaden'],['spot','Spot'],['gulf-flounder','Gulf flounder'],['bluefish','Bluefish'],
    ['flatback-mud-crab','Flatback mud crab'],['marsh-mud-crab','Marsh mud crab'],['arrow-shrimp','Arrow shrimp'],['bay-hermit-crab','Bay hermit crab'],['naked-goby','Naked goby'],
    ['snowy-plover','Snowy plover'],['green-porcelain-crab','Green porcelain crab'],['atlantic-oyster-drill','Atlantic oyster drill'],['dwarf-sea-hare','Dwarf sea hare'],['southern-quahog','Southern quahog'],...infauna.map(p=>[p.speciesId,p.commonName]),['lightning-whelk','Lightning whelk'],['great-blue-heron','Great blue heron'],['snowy-egret','Snowy egret'],['willet','Willet'],['ruddy-turnstone','Ruddy turnstone'],['semipalmated-plover','Semipalmated plover'],['least-tern','Least tern'],['black-skimmer','Black skimmer'],['shore-fly','Shore fly'],
    ['live-sea-star','Gray sea star'],['floating-sargassum','Floating Sargassum'],
    ...[...swimmerViews].map(([key,v])=>[key,v.name]),
    ['coquina-clam','Variable coquina clam'],['live-sand-dollar','Live sand dollar'],['sand-dollar','Bleached sand dollar']])group.append(new Option(label,id));
   $('transect').append(group);
  }
  let nextShellForm,lastRoof;
  const lastTenant={};
  if(view.sketchWildlife){
   const group=document.createElement('optgroup');
   group.label='Occupied shelters';
   group.append(new Option('Occupied rock','occupied-rock'));
   group.append(new Option('Occupied hobbleshell','occupied-shell'),new Option('Occupied sponge','occupied-sponge'));
   $('transect').append(group);
   const imagined=document.createElement('optgroup');
   imagined.label='Imagined animals';
   const night=document.createElement('optgroup');
   night.label='Night decomposers';
   for(const s of imaginedById.values())(nightCommunity.has(s.id)?night:imagined).append(new Option(s.name??s.commonName,s.id));
   $('transect').append(new Option('Turquoise stelae','stelae'),new Option('Mound huts','mounds'));
   imagined.append(new Option('White antler coral','white-coral'),new Option('Salmon crown coral','crown-coral'),new Option('Coral lamp','coral-lamp'),new Option('Coral lamp on inlet bank','coral-lamp-bank'));
   $('transect').append(imagined,night);
  }
  if($('find-fauna'))$('find-fauna').onclick=()=>{
   const select=$('transect');
   const selectedAnimal=sandFilters.has(select.value)||select.value==='arrow-shrimp'||select.value==='bay-hermit-crab'||swimmerViews.has(select.value)||['white-coral','crown-coral','coral-lamp','coral-lamp-bank'].includes(select.value)||select.value.startsWith('occupied-')||imaginedById.has(select.value)||live && ['redhead','scaled-sardine','lesser-scaup','pink-shrimp','blue-winged-teal','gulf-marsh-fiddler','purple-marsh-crab','marsh-tree-crab','bluefish','northern-mockingbird','yellow-rumped-warbler','green-anole','green-treefrog','water-strider','backswimmer','diving-beetle','giant-water-bug','eastern-pondhawk','southeastern-blueberry-bee','mining-bee','american-sand-wasp','common-buckeye','gulf-fritillary','saltmarsh-moth','spionid','ivory-barnacle','eastern-oyster','crested-oyster','ribbed-mussel','hooked-mussel','lined-seahorse','tube-amphipod','longnose-spider-crab','skeleton-shrimp','arbacia-urchin','heart-urchin','burrowing-mud-shrimp','parchment-tube-worm','gulf-pipefish','gulf-menhaden','gulf-flounder','spot','flatback-mud-crab','marsh-mud-crab','naked-goby','green-porcelain-crab','atlantic-oyster-drill','dwarf-sea-hare','southern-quahog','lightning-whelk','great-blue-heron','snowy-egret','willet','ruddy-turnstone','semipalmated-plover','least-tern','black-skimmer','shore-fly','snakes','raccoon','live-sea-star','live-sand-dollar','squid','beetle','drifters','gnats','minnows','racerunner','coquina-clam','wilsons-plover','snowy-plover','american-oystercatcher','diamondback-terrapin'].includes(select.value);
   if(!selectedAnimal && !microLife.some(s=>s.id===select.value) && select.value!=='nearshore' && select.value!=='school')select.value='wildlife';
   select.onchange();
  };
  if($('transect'))$('transect').onchange=()=>{
   const key=$('transect').value,land=sand.landscape;
   if(liveBeach)view.followAnimal=null;
   if($('next-squid'))$('next-squid').hidden=key!=='squid';
   const views=land?.transectViewpoints();
   let vp=views?.[key==='school'?'nearshore':key];
   if(key==='mounds'&&view.islandShore){
    vp=moundView(land);
    if(!vp)return notice('No mound sites found on this stretch of coast.');
   }
   if(key==='swash'&&view.islandShore)vp=view.islandShore.pose(land,sea.seaLevel);
   if(key==='quicksand'&&view.islandShore){
    vp=land?.regionalView(key,sea.seaLevel,view.sand?.aeolian);
    if(!vp)return notice('No shallow seepage deposit on this shoal.');
   }
   if(['strandlines','lagoon','cove','inlet','overwash','tidal-flats','barrier-survey'].includes(key))vp=land?.regionalView(key);
   if(key==='occupied-rock'&&view.sketchWildlife){
    const {sim}=view.garden.fauna;
    vp=occupiedRock(sim,view.camera.position,lastRoof,sea?.seaLevel);
    if(!vp)return notice('No occupied rocks on this stretch.');
    lastRoof=vp.key;
   }
   if(view.sketchWildlife&&(key==='occupied-shell'||key==='occupied-sponge')){
    const kind=key.slice(9);
    vp=occupiedInterior(view.garden.fauna.sim,kind,view.camera.position,lastTenant[kind]);
    if(!vp)return notice('No occupied '+(kind==='shell'?'hobbleshells':'sponges')+' on this stretch.');
    lastTenant[kind]=vp.key;
   }
   const sketch=view.sketchWildlife&&imaginedById.has(key);
   if(sketch&&nightCommunity.has(key)&&!darkness(land.climate))return notice('Night decomposers are dormant. Try setting the solar hour to 22.');
   const micro=live&&microLife.find(s=>s.id===key);
   if(views&&liveBeach&&(key==='coffee-bean-snail'||key==='saltmarsh-isopod'||key==='redhead'||key==='scaled-sardine'||key==='lesser-scaup'||key==='pink-shrimp'||key==='blue-winged-teal'||key==='gulf-marsh-fiddler'||key==='marsh-tree-crab'||key==='purple-marsh-crab'||key==='bluefish'||key==='yellow-rumped-warbler'||key==='northern-mockingbird'||key==='green-anole'||key==='green-treefrog'||key==='backswimmer'||key==='diving-beetle'||key==='giant-water-bug'||key==='water-strider'||key==='eastern-pondhawk'||key==='southeastern-blueberry-bee'||key==='mining-bee'||key==='american-sand-wasp'||key==='common-buckeye'||key==='gulf-fritillary'||key==='saltmarsh-moth'||key==='sweat-bee'||key==='american-bird-grasshopper'||key==='beach-darkling-beetle'||key==='beach-earwig'||key==='carrion-beetle'||key==='wrack-springtail'||key==='rove-beetle'||key==='wrack-isopod'||key==='ivory-barnacle'||key==='eastern-oyster'||key==='crested-oyster'||key==='ribbed-mussel'||key==='hooked-mussel'||key==='tube-amphipod'||key==='longnose-spider-crab'||key==='skeleton-shrimp'||key==='arbacia-urchin'||key==='heart-urchin'||key==='burrowing-mud-shrimp'||key==='parchment-tube-worm'||key==='lined-seahorse'||key==='gulf-pipefish'||key==='gulf-menhaden'||key==='gulf-flounder'||key==='spot'||key==='flatback-mud-crab'||key==='marsh-mud-crab'||key==='arrow-shrimp'||key==='bay-hermit-crab'||key==='naked-goby'||key==='green-porcelain-crab'||key==='southern-quahog'||sandFilters.has(key)||key==='lightning-whelk'||key==='dwarf-sea-hare'||key==='atlantic-oyster-drill'||key==='snakes'||key==='raccoon')){
    const {sim}=view.garden.fauna;
    const find=()=>smallWildlifeView(sim,land,key,view.camera.position,view.garden.fauna.groundContact);
    vp=find();
    if(!vp){
     const [x,,z]=(key==='coffee-bean-snail'||key==='saltmarsh-isopod'||key==='gulf-marsh-fiddler'||key==='marsh-tree-crab'||key==='purple-marsh-crab'?land.regionalView('tidal-flats'):key==='redhead'||key==='scaled-sardine'||key==='lesser-scaup'||key==='pink-shrimp'||key==='arrow-shrimp'||key==='bay-hermit-crab'||key==='ribbed-mussel'||key==='tube-amphipod'||key==='longnose-spider-crab'||key==='skeleton-shrimp'||key==='heart-urchin'||key==='burrowing-mud-shrimp'||key==='parchment-tube-worm'||key==='lined-seahorse'?land.regionalView('lagoon'):key==='arbacia-urchin'?views.nearshore:key==='blue-winged-teal'||key==='green-treefrog'||key==='backswimmer'||key==='diving-beetle'||key==='giant-water-bug'||key==='water-strider'||key==='eastern-pondhawk'?views.swale:key==='green-anole'||key==='yellow-rumped-warbler'||key==='northern-mockingbird'||key==='southeastern-blueberry-bee'?views.scrub:views.beach).target;
     sim.beforeWorldEdit?.('survey');
     sim.ensureSectorsAround(x,z,sim.land??land);
     vp=find();
    }
    if(!vp&&key==='yellow-rumped-warbler')return notice('No warblers nearby. Look along woodland edges in winter.');
    if(!vp&&key==='northern-mockingbird')return notice('No mockingbirds near this woodland edge.');
    if(!vp&&key==='green-anole')return notice('No green anoles in the nearby scrub.');
    if(!vp&&key==='mining-bee')return notice('No mining bees nearby. Look for spring flowers on the dunes around day 110.');
    if(!vp&&key==='southeastern-blueberry-bee')return notice('No blueberry bees nearby. Look for spring flowers in the scrub around day 80.');
    if(!vp&&key==='american-sand-wasp')return notice('No American sand wasps near these dunes.');
    if(!vp&&key==='eastern-pondhawk')return notice('No eastern pondhawks near these ponds.');
    if(!vp&&key==='redhead')return notice('No redheads nearby. Check bay grass beds in winter.');
    if(!vp&&key==='scaled-sardine')return notice('No scaled sardines nearby. Check the meadows or Gulf reefs.');
    if(!vp&&key==='lesser-scaup')return notice('No scaup nearby. Check sheltered bays in winter.');
    if(!vp&&key==='pink-shrimp')return notice('No pink shrimp nearby. Check seagrass beds or sandy Gulf shallows.');
    if(!vp&&key==='blue-winged-teal')return notice('No teal at these ponds. Try the spring passage around day 80.');
    if(!vp&&key==='marsh-tree-crab')return notice('No marsh tree crabs here. Try the bay cordgrass.');
    if(!vp&&key==='purple-marsh-crab')return notice('No exposed purple marsh crabs here. Try the bay cordgrass at low tide.');
    if(!vp&&key==='bluefish')return notice('No bluefish nearby. Look for baitfish in the Gulf shallows in warmer months.');
    if(!vp&&key==='gulf-marsh-fiddler')return notice('No exposed marsh fiddlers here. Try the bay at low tide.');
    if(!vp&&key==='green-treefrog')return notice('No green treefrogs near these ponds.');
    if(!vp&&(key==='diving-beetle'||key==='giant-water-bug'))return notice('No '+(key==='diving-beetle'?'diving beetles':'giant water bugs')+' near these ponds.');
    if(!vp&&key==='backswimmer')return notice('No backswimmers near these ponds.');
    if(!vp&&key==='water-strider')return notice('No water striders near these ponds.');
    if(!vp&&key==='gulf-fritillary')return notice('No Gulf fritillaries near these dunes.');
    if(!vp&&key==='saltmarsh-moth')return notice('No saltmarsh caterpillar moths near these dunes.');
    if(!vp&&key==='common-buckeye')return notice('No common buckeyes near these dunes.');
    if(!vp&&key==='sweat-bee')return notice('No sweat bees near these dunes.');
    if(!vp&&key==='wrack-springtail')return notice('No springtails in sight. Try damp wrack above the tide.');
    if(!vp&&key==='carrion-beetle')return notice('No carrion beetles in sight. Try softening wrack in daylight.');
    if(!vp&&key==='rove-beetle')return notice('No rove beetles in sight. Try damp wrack after dark.');
    if(!vp&&key==='beach-earwig')return notice('No beach earwigs in sight. Try damp wrack after dark.');
    if(!vp&&(key==='coffee-bean-snail'||key==='saltmarsh-isopod'))return notice('None in view. Try the brackish bank among rooted cordgrass.');
    if(!vp&&key==='wrack-isopod')return notice('No wrack isopods out on this stretch of beach.');
    if(!vp&&key==='american-bird-grasshopper')return notice('No American bird grasshoppers in these dunes.');
    if(!vp&&key==='beach-darkling-beetle')return notice('No beach darkling beetles near this wrack line.');
    if(!vp&&key==='ribbed-mussel')return notice('No attached mussels visible in this stretch of marsh.');
    if(!vp&&key==='naked-goby')return notice('No naked gobies on the nearby reefs.');
    if(!vp&&key==='arrow-shrimp')return notice('No arrow shrimp on nearby grass flats.');
    if(!vp&&key==='bay-hermit-crab')return notice('No bay hermits on nearby grass flats.');
    if(!vp&&key==='marsh-mud-crab')return notice('No marsh mud crabs on the nearby banks.');
    if(!vp&&key==='flatback-mud-crab')return notice('No flatback mud crabs on the nearby reefs.');
    if(!vp&&key==='hooked-mussel')return notice('No hooked mussels on nearby oyster shells.');
    if(!vp&&(key==='burrowing-mud-shrimp'||key==='parchment-tube-worm'))return notice('No nearby '+(key==='burrowing-mud-shrimp'?'mud shrimp':'parchment tube worms')+' on the surveyed bottom.');
    if(!vp&&key==='longnose-spider-crab')return notice('No longnose spider crabs in nearby seagrass.');
    if(!vp&&key==='arbacia-urchin')return notice('No Arbacia sea urchins on nearby hard bottom.');
    if(!vp&&key==='heart-urchin')return notice('No heart urchins in nearby sediment.');
    if(!vp&&key==='skeleton-shrimp')return notice('No skeleton shrimp in nearby seagrass.');
    if(!vp&&key==='tube-amphipod')return notice('No tube-building amphipods in the nearby meadows.');
    if(!vp&&key==='lined-seahorse')return notice('No lined seahorses in the nearby lagoon meadows.');
    if(!vp&&key==='gulf-pipefish')return notice('No Gulf pipefish in the nearby meadows.');
    if(!vp&&key==='gulf-flounder')return notice('No Gulf flounder nearby. Look on the sandy bottom in warmer months.');
    if(!vp&&key==='spot')return notice('No schools of spot nearby. Try the Gulf shallows in warmer months.');
    if(!vp&&key==='crested-oyster')return notice('No crested oysters visible on nearby rock.');
    if(!vp&&key==='gulf-menhaden')return notice('No menhaden schools nearby. Look during the warmer months.');
    if(!vp)return notice(key==='green-porcelain-crab'?'No green porcelain crabs on this stretch.':sandFilters.has(key)?'No exposed '+sandFilters.get(key).commonName.toLowerCase()+'s nearby.':key==='southern-quahog'?'No exposed southern quahogs nearby.':key==='lightning-whelk'?'No lightning whelks nearby.':key==='dwarf-sea-hare'?'No dwarf sea hares visible nearby.':key==='atlantic-oyster-drill'?'No oyster drills visible nearby.':key==='raccoon'?'No raccoons nearby.':key==='snakes'?'No coachwhips active nearby.':key==='eastern-oyster'?'No exposed oysters on this stretch.':'No exposed barnacles on this stretch.');
   }
   const residentBed=micro?.animal||micro?.swale&&view.garden.fauna.sim.articulatedWorms;
   if(views&&(sketch||residentBed||['minnows','gnats','drifters','squid','beetle','racerunner','coquina-clam','wilsons-plover','snowy-plover','american-oystercatcher','great-blue-heron','snowy-egret','willet','ruddy-turnstone','semipalmated-plover','least-tern','black-skimmer','shore-fly','diamondback-terrapin'].includes(key))){
    const {sim,groundContact}=view.garden.fauna;
    if(sketch||residentBed){
     const {x,z}=view.camera.position;
     if(sim.streamKey(x,z,land)!==sim._lastStreamKey){
      sim.beforeWorldEdit?.('survey');
      sim.ensureSectorsAround(x,z,sim.land??land);
     }
    }
    // A transect URL can arrive before the first frame has sampled the
    // ground. Use the same wind deposits and edits as the upcoming draw.
    const surface=liveBeach&&!groundContact?.land?{land,wind:view.sand,edits:view.activePhysics?.sandTerrain}:groundContact;
    vp=smallWildlifeView(sim,land,key,view.camera.position,surface,nextShellForm);
    if(vaultKinds.some(s=>s.id===key)&&(!vp||vp.subject.bedY<=(sim.swaleLevel??0))){
     const site=findVault(sim,land,key,view.camera.position);
     if(site){
      sim.beforeWorldEdit?.('survey');
      sim.ensureSectorsAround(site.x,site.z,sim.land??land);
      vp=smallWildlifeView(sim,land,key,site,surface);
     }
    }
    if(!vp && ['giant-clam','double-crab','coquina-clam','wilsons-plover','snowy-plover','american-oystercatcher','great-blue-heron','snowy-egret','willet','ruddy-turnstone','semipalmated-plover','least-tern','black-skimmer','shore-fly','diamondback-terrapin'].includes(key)){
     const [x,,z]=(key==='diamondback-terrapin'||key==='great-blue-heron'||key==='snowy-egret'||key==='willet'?land.regionalView('lagoon'):views.beach).target;
     sim.beforeWorldEdit?.('survey');
     sim.ensureSectorsAround(x,z,sim.smallBedWildlife?(sim.land??land):land);
     vp=smallWildlifeView(sim,land,key,{x,z},surface,nextShellForm);
    }
    if(vp?.shellForm!=null)nextShellForm=(vp.shellForm+1)%4;
    if(!vp)return notice(key==='squid'?briefSquidSurvey(view.garden.ecology):'None active nearby under current conditions.');
   }
   if(micro&&!residentBed&&views){
    const {fauna,ecology,reeds}=view.garden;
    vp=sampleView(micro,land,ecology,views,view.activePhysics,view.sand,fauna.sim.time,sea.seaLevel);
    if(!vp)return notice('No occupied sample found in this stretch of water.');
    fauna.modelKey=null;
   }
   if(live&&views&&key==='spionid'){
    vp=tubeWormView(land,view.garden.ecology,views.nearshore.target,view.sand,view.activePhysics?.sandTerrain);
    if(!vp)return notice('No feeding spionid worms found on this stretch.');
   }
   if(view.islandShore&&views&&(gels[key]||['timber','wrack-mat','coquina','coquina-high','coquina-flat'].includes(key))){
    vp=view.garden.props.strandView(land,views.beach.target,key);
    if(!vp)return notice('No exposed site nearby.');
   }
   if(views&&key==='wash'){
    vp=view.garden?.props.washView(land,views.beach.target);
    if(!vp)return notice('No loose stones or shells near this waterline.');
   }
   if(views&&liveBeach&&['needle-palm','dwarf-palmetto','myrtle-oak','chapman-oak','woody-goldenrod','frostweed','adams-needle','coastalplain-honeycombhead','yaupon-holly','sand-holly','red-bay','sparkleberry','southern-live-oak','southern-magnolia','gopher-apple','dune-blueberry','beach-bean','beach-croton','seabeach-amaranth','dune-sandspur','seaside-spurge','blanketflower','beach-evening-primrose','coastal-groundcherry','seaside-goldenrod','pickerelweed','duck-potato','southern-cattail','gulf-coast-spikerush','maidencane','sand-cordgrass'].includes(key)){
    const reeds=view.garden.reeds;
    vp=land.crownView(reeds.assets,['beach-bean','beach-croton','seabeach-amaranth','dune-sandspur','seaside-spurge','blanketflower','beach-evening-primrose','coastal-groundcherry','seaside-goldenrod'].includes(key)?views.beach.target:['pickerelweed','duck-potato','southern-cattail','gulf-coast-spikerush','maidencane','sand-cordgrass'].includes(key)?views.swale.target:views.scrub.target,key,reeds.placed,reeds.succession);
    if(!vp)return notice('No established stand nearby.');
   }
   if(views&&liveBeach&&swimmerViews.has(key)){
    const {sim}=view.garden.fauna;
    const {id,stage}=swimmerViews.get(key);
    const find=()=>findSwimmer(sim.sectorRecords.values(),id,view.camera.position,
     {land,sea,seaLevel:sea.seaLevel,ecology:view.garden.ecology,worldAtShoreFn:worldAtShore},stage);
    vp=find();
    if(!vp){
     const [x,,z]=views.nearshore.target;
     sim.beforeWorldEdit?.('survey');
     sim.ensureSectorsAround(x,z,sim.land??land);
     vp=find();
    }
    if(!vp)return notice('No matching animal in the nearby Gulf survey.');
   }
   if(views&&liveBeach&&key==='floating-sargassum'){
    const [x,y,z]=views.nearshore.target;
    const p=raftView(land,sea,view.garden.ecology,{x,y,z},72,worldAtShore);
    if(!p)return notice('No drifting Sargassum nearby.');
    const reach=3.1*p.r;
    vp={target:[p.x,p.y,p.z],position:[p.x+.28*reach,p.y+reach,p.z+.55*reach]};
   }
   if(views&&view.sketchWildlife&&(key==='white-coral'||key==='stelae')){
    vp=view.garden?.props.offshoreView(land,views.nearshore.target,key==='stelae');
    if(!vp)return notice('No matching site nearby.');
   }
   if(views&&view.sketchWildlife&&['crown-coral','coral-lamp','coral-lamp-bank'].includes(key)){
    const lamp=key!=='crown-coral',bank=key==='coral-lamp-bank';
    const start=bank?land.regionalView('inlet'):lamp?views.beach:views.nearshore;
    vp=start&&view.garden?.props.coralView(land,start.target,lamp,bank);
    if(!vp)return notice('No matching site nearby.');
   }
   if(views&&key==='palms'){
    vp=land.palmView(view.garden.reeds.assets,views.scrub.target);
    if(!vp)return notice('No mature cabbage palm in the nearby hammock.');
   }
   if(views&&liveBeach&&(key==='live-sand-dollar'||key==='sand-dollar')){
    const origin=key==='sand-dollar'?views.beach:views.nearshore;
    vp=view.garden?.props.habitatView(land,origin.target,key);
    if(!vp)return notice('No exposed sand dollars of this kind nearby.');
   }
   if(views&&liveBeach&&key==='star-grass'){
    vp=view.garden?.props.habitatView(land,views.nearshore.target,key);
    if(!vp)return notice('No star grass found in the nearby meadows.');
   }
   if(views&&liveBeach&&key==='widgeon-grass'){
    vp=view.garden?.props.habitatView(land,land.regionalView('lagoon').target,key);
    if(!vp)return notice('No widgeon grass found in the nearby shallows.');
   }
   if(views&&(key==='meadow'||key==='shoal'||key==='ledge'||key==='nacre'||key==='live-sea-star')){
    vp=view.garden?.props.habitatView(land,views.nearshore.target,key);
    if(!vp)return notice('No submerged site found along this part of the coast.');
   }
   if(!vp)return;
   if(key==='squid')seenSquidVisit=view.garden.ecology.migration['brief-squid'].visits;
   if(live)notice(vp.subject?.vault?'Giant hobbleshell':
    key==='squid'?'Atlantic brief squid · active Gulf school':$('transect').selectedOptions[0].textContent);
   if((key==='wildlife'||key==='nearshore'||key==='school')&&view.garden)
    vp=wildlifeView(view.garden.fauna.agents,land,vp,key!=='wildlife',key==='school',sea.seaLevel);
   frameTransect(key,vp);
  };
  function frameTransect(key,vp){
   if(liveBeach&&walk.enabled)endWalk();
   if(live)view.controls.minDistance=(vp.sample||key==='beetle'||key==='spionid')?.045:.25;
   view.camera.position.set(...vp.position);view.controls.target.set(...vp.target);view.controls.update();
   if(liveBeach){
    view.followAnimal=followWildlife(view,vp);
    if(view.followAnimal&&document.activeElement===$('transect'))$('transect').blur();
   }
   // A cut between viewpoints has no travel velocity.
   if(view.beachDetail&&view.garden.reeds){
    view.garden.reeds.prevCamPos=null;view.garden.reeds.smoothSpeed=0;
   }
  }
 }
 for(const k of ['speed','heading','turbulence']){
  const input=$('wind-'+k);
  input.oninput=()=>{if(!input.dataset.editing){history.push(library);input.dataset.editing='yes';$('undo').disabled=false;$('redo').disabled=true;}
   library.world.wind={...wind(),[k]:Number(input.value)};updateWind();
   clearTimeout(saveTimer);saveTimer=setTimeout(()=>save().catch(()=>{}),400);};
  input.onchange=()=>delete input.dataset.editing;
 }
 view.fastPicking=true;$('cpu-shortcuts').onchange=()=>{view.fastPicking=$('cpu-shortcuts').checked;$('incremental').disabled=!$('cpu-shortcuts').checked;enqueue();};$('incremental').onchange=()=>enqueue();
 function selectionValid(){selectedAsset=currentAsset().id;selectedPart=currentPart().id;if(!library.materials.some(m=>m.id===selectedMaterial))selectedMaterial=library.materials[0].id;if(currentInstance()?.assetId!==selectedAsset)selectedInstance=library.world.instances.find(i=>i.assetId===selectedAsset)?.id;}
 function options(id,items,value){const option=o=>`<option value="${escape(o.id)}">${escape(o.name)}</option>`;
  if(live&&(id==='materials'||id==='brush-material')){
   const coated=o=>o.structuralFinish&&o.structuralFinish!=='none';
   $(id).innerHTML=items.filter(o=>!coated(o)).map(option).join('')+
    '<optgroup label="Iridescent materials">'+items.filter(coated).map(option).join('')+'</optgroup>';
  }else $(id).innerHTML=items.map(option).join('');$(id).value=value??'';}
 function syncPose(){const pose=mode==='asset'&&previewPose?sampleTrack(currentPart(),time):currentPose();document.querySelectorAll('[data-pose]').forEach(e=>{e.disabled=!pose;e.value=pose?Number(pose[e.dataset.pose][Number(e.dataset.axis)].toFixed(3)):'';});document.querySelectorAll('[data-pivot]').forEach(e=>e.value=currentPart().pivot[Number(e.dataset.pivot)]);}
 function syncMaterial(){const m=currentMaterial();if(live){$('flame-emitter').value=m.flameEmitter??'auto';$('flame-strength').value=m.flameStrength??1;$('structural-finish').value=m.structuralFinish??'none';$('optical-scale').value=m.opticalScale??1;$('abbe').value=m.abbeNumber??0;}options('brush-material',library.materials,selectedMaterial);$('surface-mode').value=m.surfaceMode||'auto';$('material-name').value=m.name;$('color').value=m.color;$('phase').value=m.phase;for(const [key] of MATERIAL_FIELDS)$('mat-'+key).value=key==='scattering'?m[key].toFixed(3):m[key];}
 function syncTimeline(){const a=currentAsset(),p=currentPart();$('time').max=a.duration;$('duration').value=a.duration;$('time').value=Math.min(time,a.duration);$('time-label').textContent=time.toFixed(2)+' s';$('keys').innerHTML='<option value="">Select part key</option>'+(p.forceKeys||[]).map(k=>`<option value="${k.time}">${k.time.toFixed(2)} s</option>`).join('');$('key').disabled=mode!=='asset'||!p.joint;$('delete-key').disabled=mode!=='asset';}
 function sync(){hover.invalidate();selectionValid();families.sync();assembly.sync(mode==='asset');markBrush.sync(currentPart());
 const sources=library.assets.filter(a=>a.id!==selectedAsset);
 for(const f of library.families||[])if(f.members.every(m=>m.assetId!==selectedAsset))sources.push({id:'family:'+f.id,name:'Family · '+f.name});
 options('curve-asset',sources,sources.find(a=>a.id===$('curve-asset').value)?.id??sources[0]?.id);
 $('curve-place').disabled=!sources.length;
 $('view-preset-row').hidden=mode!=='asset';options('assets',library.assets,selectedAsset);options('materials',library.materials,selectedMaterial);options('ground',library.materials,library.world.groundMaterialId);options('parts',currentAsset().parts,selectedPart);options('instances',library.world.instances.map((i,n)=>({id:i.id,name:(library.assets.find(a=>a.id===i.assetId)?.name||'Object')+' · '+(n+1)})),selectedInstance);$('asset-name').value=currentAsset().name;$('part-name').value=currentPart().name;$('part-blend').value=currentPart().partBlend??DEFAULT_PART_BLEND;$('part-blend-label').value=Number($('part-blend').value).toFixed(2);$('spacing').value=currentAsset().spacing;$('mode').value=mode;$('world-controls').hidden=mode==='asset';$('asset-controls').hidden=mode!=='asset';$('world-tools').hidden=mode==='asset';$('pivot-controls').hidden=mode!=='asset';$('pose-title').textContent=mode==='asset'?'Part transform':'Placement transform';$('copy-instance').disabled=$('delete-instance').disabled=!currentInstance();$('undo').disabled=!history.past.length;$('redo').disabled=!history.future.length;$('frame').textContent=mode==='asset'?'Frame authored asset':'Frame placements';syncPose();syncMaterial();syncTimeline();syncPhysics();attach();}
 function attach(){const tool=mode==='world'?worldTool:$('tool').value;
 document.querySelectorAll('[data-world-tool]').forEach(e=>e.setAttribute('aria-pressed',String(mode==='world'&&tool===e.dataset.worldTool)));
 $('nudge').setAttribute('aria-pressed',String(tool==='nudge'));
 const gesture={field:'Click the material to probe or apply the selected action',camera:'Drag to orbit · pinch to zoom',select:'Click a part to select',stage:'Staging: drag straight arrows to move · curved arrows to rotate · diagonal arrow to scale · Esc to finish',translate:'Drag an arrow to move',rotate:'Drag a ring to rotate',scale:'Drag a handle to scale',nudge:'Play physics, then drag a body to apply force',lift:'Click to grab a sphere · wheel: held distance · click to drop',splash:'Click or drag to strike the ground',add:'Drag to add material',subtract:'Drag to carve',paint:'Drag to paint'};
 if(live)gesture.lift='Hold left to aim · right-click while aiming: size · wheel: reach · release left to grab · click to drop';
 Object.assign(gesture,{curve:'Drag from the sculpt · wheel adjusts depth · [ ] change width · Edit detail reshapes points',insert:'Click a surface to insert the library selection · Esc to select',gaussian:'Drag from the surface toward the tip · click to grow outward',detail:'Click a painted detail to edit its shape and joint',sample:'Click a surface or painted detail to sample its material'});
 if(mode==='asset'&&['add','subtract','paint'].includes(tool)){
  gesture[tool]=($('stroke-mode').value==='stamp'?'Click to stamp':'Drag to smear')+' · V: stamp / smear · [ ]: size'+(tool==='paint'?'':' · Shift: reverse');
 }else ghost.visible=false;
 showBrushControls($,mode==='asset',tool);
 if(mode==='asset')showStampCount(currentPart());
 view.paintView.select(selectedPart,mode==='asset'&&tool==='detail'&&!physics?markBrush.selected:null);
 $('hint').textContent=view.firstPerson?`WASD: walk · Shift: fast travel · ${document.pointerLockElement===view.canvas?'mouse: look':'right-drag to look'} · ${live?'Q to dive · Space to jump / rise':'Space: jump / float'} · ${live?'hold left: aim · release: grab · click: drop':'click: tool'} · wheel: held distance · Esc: orbit`:(gesture[tool]||'')+' · right drag: orbit · Shift + right drag: pan · wheel: zoom · WASD/QE: move (Shift: fast travel) · F: '+(mode==='asset'?'frame asset':'frame placements');
 if(live)$('hint').textContent=$('hint').textContent.replace('right drag: orbit','right drag or Ctrl + left drag to orbit').replace('right-drag to look','right drag or Ctrl + left drag to look');
 if(liveBeach)$('hint').textContent=$('hint').textContent.replace('Shift: fast travel','Double-tap left Shift to toggle fast travel')+' · Tap left Shift to switch hands · Hold to move both · Alt/Option + wheel tilts the hand';
 if(physics||view.firstPerson){ghost.visible=false;view.gizmo.detach();return;}view.attach(selectedInstance,selectedPart,mode==='asset'?$('tool').value:worldTool);}
 function refresh(surfaceOnly=false){hover.invalidate();const active=new Set(mode==='asset'?[selectedAsset]:library.world.instances.map(i=>i.assetId));for(const [key,g]of view.cache)if(!active.has(key.split(':')[0])){g.dispose();view.cache.delete(key);view.surfaces.delete(key);}view.rebuild(library,mode,selectedAsset);
 $('optic-mode').closest('label').hidden=!view.opticalParts.length;
 const groundKind=mode==='world'?looseKind(view.groundSurface):0;
 const landscapeSeed=library.world.wetlandSeed;
 if(sand.landscape?.seed!==landscapeSeed || (sand.landscape?.coastVersion??0)!==(library.world.coastVersion??0))sand.landscape=Number.isInteger(landscapeSeed)?new Wetland(landscapeSeed,library.world.climate,view.groundSurface,library.world.coastVersion,library.world.barrierRunup):null;
 else {sand.landscape?.setBarrierRunup(library.world.barrierRunup??0);sand.landscape?.setClimate(library.world.climate,view.groundSurface);}
 if(groundKind===1)sand.prepareCoast(view.groundSurface);
 // Completing a sculpt bake replaces object groups, but leaves the island
 // definition untouched. Keep the streamed tiles and live disturbances.
 if(surfaceOnly===true&&groundKind===1&&view.garden&&view.garden.land===sand.landscape){
  view.garden.bindPlantGroups();
 }else view.setLandscape(groundKind===1?sand.landscape:null,library);
 if(liveBeach&&view.garden)prepareAeolianBed(sand,sand.landscape,{
  assets:view.garden.fauna.sim.marshAssets,placed:view.garden.reeds.placed,stock:standingStock
 });
 view.wetland?.weather.setMode(weatherMode);
 const atm=view.applyClimate(mode==='world'&&groundKind===1?library.world.climate:null,view.groundSurface,view.wetland?.weather??null);
 studyLights();
 syncClimateUI(atm);
 view.sand=groundKind===1?sand:null;view.sea=groundKind===2||view.garden?sea:null;
 $('water-bounce').closest('label').hidden=!view.sea;
 describeOptics();
 view.waterMaterial=view.garden?library.materials.find(m=>m.id==='water'):view.groundSurface;
 sea.seaLevel=view.garden?(library.world.climate?.seaLevelOffset??0):0;
 baseSeaLevelOffset=sea.seaLevel;
 if(view.garden)syncSeaDatum(library.world.climate,view.garden.weather);
 sea.coastal=view.garden&&sand.landscape?{land:sand.landscape,waveDecayLen:sand.landscape.hydrology.waveDecayLen,ecoWater:sea.coastal?.ecoWater}:null;
 sea.bedHeight=view.garden?(x,z)=>(physics?.sandTerrain??sand).height(x,z):null;
 if(view.sea){sea.organicLoad=view.waterMaterial.organicLoad||0;authoredWater.rebuild(view);}
 $('splash').disabled=$('lift').disabled=mode!=='world';updateWind();
 if(liveBeach&&view.garden){
  sand.prepareAirborne(view.groundSurface,wind());
  sea.prepareWindSea();
 }
 attach();}
 async function save(){clearTimeout(saveTimer);saveTimer=null;const snapshot=clone(library);saveChain=saveChain.catch(()=>{}).then(()=>store.save(snapshot));try{notice(await saveChain);}catch(e){notice('Save warning: '+e.message);}return saveChain;}
 function changed(rebuild=true){if(test.roomLayout)sound.roomDirty=true;previewPose=false;playing=false;$('play').textContent='Play physics';if(rebuild)refresh();sync();clearTimeout(saveTimer);saveTimer=setTimeout(()=>save().catch(()=>{}),400);}
 function enqueue(a=currentAsset()){for(const p of a.parts)dirty.add(a.id+':'+p.id);pump();}
 function sculptTimings(stats){
  if(stats?.mode!=='checkpointed')return '';
  const read=stats.source==='gpu'?' · readback '+stats.readbackMs.toFixed(1)+' ms':'';
  return '\nSampling '+stats.computeMs.toFixed(1)+' ms'+read+' · extraction '+stats.extractMs.toFixed(1)+' ms'+
   '\nCheckpoint storage '+(stats.retainedBytes/1048576).toFixed(2)+' MiB · '+stats.retainedFields+
   (stats.retainedFields===1?' grid':' grids')+' · worker delivery '+stats.deliveryMs.toFixed(1)+' ms';
 }
 async function pump(){if(baking||validating||disposed)return;baking=true;try{while(dirty.size&&!disposed){const key=dirty.values().next().value;dirty.delete(key);const [aid,pid]=key.split(':'),a=library.assets.find(a=>a.id===aid),p=a?.parts.find(p=>p.id===pid);if(!p)continue;if(implicitStamp(p,library.materials)||supportedOptic(p,library.materials.find(m=>m.id===p.stamps[0]?.materialId))){view.cache.get(key)?.dispose();view.cache.delete(key);view.surfaces.delete(key);if(!view.dragging)refresh(true);continue;}const stampSnapshot=clone(p.stamps),spacing=a.spacing,signature=JSON.stringify(stampSnapshot),start=performance.now();const s=await baker.bake(stampSnapshot,spacing,$('gpu').checked,$('cpu-shortcuts').checked,{key,incremental:$('incremental').checked,retainField:true,gpuIncremental:true});bakeMs=performance.now()-start;if(disposed)break;if(library.assets.find(x=>x.id===aid)?.parts.find(x=>x.id===pid)!==p)continue;if(a.spacing!==spacing||JSON.stringify(p.stamps)!==signature){
  dirty.add(key);
  // Show completed prefixes during a long smear. Discard obsolete changes
  // after undo, a tool rewrite or a spacing change.
  if(!stroke||a.spacing!==spacing||p.stamps.length<=stampSnapshot.length||
     JSON.stringify(p.stamps.slice(0,stampSnapshot.length))!==signature)continue;
 }view.setSurface(key,s,library.materials,stampSnapshot);if(!view.dragging)refresh(true);if(s.truncated)notice('Surface sample budget reached. Increase spacing or split this sculpt into parts.');$('diagnostics').textContent=`${baker.gpu&&!baker.gpu.failed&&$('gpu').checked?baker.backend:($('cpu-shortcuts').checked?'CPU worker · exact allocation-light path':'CPU worker reference')}\nWebGL 2 Gaussian rendering · 60 FPS cap\nLast bake: ${bakeMs.toFixed(1)} ms · ${s.positions.length/3} splats\nSpacing: ${s.spacing.toFixed(3)} m\nSurface update: ${baker.lastStats?.mode||'full'}${baker.lastStats?.totalBricks?' · '+baker.lastStats.rebuiltBricks+'/'+baker.lastStats.totalBricks+' blocks rebuilt':''}${sculptTimings(baker.lastStats)}\nPhysics: CPU Rapier WASM (on Play).\nSculpt grid: selected backend. Collision proxies: CPU, camera-independent.`;}}catch(e){notice('Sculpt stopped: '+e.message);}finally{baking=false;}}
 function ensureVisible(){const ids=mode==='asset'?[selectedAsset]:[...new Set(library.world.instances.map(i=>i.assetId))];for(const id of ids){const a=library.assets.find(a=>a.id===id);if(a)for(const p of a.parts){const key=a.id+':'+p.id;if(!view.cache.has(key)&&!implicitStamp(p,library.materials)&&!supportedOptic(p,library.materials.find(m=>m.id===p.stamps[0]?.materialId)))dirty.add(key);}}pump();}
 let worldCamera=null;
 function switchMode(next){
  if(test.auditions)$('auditions').hidden=next!=='world';
  if(markBrush.pending)markBrush.finish(false);
  if(next==='asset')view.followAnimal=null;
  if(mode==='world'&&next==='asset')worldCamera={position:view.camera.position.clone(),target:view.controls.target.clone()};
  if(mode==='asset'&&next==='world'&&worldCamera){
   view.camera.position.copy(worldCamera.position);view.controls.target.copy(worldCamera.target);view.controls.update();worldCamera=null;
  }
  if(next==='asset'&&view.firstPerson)endWalk();resetPhysics();mode=next;if(mode==='world'&&currentInstance()){selectedAsset=currentInstance().assetId;selectedPart=currentAsset().parts[0].id;}playing=false;previewPose=false;view.showBrush(null,1);view.controls.enabled=true;refresh();sync();ensureVisible();if(mode==='asset')view.frameAuthoredAsset(currentAsset());else void prepareBeach();}
 function removeUnused(){const keys=new Set(library.assets.flatMap(a=>a.parts.map(p=>a.id+':'+p.id)));for(const [key,g]of view.cache)if(!keys.has(key)){g.dispose();view.cache.delete(key);view.surfaces.delete(key);}}
 function restore(next){resetPhysics();sea.reset();sand.reset();library=next;selectionValid();dirty.clear();for(const g of view.cache.values())g.dispose();view.cache.clear();view.surfaces.clear();refresh();sync();ensureVisible();if($('tool').value==='detail'&&markBrush.selected)chooseMark(markBrush.selected);changed(false);void prepareBeach();}
 const groups=[...new Set(MATERIAL_FIELDS.map(f=>f[2]))];$('material-fields').innerHTML=groups.map(group=>`<details ${group==='Appearance'&&!live?'open':''}><summary>${group}</summary>${MATERIAL_FIELDS.filter(f=>f[2]===group).map(([key,label,,min,max,step])=>`<label>${label}<input id="studio-mat-${key}" type="number" min="${min}" max="${max}" step="${step}" data-material="${key}"></label>`).join('')}</details>`).join('');
 if(live){
  const details=$('mat-smokeYield').closest('details');
  details.insertAdjacentHTML('beforeend',`<label>Flame emission<select id="studio-flame-emitter"></select></label>
   <label>Trace strength (0–1)<input id="studio-flame-strength" type="number" min="0" max="1" step=".01"></label>
   <small>Smoke yield controls luminous soot. Clean flames can show blue gas emission. Traces change the light only.</small>`);
  for(const [id,name] of Object.entries(emitters))$('flame-emitter').add(new Option(name,id));
  $('flame-emitter').onchange=e=>materialChange('flameEmitter',e.target.value);
  $('flame-strength').onchange=e=>materialChange('flameStrength',e.target.valueAsNumber);
 }
 $('controls').onclick=()=>{const hidden=document.getElementById('asset-studio').classList.toggle('hide-controls');$('controls').textContent=hidden?'Show controls':'Hide controls';$('controls').setAttribute('aria-expanded',String(!hidden));};
 $('mode').onchange=()=>switchMode($('mode').value);$('edit').onclick=()=>switchMode('asset');$('assets').onchange=()=>{resetPhysics();selectedAsset=$('assets').value;if(mode==='world')selectedInstance=library.world.instances.find(i=>i.assetId===selectedAsset)?.id;selectedPart=currentAsset().parts[0].id;time=0;refresh();sync();ensureVisible();if(mode==='asset')view.frameAuthoredAsset(currentAsset());else void prepareBeach();};$('parts').onchange=()=>{selectedPart=$('parts').value;sync();};$('materials').onchange=()=>{selectedMaterial=$('materials').value;syncMaterial();};$('instances').onchange=()=>{selectedInstance=$('instances').value;selectedAsset=currentInstance()?.assetId||selectedAsset;selectedPart=currentAsset().parts[0].id;sync();};$('ground').onchange=()=>{begin();sea.reset();sand.reset();library.world.groundMaterialId=$('ground').value;changed();};
 $('test').value=test.id;
 if(typeof __STUDIO_TEST_PAGES__!=='undefined'){
  const pages=document.createElement('select'),link=document.createElement('a');
  pages.id='studio-html-tests';
  pages.setAttribute('aria-label','HTML tests and reports');
  pages.add(new Option('HTML tests and reports…',''));
  for(const name of ['Asset studio','Beach and sand','Water','Other experiments','Saved reports']){
   const group=document.createElement('optgroup');
   group.label=name;
   for(const page of __STUDIO_TEST_PAGES__){
    if(page.group!==name)continue;
    const label=page.label.replace(/^studio-/,'').replaceAll('-',' ').replace(/\bgpu\b/g,'GPU');
    const option=new Option(label[0].toUpperCase()+label.slice(1),'/'+page.path);
    option.title=page.title||page.path;
    group.append(option);
   }
   if(group.childElementCount)pages.append(group);
  }
  link.textContent='Open in new tab';link.target='_blank';link.rel='noopener';link.hidden=true;
  pages.onchange=()=>{link.hidden=!pages.value;link.href=pages.value;};
  $('test').parentElement.after(pages,link);
 }
 $('test').onchange=async()=>{
  const choice=$('test').value;
  if(liveBeach&&choice===test.id)return;
  $('test').disabled=true;
  try{
   if(!test.create){if(saveTimer!=null)await save();else await saveChain;}
   const url=new URL(location.href);
   url.pathname='/';url.search='';url.hash='';
   url.searchParams.set('scene','asset-studio');
   writeScreenBlendParams(url.searchParams,view.blendSettings);
   if(choice!=='library')url.searchParams.set('test',choice);
   location.assign(url.href);
  }catch(e){notice('Could not switch tests: '+e.message);$('test').disabled=false;$('test').value=test.id;}
 };
 if(test.seed!==undefined)$('regrow').onclick=()=>{
  const input=$('garden-seed');
  if(!input.reportValidity())return;
  const url=new URL(location.href);url.searchParams.set('seed',String(input.valueAsNumber));location.assign(url.href);
 };
 if(test.create){
  $('save').hidden=true;
  $('library-note').textContent='Test edits last for this visit. Export an asset to keep a copy.';
  if(test.guide){
   const guide=document.createElement('small');guide.className='studio-guide';guide.textContent=test.guide;
   $('test').closest('header').append(guide);
  }
  if(test.display){$('field-display').value=test.display;view.fieldDisplay=test.display;}
 }
 $('brush-material').onchange=()=>{selectedMaterial=$('brush-material').value;sync();};
 function changedMarks(){view.paintView.rebuild(view);changed(false);}
 function chooseMark(id){const m=markBrush.choose(currentPart(),id);if(m)selectedMaterial=m.materialId;sync();}
 $('mark-list').onchange=()=>chooseMark($('mark-list').value);
 for(const [id,remove] of [['apply-mark',false],['erase-mark',true]])$(id).onclick=()=>{
  if(markBrush.modify(currentPart(),currentMaterial(),remove,begin))changedMarks();
 };
 for(const action of ['smooth','simplify'])$('curve-'+action).onclick=()=>{
  if(markBrush.modify(currentPart(),currentMaterial(),false,begin,action))changedMarks();
 };
 const selectedCurve=()=>currentPart().marks?.find(m=>m.kind==='curve'&&m.id===markBrush.selected);
 $('curve-branch').onclick=()=>{
  const m=selectedCurve();if(!m||physics)return notice('Reset physics and select a curve.');
  if(currentPart().marks.length>=MAX_MARKS)return notice('Detail limit reached.');
  const child=branch(m,uid(),+$('curve-at').value/100,+$('curve-roll').value);
  begin();currentPart().marks.push(child);chooseMark(child.id);changedMarks();
  notice('Branch selected. Edit its points in the frame of the parent tangent.');
 };
 $('curve-place').onclick=()=>{
  const m=selectedCurve(),host=currentPart();if(!m||physics)return notice('Reset physics and select a curve.');
  if(!$('curve-count').reportValidity()||!$('curve-scale').reportValidity())return;
  const count=+$('curve-count').value,start=+$('curve-at').value/100;
  if(count>1&&start===1)return notice('Start before the tip to space multiple copies.');
  try{
   const sites=placements(host.marks,m.id,partMatrix(host.transform,host.pivot),start,count);
   const seed=assembly.seed();
   let next=library;
   for(const [i,site] of sites.entries()){
    next=insertSelection(next,{sourceId:$('curve-asset').value,destinationId:selectedAsset,
     ...site,placementScale:+$('curve-scale').value,seed:seed+i}).library;
   }
   begin();library=next;assembly.advance((seed+count-1)>>>0);changed();ensureVisible();
   notice('Placed '+count+(count===1?' independent copy.':' independent copies.')+' Undo removes the set.');
  }catch(e){notice(e.message);}
 };
 const syncStrokeMode=$('stroke-mode').onchange;
 $('stroke-mode').onchange=()=>{syncStrokeMode();attach();};
 const setBrush=tool=>{if(mode!=='asset')return;$('tool').value=tool;$('tool').onchange();};
 for(const b of $('brush-bar').children)b.onclick=()=>setBrush(b.dataset.brush);
 $('new').onclick=()=>{if(library.assets.length>=LIMITS.assets)return notice('Asset limit reached; export a library to start a separate collection.');begin();const a=asset('Untitled sculpt');library.assets.push(a);selectedAsset=a.id;selectedPart=a.parts[0].id;switchMode('asset');changed();};
 $('copy-asset').onclick=()=>{if(library.assets.length>=LIMITS.assets)return;begin();const a=clone(currentAsset());a.id=uid();a.name=a.name.slice(0,95)+' copy';const idMap=new Map(a.parts.map(p=>[p.id,uid()]));a.parts.forEach(p=>{if(p.joint&&p.joint.parentId!=='ground')p.joint.parentId=idMap.get(p.joint.parentId);p.id=idMap.get(p.id);});library.assets.push(a);selectedAsset=a.id;selectedPart=a.parts[0].id;selectedInstance=undefined;switchMode('asset');changed(false);};
 $('asset-name').onchange=()=>{const name=$('asset-name').value.trim();if(!name)return sync();begin();currentAsset().name=name;changed();};
 $('add-part').onclick=()=>{if(currentAsset().parts.length>=LIMITS.parts)return notice('Part limit reached.');if(worldPartCount(library)+library.world.instances.filter(i=>i.assetId===selectedAsset).length>LIMITS.previewParts)return notice('World preview limit reached. Remove a placement before adding a part.');begin();const p=part('Part '+(currentAsset().parts.length+1));currentAsset().parts.push(p);selectedPart=p.id;changed();};
 $('part-blend').oninput=()=>{$('part-blend-label').value=Number($('part-blend').value).toFixed(2);};
 $('part-blend').onchange=()=>{begin();currentPart().partBlend=Number($('part-blend').value);changed();};
 $('delete-part').onclick=()=>{if(currentAsset().parts.length===1)return notice('Keep at least one part; carve or undo to change it.');begin();currentAsset().parts=currentAsset().parts.filter(p=>p.id!==selectedPart);for(const p of currentAsset().parts)if(p.joint?.parentId===selectedPart)p.joint=null;selectedPart=currentAsset().parts[0].id;removeUnused();changed();};$('part-name').onchange=()=>{const name=$('part-name').value.trim();if(!name)return sync();begin();currentPart().name=name;changed();};
 $('place').onclick=()=>{if(library.world.instances.length>=LIMITS.instances||worldPartCount(library)+currentAsset().parts.length>LIMITS.previewParts)return notice('World preview limit reached (32 placed parts). Additional assets stay in the library.');let n;try{n=assembly.seed();}catch(e){return notice(e.message);}const fauna=currentAsset().fauna;const variant=familySampler(currentAsset().variation,n);const p=(mode==='asset'&&worldCamera?worldCamera.target:view.controls.target).clone();const seaY=library.world.climate?.seaLevelOffset??0;if(fauna&&sand.landscape){const bedY=sand.height(p.x,p.z),hover=fauna.hoverHeight??0;if(fauna.medium==='air')p.y=Math.max(seaY,bedY)+hover;else if((fauna.medium==='submerged'||fauna.medium==='swale-water')&&bedY<seaY-0.14)p.y=Math.min(seaY-0.10,bedY+hover);else p.y=bedY;}else{p.y=sand.landscape&&looseKind(library.materials.find(m=>m.id===library.world.groundMaterialId))===1?Math.max(0,sand.height(p.x,p.z)):0;}const vector=kind=>['X','Y','Z'].map(axis=>Number($('stage-'+kind+axis).value));
 const rotation=vector('rotation'),offset=vector('offset'),size=$('stage-size').valueAsNumber;
 if(!(size>=.01&&size<=100)||rotation.some(x=>!Number.isFinite(x)||Math.abs(x)>3600)||offset.some(x=>!Number.isFinite(x)||Math.abs(x)>10000))return notice('Check placement size, offset and orientation.');
 const i={id:uid(),assetId:selectedAsset,transform:placementPose(p.toArray(),variant,fauna?.defaultScale??1,offset,rotation,size)};
 const eye=mode==='asset'&&worldCamera?worldCamera.position:view.camera.position;
 if(live&&new THREE.Vector3(...i.transform.position).distanceTo(eye)>handReach)return notice('Move within '+handReach+' m of the placement point.');
 begin();assembly.advance(n);library.world.instances.push(i);selectedInstance=i.id;worldTool='stage';switchMode('world');changed(false);if(fauna)view.garden?.disturbFauna(p.x,p.y,p.z,(fauna.medium==='submerged'||fauna.medium==='swale-water')?'splash':'vibration',0.75,3.2);notice(`Placed ${currentAsset().name}. Drag straight arrows to move, curved arrows to rotate, or diagonal arrow to scale.`);};
 $('copy-instance').onclick=()=>{const i=currentInstance();if(!i)return;if(worldPartCount(library)+library.assets.find(a=>a.id===i.assetId).parts.length>LIMITS.previewParts)return notice('World preview limit reached (32 placed parts).');begin();const copy=clone(i);copy.id=uid();copy.transform.position[0]+=2;library.world.instances.push(copy);selectedInstance=copy.id;changed();};$('delete-instance').onclick=()=>{if(!currentInstance())return;begin();library.world.instances=library.world.instances.filter(i=>i.id!==selectedInstance);changed();};
 $('tool').onchange=()=>{
  if($('tool').value==='detail'&&markBrush.selected)chooseMark(markBrush.selected);
  if(previewPose&&['translate','rotate','scale'].includes($('tool').value)){begin();currentPart().transform=sampleTrack(currentPart(),time);previewPose=false;playing=false;refresh();syncPose();}view.controls.enabled=true;attach();view.showBrush(null,1);};document.querySelectorAll('[data-world-tool]').forEach(e=>e.onclick=()=>{dropSphere();worldTool=e.dataset.worldTool;view.showBrush(null,1);attach();});$('radius').oninput=()=>{$('radius-label').textContent=Number($('radius').value).toFixed(2);};
 $('spacing').onchange=()=>{const v=Number($('spacing').value);if(!Number.isFinite(v)||v<.05||v>.5)return sync();begin();currentAsset().spacing=v;enqueue();changed(false);};$('gpu').onchange=()=>{enqueue();};
 document.querySelectorAll('[data-pose]').forEach(e=>e.onchange=()=>{let p=currentPose();const v=Number(e.value),field=e.dataset.pose;if(!p||!Number.isFinite(v)||Math.abs(v)>10000||(field==='scale'&&(v<.01||v>100)))return syncPose();begin();if(mode==='asset'&&previewPose){currentPart().transform=sampleTrack(currentPart(),time);p=currentPart().transform;}p[field][Number(e.dataset.axis)]=v;changed();});document.querySelectorAll('[data-pivot]').forEach(e=>e.onchange=()=>{const v=Number(e.value);if(!Number.isFinite(v)||Math.abs(v)>1e4)return syncPose();begin();currentPart().pivot[Number(e.dataset.pivot)]=v;changed();});
 $('new-material').onclick=()=>{if(library.materials.length>=LIMITS.materials)return;begin();const m=material(uid(),'New material','#aab7bd');library.materials.push(m);selectedMaterial=m.id;changed();};$('copy-material').onclick=()=>{if(library.materials.length>=LIMITS.materials)return;begin();const m=clone(currentMaterial());m.id=uid();m.name=m.name.slice(0,95)+' copy';library.materials.push(m);selectedMaterial=m.id;changed();};
 function materialChange(key,value){const m=currentMaterial(),candidate={...m,[key]:value,...(key==='phase'?{liquidity:['liquid','gas'].includes(value)?1:0}:{})},probe={...library,materials:library.materials.map(x=>x.id===m.id?candidate:x)};try{validateLibrary(probe);}catch(e){notice(e.message);syncMaterial();return;}begin();Object.assign(m,candidate);view.recolor(library.materials,m,key);changed();ensureVisible();}
 if(live){
  $('structural-finish').onchange=e=>materialChange('structuralFinish',e.target.value);
  $('optical-scale').onchange=e=>materialChange('opticalScale',Number(e.target.value));
  $('abbe').onchange=e=>materialChange('abbeNumber',Number(e.target.value));
 }
 $('surface-mode').onchange=()=>materialChange('surfaceMode',$('surface-mode').value);
 $('material-name').onchange=()=>materialChange('name',$('material-name').value.trim());$('color').onchange=()=>materialChange('color',$('color').value);$('phase').onchange=()=>materialChange('phase',$('phase').value);document.querySelectorAll('[data-material]').forEach(e=>e.onchange=()=>materialChange(e.dataset.material,Number(e.value)));
 $('undo').onclick=()=>restore(history.undo(library));$('redo').onclick=()=>restore(history.redo(library));$('save').onclick=()=>save().catch(()=>{});function downloadJSON(value,filename){
  let blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
  if(blob.size>MAX_LIBRARY_BYTES)blob=new Blob([JSON.stringify(value)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 $('export').onclick=()=>{downloadJSON(library,'bardo-studio-library.json');notice('Exported editable assets, materials, animation and placements.');};
 $('export-asset').onclick=()=>{
  const file=exportAsset(library,selectedAsset);
  const stem=file.asset.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'')||'sculpt';
  downloadJSON(file,'bardo-'+stem+'.asset.json');notice('Exported '+file.asset.name+' with its materials.');
 };
 $('import-asset').onclick=()=>$('asset-file').click();
 $('asset-file').onchange=async()=>{
  try{
   const file=$('asset-file').files[0];if(!file)return;
   if(file.size>MAX_LIBRARY_BYTES)throw Error('Maximum asset size is 8 MiB.');
   const data=JSON.parse(await file.text());
   if(live&&Array.isArray(data?.materials))upgradeOrganismLabels(data.materials);
   if(data.kind===familyKind){
    const result=importFamily(library,data);begin();library=result.library;
    families.select(result.family.id);changed(false);
    if(mode==='asset'){$('source').value='family:'+result.family.id;$('source').onchange();}
    notice('Added family '+result.family.name+' with '+result.family.members.length+' member assets.');return;
   }
   const result=importAsset(library,data);
   begin();library=result.library;
   if(mode==='asset'){
    changed(false);$('source').value=result.asset.id;$('source').onchange();
    notice('Added '+result.asset.name+' as the source for this assembly.');return;
   }
   selectedAsset=result.asset.id;selectedPart=result.asset.parts[0].id;selectedInstance=undefined;
   const firstStamp=result.asset.parts.find(p=>p.stamps.length)?.stamps[0];if(firstStamp)selectedMaterial=firstStamp.materialId;
   switchMode('asset');changed(false);notice('Added '+result.asset.name+'. Use Place selected asset to put it in the world.');
  }catch(e){notice('Asset import rejected: '+e.message);}finally{$('asset-file').value='';}
 };
 $('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{const file=$('file').files[0];if(!file)return;if(file.size>MAX_LIBRARY_BYTES)throw Error('Maximum library size is 8 MiB');const data=JSON.parse(await file.text());if(data?.kind==='bardo-studio-asset'||data?.kind===familyKind)throw Error('Use Add from file for an asset or family.');const next=validateLibrary(data);addStudioPresets(next.materials);if(!confirm('Replace this studio library? Undo restores the current library.'))return;begin();restore(live?installIslandFinishes(installSpectralPresets(installEquipment(next))):installEquipment(next));notice('Imported library; previous version is available with Undo.');}catch(e){notice('Import rejected: '+e.message);}finally{$('file').value='';}};
 $('view-preset').onchange=()=>{view.frameAuthoredAsset(currentAsset(),$('view-preset').value);$('view-preset').value='';};
 function frameWorldTest(){
  const seat=test.startSeat?.(view);
  if(!seat?.ear){view.frameWorld(library,test.framing);return;}
  view.camera.position.copy(seat.ear);view.controls.target.copy(seat.target);view.controls.update();
 }
 $('frame').onclick=()=>mode==='asset'?view.frameAuthoredAsset(currentAsset()):frameWorldTest();
 async function buildPhysics(current){
  const next=await StudioPhysics.create(clone(library),mode,selectedAsset,Number($('gravity').value),view.sea,view.sand);
  try{
   if(current()&&next.stand){
    const useRust=view.garden&&params.get('wildlife')==='rust';
    if(liveBeach)next.stand.windWorld?.prepareShoreReference();
    const [,perception]=await Promise.all([startWindWorker(next.stand),useRust?startPerception():null]);
    if(current()&&view.garden){
     const policy=params.get('wildlife');
     const decisions=view.beachDetail&&!policy?startDecisionWorker():null;
     next.islandClock={animalSteps:0,reserve:liveBeach?0:undefined,wildlifeStride:liveBeach?beachDecisionSteps:8,perception,decisions,wildlife:!decisions&&!useRust&&policy!=='local'?startWildlifeWorker():null};
    }
   }
   if(!current())return next;
   if(live&&next.materialWorld){
    next.resolveCurrents=true;
    next.materialWorld.air.currents=new AirCurrents();
    next.materialWorld.fire=new FireDynamics(next.materialWorld,library.world.wetlandSeed??2187);
    next.materialWorld.liquids=new LiquidHeat();
   }
   return next;
  }catch(e){next.dispose();throw e;}
 }
 async function prepareBeach(){
  if(!liveBeach||mode!=='world'||!view.garden||disposed||physics)return;
  try{
   const next=await preparation.prepare();
   if(!next||!preparation.ready)return;
   view.islandShore.prepareSand(next.groundMaterial);
   await next.islandClock?.decisions?.prepare(view.garden,view,next,library.world.wind);
   if(disposed||physics||!preparation.ready)return;
   $('physics-status').textContent='Collision shapes ready. Grab something or press Play physics.';
  }catch(e){notice('Physics preparation failed. Play or grab to retry. '+e.message);}
 }
 async function startPhysics(){
  if(disposed||physics)return;
  try{
   if(!preparation.ready){
    if(!preparation.building)notice('Preparing collision shapes…');
    if(!await preparation.prepare())return;
   }
   const next=preparation.take();
   if(!next)return; // Another waiting tool already started this world.
   physics=next;
   // Keep the preview clock, live weather and authored scene independent
   // until an interaction starts play. Settings may have changed meanwhile.
   if(liveBeach&&next.pondSea&&library.world.climate){
    const climate=library.world.climate;
    next.materialWorld.air.temperature=273.15+climate.airTemperature;
    next.materialWorld.air.humidity=climate.relativeHumidity;
   }
   if(sound.active)next.setImpactListener(sound.report);
   if(next.islandClock){
    const weather=view.garden.weather;
    next.materialWorld.lightning=new LightningHeat(weather);
    if(weather.storm){
     const heat=next.materialWorld.lightning;
     weather.seekAttachment=(x,z)=>heat.seekAttachment(next,x,z);
     weather.attachmentHeight=(x,z)=>heat.survey(next,x,z).y;
     weather.depositLightning=(...args)=>{if(playing&&physics===next)heat.deposit(next,...args);};
    }else weather.onGroundStrike=(x,z,intensity)=>playing&&physics===next
     ?next.materialWorld.lightning.strike(next,x,z,intensity)
     :Math.max(sea.height(x,z),sand.height(x,z));
    islandTimer=setInterval(stepIsland,25);
   }
   view.islandShore?.connect(next);
   performanceOptions?.apply(next);
   next.onGroundDisturb=ev=>view.garden?.onGroundDisturb?.(ev,next);
   fields.settings(next);next.wind=wind();
   if(mode==='world')test.start?.(next);
   clock.islandAt=performance.now();playing=true;previewPose=false;
   view.gizmo.detach();$('play').textContent='Pause physics';
   notice(next.skipped.length?next.skipped.join(' · '):'Physics running. Reset restores the authored poses and ground.');
   if(pendingGround){const run=pendingGround;pendingGround=null;run();}
  }catch(e){
   if(physics&&!playing)resetPhysics();
   else dropSphere();
   notice('Physics did not start: '+e.message);
  }
 }
 let islandTimer;
 function resetPhysics(){
  turns?.cancel();
  const weather=view?.wetland?.weather;
  if(weather?.storm){
   weather.seekAttachment=weather.attachmentHeight=weather.depositLightning=null;
   weather.bolts.length=weather.pendingThunder.length=weather.thunderEvents.length=0;
   weather.lightningFlash=0;weather.storm.last=weather.storm.preview=null;
   weather.storm.upper.length=0;
  }
  clearInterval(islandTimer);if(view?.wetland?.weather)view.wetland.weather.onGroundStrike=null;pendingGround=null;dropSphere();sea.release();preparation.reset();playing=false;forceDrag=null;view?.controls&&(view.controls.enabled=true);physics?.dispose();physics=null;if(view?.firstPerson)view.controls.enabled=false;fields.read(null);time=0;previewPose=false;$('play').textContent='Play physics';$('physics-status').textContent='Physics is stopped. Authoring poses are preserved.';view?.showForce(null,null);view?.garden?.resetDisturbances?.();view?.animate(0,false);}
 $('play').onclick=()=>{if(!physics)return startPhysics();if(playing)physics.islandClock?.decisions?.sync();resetClock();playing=!playing;$('play').textContent=playing?'Pause physics':'Resume physics';notice(playing?'Physics running.':'Physics paused. You can orbit or probe the scene.');};
 $('physics-reset').onclick=()=>{
  resetPhysics();sea.reset();sand.reset();refresh();sync();
  if(liveBeach&&view.garden){
   notice('Physics reset. The next grab starts physics.');
   return prepareBeach();
  }
 };
 $('nudge').onclick=()=>{if(mode==='asset')$('tool').value='nudge';else worldTool='nudge';attach();notice('Drag on an object while physics runs. Drag direction and length set the applied force.');};
 $('time').oninput=()=>{if(physics){playing=false;$('play').textContent='Play physics';}time=Number($('time').value);$('time-label').textContent=time.toFixed(2)+' s';syncDrive();};
 $('key').onclick=()=>{if(mode!=='asset'||!currentPart().joint)return notice('Attach this part to a joint first.');const t=time,drive=readDrive();begin();recordForceKey(currentPart(),t,drive.force,drive.torque);time=t;changed(false);notice('Recorded force / torque key at '+t.toFixed(2)+' s.');};
 $('delete-key').onclick=()=>{const t=time;begin();currentPart().forceKeys=(currentPart().forceKeys||[]).filter(k=>Math.abs(k.time-t)>.015);time=t;changed(false);};
 $('keys').onchange=()=>{if($('keys').value==='')return;time=Number($('keys').value);playing=false;$('play').textContent='Play physics';syncTimeline();syncDrive();};
 $('duration').onchange=()=>{const value=Number($('duration').value);if(!Number.isFinite(value)||value<.1||value>120)return syncTimeline();if(currentAsset().parts.some(p=>[...p.keys,...(p.forceKeys||[])].some(k=>k.time>value))){notice('Remove later pose / force keys before shortening the duration.');return syncTimeline();}begin();currentAsset().duration=value;changed(false);};
 function readDrive(){const d={force:[],torque:[]};document.querySelectorAll('[data-drive]').forEach(e=>d[e.dataset.drive][Number(e.dataset.driveAxis)]=Math.max(-100000,Math.min(100000,Number(e.value)||0)));return d;}
 function syncDrive(){const d=sampleForces(currentPart().forceKeys,time,currentAsset().duration);document.querySelectorAll('[data-drive]').forEach(e=>e.value=Number(d[e.dataset.drive][Number(e.dataset.driveAxis)].toFixed(2)));}
 function mountRetention(p,anchor){
  const local=new THREE.Vector3(...anchor).applyMatrix4(partMatrix(p.transform,p.pivot).invert());
  return anchorRetention(p,library.materials,local.toArray());
 }
 function syncPhysics(){const p=currentPart(),j=p.joint||jointDefaults();options('physics-part',currentAsset().parts,selectedPart);$('fixed').checked=!!p.physics?.fixed;options('joint-parent',[{id:'none',name:'No joint'},{id:'ground',name:'World anchor'},...currentAsset().parts.filter(x=>x.id!==p.id)],p.joint?.parentId||'none');$('joint-type').value=j.type;$('joint-contacts').checked=!!j.collideWithParent;$('joint-contacts').disabled=!p.joint||j.parentId==='ground';for(const k of ['looseness','stiffness','damping','extensionStiffness','breakForce'])$('joint-'+k).value=j[k]??jointDefaults()[k];document.querySelectorAll('[data-anchor]').forEach(e=>e.value=j.anchor[Number(e.dataset.anchor)]);document.querySelectorAll('[data-joint-axis]').forEach(e=>e.value=j.axis[Number(e.dataset.jointAxis)]);const support=mountRetention(p,j.anchor);$('joint-parent').disabled=support<1e-4&&!p.joint;$('joint-note').textContent=support<1e-4?'This material cannot hold a joint at this anchor.':`Joint retention: ${(support*100).toFixed(1)}%. Elasticity is a passive rest spring; looseness is its free angular range. Shape contacts use a bounded approximation for carved parts.`;syncDrive();}
 $('physics-part').onchange=()=>{selectedPart=$('physics-part').value;sync();};$('fixed').onchange=()=>{begin();currentPart().physics={fixed:$('fixed').checked};changed(false);};
 function editJoint(change){const p=currentPart(),anchor=change.anchor||p.joint?.anchor||jointDefaults().anchor;if(mountRetention(p,anchor)<1e-4){notice('This material cannot hold a joint.');return syncPhysics();}const target=change.parentId||p.joint?.parentId;if(target&&target!=='ground'&&mountRetention(currentAsset().parts.find(x=>x.id===target),anchor)<1e-4){notice('The other part cannot hold a joint with its current material.');return syncPhysics();}const old=p.joint,next={...(p.joint||jointDefaults()),...change};p.joint=next;try{validateLibrary(library);}catch(e){p.joint=old;notice(e.message);syncPhysics();return;}p.joint=old;begin();p.joint=next;changed(false);}
 $('joint-parent').onchange=()=>{if($('joint-parent').value==='none'){begin();currentPart().joint=null;changed(false);}else editJoint({parentId:$('joint-parent').value,anchor:currentPart().joint?.anchor||[...currentPart().pivot]});};
 $('joint-contacts').onchange=()=>editJoint({collideWithParent:$('joint-contacts').checked});
 $('joint-type').onchange=()=>editJoint({type:$('joint-type').value});for(const k of ['looseness','stiffness','damping','extensionStiffness','breakForce'])$('joint-'+k).onchange=()=>editJoint({[k]:Number($('joint-'+k).value)});
 document.querySelectorAll('[data-anchor]').forEach(e=>e.onchange=()=>{const anchor=[...(currentPart().joint?.anchor||[0,0,0])];anchor[Number(e.dataset.anchor)]=Number(e.value);editJoint({anchor});});
 document.querySelectorAll('[data-joint-axis]').forEach(e=>e.onchange=()=>{const axis=[...(currentPart().joint?.axis||[0,0,1])];axis[Number(e.dataset.jointAxis)]=Number(e.value);editJoint({axis});});$('anchor-pivot').onclick=()=>editJoint({anchor:[...currentPart().pivot]});
 $('gravity').onchange=()=>{const g=Number($('gravity').value);if(!Number.isFinite(g)||g<0||g>30){$('gravity').value=9.81;return;}if(physics)physics.world.gravity={x:0,y:-g,z:0};
  else if(liveBeach){preparation.reset();void prepareBeach();}
 };

 function showStampCount(p){
  $('stamp-count').textContent=p.stamps.length+' / '+stampLimit+' stamps on this part';
  if(live)$('remove-stroke').disabled=!p.strokeStarts?.length;
 }
 if(live)$('remove-stroke').onclick=()=>{
  const p=currentPart();
  if(stroke||!p.strokeStarts?.length)return;
  begin();removeLastStroke(p);changed();
  dirty.add(currentAsset().id+':'+p.id);pump();
 };
 let strokeEdited=false,strokeSide=null,guide=null;
 function readBrush(hit,invert){
  let tool=$('tool').value;
  if(invert&&tool!=='paint')tool=tool==='add'?'subtract':'add';
  const r=Number($('radius').value),repeat=strokePattern($),part=currentPart();
  const placement=brushPlacement(hit,part.id,tool,r,Number($('aspect').value),repeat,(point,id)=>view.localPoint(point,id));
  const object=view.groups.get('editor')?.children.find(o=>o.userData.partId===part.id);
  ghost.update(object,$('shape').value,tool,placement);
  return {placement,r,repeat,tool};
 }
 function applyBrush(hit,{placement,r,repeat,tool}){
  if(!placement){lastStroke=null;return;}
  const a=currentAsset(),p=currentPart(),{local,size}=placement;
  const source=hit.partId||'ground';if(source!==strokeSide)lastStroke=null;strokeSide=source;
  for(const pos of strokePoints(lastStroke,local,r,Number($('stroke-spacing').value))){
   const copies=brushCopies(pos,repeat);
   if(p.stamps.length+copies.length>stampLimit){notice('Stamp limit reached on this part.');break;}
   if(!strokeEdited){
    begin();strokeEdited=true;view.controls.enabled=false;
    if(live)(p.strokeStarts??=[]).push(p.stamps.length);
   }
   for(const c of copies)p.stamps.push(stamp($('shape').value,tool,c.point,size,selectedMaterial,Number($('blend').value)));
   if(sound.active){
    const substrate=library.materials.find(m=>m.id===hit.materialId)??currentMaterial();
    const size=r*Math.cbrt(copies.length),mass=(tool==='paint'?.004:.09*size)*size*size*substrate.density;
    sound.report(motionSound(hit.point,tool==='subtract'?substrate:currentMaterial(),substrate,size,mass,.65,'scrape'));
   }
   lastStroke=pos;dirty.add(a.id+':'+p.id);
  }
  if(strokeEdited){showStampCount(p);if(!baking)pump();}
 }
 const cameraPointers=new Set();
 const canvas=$('canvas'),walk=new StudioWalk(view,sound.playerContact);
 const mouse=bindWalkMouse(canvas,walk,{onLocked:attach,onUnlocked:endWalk,controlDrag:live});
 function endWalk(){
  endStroke({type:'pointercancel'});dropSphere();moveKeys.clear();
  walk.exit();mouse.release();$('walk').checked=false;$('crosshair').hidden=true;attach();
 }
 $('walk').onchange=()=>{if($('walk').checked){if(liveBeach&&!physics)void startPhysics();walk.enter();$('crosshair').hidden=false;canvas.focus({preventScroll:true});mouse.request();attach();}else endWalk();};
 $('grab-radius').oninput=()=>{$('grab-radius-label').value=Number($('grab-radius').value).toFixed(2);};
 $('impact').oninput=()=>{$('impact-label').value=$('impact').value;};let owner=null,activePointer=null,lastSplash=null,pendingGround=null;
 let gripCursor=null;
 let handUI;
 if(live){
  const slider=$('grab-radius');slider.min=.08;slider.max=.8;
  // A half sphere of 45 cm radius alone weighs almost 300 kg.
  if(liveBeach){
   slider.step=.001;slider.min=beachHandSizes.at(-1);slider.value=beachHandSizes[2];
   slider.oninput=()=>{$('grab-radius-label').value=Number(slider.value).toFixed(3);};
   slider.oninput();
  }
  handUI=bindGrabGesture(view,{
   toggleFast:()=>{
    if(moveKeys.has('FastTravel'))moveKeys.delete('FastTravel');else moveKeys.add('FastTravel');
    notice(moveKeys.has('FastTravel')?'Fast travel on · 8×':'Fast travel off');
   },
   dual:liveBeach,select:(i,hand)=>{physics?.beachHands?.select(i);gripCursor=hand;},
   enabled:()=>mode==='world'&&!clock.paused,primary:()=>walk.enabled||worldTool==='lift'||worldTool==='stage'&&playing,
   simulation:()=>physics,radius:()=>Number(slider.value),setRadius:r=>{slider.value=r;slider.oninput();},
   acquire:(hand,point)=>groundAction('lift',hand,point),release:()=>{
    if(sound.active&&gripCursor?.mass>0)sound.report(handlingSound('release',gripCursor.point??view.ray(gripCursor,false).at(gripCursor.distance,new THREE.Vector3()),gripCursor.material,gripCursor.contactSize,gripCursor.mass));
    dropSphere(false);
   },
  });
 }
 const activeTool=()=>mode==='asset'?$('tool').value:worldTool;
 canvas.addEventListener('pointerdown',e=>{
  if(activePointer!==null){
   if(owner==='camera'&&e.pointerType==='touch'){cameraPointers.add(e.pointerId);return;}
   e.stopImmediatePropagation();return;
  }
  activePointer=e.pointerId;
  // macOS can deliver Control-click as a secondary press. OrbitControls
  // swaps PAN and ROTATE for modified presses. Resolve once per gesture.
  const control=live&&e.ctrlKey&&e.pointerType!=='touch';
  owner=(clock.paused||control&&e.button===0||e.button===1||e.button===2||activeTool()==='camera')?'camera':'tool';
  if(owner==='camera')cameraPointers.add(e.pointerId);
  const rotate=control&&!e.shiftKey?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE;
  view.controls.mouseButtons.LEFT=owner==='camera'?rotate:null;
  if(live)view.controls.mouseButtons.RIGHT=rotate;
  const orbit=!walk.enabled&&!document.pointerLockElement;
  view.controls.enabled=orbit&&owner==='camera';
  view.gizmo.enabled=orbit&&owner==='tool'&&!!view.gizmo.object;
  if(owner==='tool'&&!view.gizmo.enabled)mouse.captureToolDrag(e.pointerId);
 },true);
 function dropSphere(all=true){
  const hands=physics?.beachHands;
  function dropSelection(){
   if(physics){dropBodies(physics);releaseChunk(physics);}
   physics?.shore?.releaseAnimals();view.garden?.props?.endGrab?.();view.garden?.fauna?.endGrab?.();
   sea.release();hands?.syncAnimals();
  }
  if(all)handUI?.reset();else handUI?.clear();
  if(gripCursor||hands&&physics.sphereGrip)dropSelection();
  if(all&&hands?.parked.sphereGrip){
   hands.swap();try{dropSelection();}finally{hands.swap();}
  }
  gripCursor=null;pendingGround=null;view.showBrush(null,1);
 }
 function updateSphere(){
  if(!gripCursor)return;
  if(mode!=='world'||!live&&worldTool!=='lift'){dropSphere();return;}
  const target=liveBeach&&gripCursor.point?gripCursor.point:view.ray(gripCursor,false).at(gripCursor.distance,new THREE.Vector3());
  if(live){
   if(physics?.sphereGrip){physics.sphereGrip.target.copy(target);moveChunk(physics,target);}
   return;
  }
  view.showBrush({point:target},gripCursor.radius);
  if(sea.held)sea.moveLift(target,physics?.collideDrop??authoredWater.collideDrop);
  if(physics){
   if(physics.sphereGrip)physics.sphereGrip.target.copy(target);
   moveChunk(physics,target);
  }
  view.garden?.props?.moveGrab?.(target);view.garden?.fauna?.moveGrab?.(target);
 }
 canvas.addEventListener('wheel',e=>{
  if(markBrush.pending?.points){
   e.preventDefault();e.stopImmediatePropagation();
   const p=markBrush.pending;
   p.plane.constant-=Math.sign(e.deltaY)*Math.max(.01,p.section.radius);
   markBrush.move(e);return;
  }
  if(!gripCursor)return;
  e.preventDefault();e.stopImmediatePropagation();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
  gripCursor.distance=Math.max(.24,Math.min(180,gripCursor.distance*Math.exp(Math.max(-1,Math.min(1,delta*.0016)))));
  updateSphere();
 },{capture:true,passive:false});
 function groundAction(tool,e,aimPoint=null){
  if(clock.paused){if(aimPoint)dropSphere();return;}
  if(tool==='lift'&&gripCursor){
   if(sound.active&&gripCursor.mass>0){
    const point=view.ray(gripCursor,false).at(gripCursor.distance,new THREE.Vector3());
    sound.report(handlingSound('release',point,gripCursor.material,gripCursor.contactSize,gripCursor.mass));
   }
   dropSphere();return;
  }
  let hit=view.pick(e,{optimized:true,grab:tool==='lift',ignoreFluids:!!aimPoint&&e.ignoreFluids});
  if(aimPoint&&(!hit||hit.point.distanceTo(aimPoint)>e.radius))hit={point:aimPoint};
  if(!hit)return;
  const point=aimPoint??hit.point,force=Number($('impact').value),radius=aimPoint?e.radius:Number($('grab-radius').value);
  const surfaceWater=!!view.sea&&hit.ground&&(!view.garden||hit.pond);
  if(tool==='splash'&&lastSplash?.distanceToSquared(point)<.09)return;
  lastSplash=point;
  const gesture=aimPoint?e:tool==='lift'?{clientX:e.clientX,clientY:e.clientY,radius,distance:Math.max(.24,view.camera.position.distanceTo(point))}:null;
  gripCursor=gesture;
  const run=()=>{
   if(mode!=='world'||!aimPoint&&worldTool!==tool||gesture&&gripCursor!==gesture)return;
   const stimulus=[point.x,point.y,point.z,surfaceWater?'splash':'vibration',.85,6];
   if(!physics?.shore||!physics.islandClock?.decisions?.queueDisturbance?.(stimulus))
    view.garden?.disturbFauna(...stimulus);
   const soundMat=sound.active&&(surfaceWater?view.waterMaterial:library.materials.find(m=>m.id===(hit.bedMaterial||hit.materialId))??view.groundSurface);
   if(tool==='splash'){
    if(hit.bedMaterial)disturbDeposit(physics,physics.matter.beds.get(hit.bedMaterial),point,force);
    else strikeGround(physics,point,force,surfaceWater?sea:physics.sea,surfaceWater?view.waterMaterial:null);
    return;
   }
   if(liveBeach&&aimPoint){
    physics.beachHands??=new BeachHands(physics,view.garden,sea);
    physics.beachHands.select(handUI.index);
   }
   // A precise hit takes one object. A volume grab in open water or on
   // the ground can still scoop independent materials together.
   const focus=liveBeach&&!hit.instanceId&&!!(hit.animal||hit.propGroup&&!hit.propGroup.outcrop);
   let grabbed=(aimPoint?physicalGrip:grabBodies)(physics,point,radius,hit,focus);
   if((!focus||!hit.animal)&&view.garden?.props?.beginGrab?.(point,radius,hit.propGroup,hit.propSlot))grabbed++;
   if((!focus||!hit.propGroup)&&view.garden?.fauna?.beginGrab?.(point,radius,hit.animal))grabbed++;
   physics.beachHands?.syncAnimals();
   if(aimPoint){
    if(!focus&&grabBulkMaterials(physics,view.sea,point,radius))grabbed++;
   }else if(!focus){
    if(hit.bedMaterial&&disturbDeposit(physics,physics.matter.beds.get(hit.bedMaterial),point,null,radius))grabbed++;
    const bed=physics.matter.groundHeight(physics,point.x,point.z);
    if(view.sea){
     const water=sea.height(point.x,point.z),dy=water-point.y;
     if((surfaceWater||Math.abs(dy)<radius)&&(!view.garden||bed<water)){
      sea.lift(point.x,point.z,Math.sqrt(Math.max(.001,radius*radius-dy*dy)));grabbed++;
     }
     if(sea.grabDrops(point,radius))grabbed++;
    }
    if(!hit.bedMaterial&&(!view.sea||view.garden)&&(Math.abs(point.y-bed)<radius||nearVolume(physics,point,radius))&&liftGround(physics,point,radius))grabbed++;
   }
   if(grabbed&&aimPoint){
    const grip=physics.sphereGrip,garden=view.garden;
    const carried=heldMass(physics,sea,garden,view.waterMaterial?.density??1000);
    grip.mass+=Math.max(0,carried-grip.items.reduce((m,i)=>m+i.body.mass(),0));
    physics.shore?.grabAnimals(grip,garden?.fauna?.hand,garden?.fauna?.sim.placedLinks,view.camera.position);
    if(sea.held?.length||garden?.props?.hand?.length||garden?.fauna?.hand?.length){
     grip.carrier={position:point.clone(),velocity:new THREE.Vector3(),
      floor:p=>{
       let floor=-Infinity;
       for(const {st,offset,swing} of garden?.props?.hand??[]){
        if(st.g.cord)continue;
        const wash=physics.shore&&st.swashHeld;
        const bed=st.wood||swing?.dt?garden.props.woodFloor(st,p,offset,physics):
         physics.matter.groundHeight(physics,p.x+offset.x+(wash?.dx??0),p.z+offset.z+(wash?.dz??0))
         -offset.y-(st.g.seat??0)-(wash?.bedRise??0)-(wash?.lift??0);
        floor=Math.max(floor,bed);
       }
       for(const {animal,offset,clearance} of garden?.fauna?.hand??[])
        floor=Math.max(floor,physics.matter.groundHeight(physics,p.x+offset.x,p.z+offset.z)-offset.y+(clearance??(animal.kind?0:animal.height??0)*.45));
       if(sea.held?.length&&!physics.sea)floor=Math.max(floor,physics.matter.groundHeight(physics,p.x,p.z));
       return floor;
      },
      move:(p,v)=>{
       if(sea.held)sea.moveLift(p,physics.collideDrop??authoredWater.collideDrop);
       garden?.props?.moveGrab?.(p);garden?.fauna?.moveGrab?.(p,v);
       for(const {st} of garden?.props?.hand??[]){st.vx=v.x;st.vy=v.y;st.vz=v.z;}
      }};
    }
   }
   if(physics.shore&&aimPoint&&hit.reedSite){
    const stem=physics.sphereGrip?.items.find(i=>i.record?.instance?.id===hit.reedSite.id&&i.record.part.id===hit.partId);
    if(stem)notice('Holding '+hit.assetName+' · '+stem.record.part.name);
   }
   if(view.islandShore&&grabbed&&physics.heldChunk?.material.phase==='granular'){
    const c=physics.heldChunk;
    notice((c.cut.volume*1000).toFixed(1)+' L sand · '+Math.round(c.wet*100)+'% wetness'+(sea.held?.length?' · water':'')+
     (liveBeach&&physics.sphereGrip?.mass*(-physics.world.gravity.y)>physics.sphereGrip?.forceLimit?
      ' · '+Math.round(physics.sphereGrip.mass)+' kg exceeds lift limit · try a smaller radius':''));
   }
   if(grabbed&&soundMat){
    const moisture=physics.heldDeposit?.wet??physics.heldChunk?.wet;
    gesture.material=soundMat.phase==='granular'&&moisture!=null?{...soundMat,moisture}:soundMat;
    gesture.mass=heldMass(physics,sea,view.garden,view.waterMaterial?.density??1000);
    gesture.contactSize=Math.min(radius,Math.cbrt(gesture.mass/soundMat.density));
    sound.report(handlingSound('pickup',point,gesture.material,gesture.contactSize,gesture.mass));
   }
   if(!grabbed){dropSphere(false);notice('No movable material in this sphere. Try a different spot or radius.');}
  };
  if(physics){if(!playing){playing=true;$('play').textContent='Pause physics';}run();}
  else{pendingGround=run;void startPhysics();}
 }
 window.addEventListener('blur',dropSphere);

 canvas.addEventListener('pointerdown',e=>{if(owner==='camera'||e.button!==0||view.dragging)return;const tool=activeTool();
 if(tool==='field'){const hit=view.pick(e);if(hit){e.stopImmediatePropagation();void fields.use(hit);}return;}
 if(mode==='world'&&(tool==='lift'||tool==='splash')){e.stopImmediatePropagation();lastSplash=null;groundAction(tool,e);return;}
 if(tool==='nudge'){const hit=view.pick(e);if(!hit||hit.ground)return;if(!physics||!playing){notice('Press Play physics before nudging.');return;}if(hit.reedSite)physics.stand?.activate(hit.reedSite);let r=hit.chunk||physics.bodies.get(hit.bodyKey)||physics.get(hit.instanceId,hit.partId);if(r?.structure&&!hit.bodyKey)r=structureBody(r,physics.localPoint(r,hit.point));if(!r&&!hit.loose)return notice('No movable material at this point.');e.stopImmediatePropagation();view.controls.enabled=false;const normal=view.camera.getWorldDirection(new THREE.Vector3());forceDrag={throughBlade:!!hit.reedSite,key:hit.chunk?.key||hit.looseKey||r?.key||hit.instanceId+':'+hit.partId,loose:!!hit.loose,localPoint:hit.loose?hit.point.clone():physics.localPoint(r,hit.point),origin:hit.point.clone(),plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,hit.point),force:new THREE.Vector3()};if(hit.mark)forceDrag.hinge=physics.paintedHinges.grab(hit.instanceId+':'+hit.partId,hit.mark.id,hit.point);if(hit.assetId){selectedPart=hit.partId;if(mode==='world'){selectedInstance=hit.instanceId;selectedAsset=hit.assetId;}sync();}return;}if(physics&&tool!=='select'){if(mode==='asset'&&['insert','gaussian','detail','add','subtract','paint'].includes(tool))notice('Reset physics to resume sculpting.');return;}
 if(mode==='asset'&&tool==='insert'){
  e.stopImmediatePropagation();const hit=view.pick(e,{marks:false});
  if(hit&&!hit.ground)assembly.place(hit);else notice('Click the surface of a sculpted part.');
  return;
 }
 if(mode==='asset'&&(tool==='gaussian'||tool==='curve')){
  e.stopImmediatePropagation();view.showBrush(null,1);
  markBrush.start(e,view.pick(e,{marks:false}),currentPart(),library.materials,currentMaterial(),currentAsset().spacing);return;
 }
 if(mode==='asset'&&['sample','detail'].includes(tool)){
  e.stopImmediatePropagation();const hit=view.pick(e);
  if(tool==='sample'){const id=hit?.materialId;if(id){selectedMaterial=id;sync();notice('Sampled '+currentMaterial().name+'.');}return;}
  if(hit?.mark){selectedPart=hit.partId;chooseMark(hit.mark.id);}return;
 }
 if(mode==='asset'&&['add','subtract','paint'].includes(tool)){e.stopImmediatePropagation();view.controls.enabled=false;stroke=true;strokeEdited=false;strokeSide=null;lastStroke=null;
  const hit=view.pick(e,{marks:false});
  guide=$('stroke-mode').value==='smear'&&$('stroke-guide').value==='plane'?strokePlane(hit,view.camera.getWorldDirection(new THREE.Vector3())):null;
  applyBrush(hit,readBrush(hit,e.shiftKey));}else if(['select','stage','translate','rotate','scale'].includes(tool)){
 if(tool!=='select'&&view.gizmo.object){
  view.ray(e);view.gizmo.pointerHover({x:view.pointer.x,y:view.pointer.y,button:e.button});
  if(view.gizmo.axis)return;
 }
 e.stopImmediatePropagation();const hit=view.pick(e);if(hit&&!hit.ground&&hit.assetId&&hit.partId){if(mode==='world'){selectedInstance=hit.instanceId;selectedAsset=hit.assetId;}selectedPart=hit.partId;sync();}else if(mode==='world'&&hit?.ground&&view.garden){view.garden.disturbFauna(hit.point.x,hit.point.y,hit.point.z,hit.pond?'splash':'vibration',hit.pond?1.15:0.95,hit.pond?5.5:4.5);if(hit.pond&&view.sea)view.sea.ripple(hit.point.x,hit.point.z,.045,false,3.5);}}},true);
 canvas.addEventListener('pointermove',e=>{if(owner==='camera'||(activePointer!==null&&e.pointerId!==activePointer))return;
 if(markBrush.pending){markBrush.move(e);return;}
 if(gripCursor){if(!liveBeach||!gripCursor.point){gripCursor.clientX=e.clientX;gripCursor.clientY=e.clientY;}return;}
 if(owner==='tool'&&activeTool()==='splash'&&mode==='world'){groundAction('splash',e);return;}if(forceDrag&&physics){const point=view.ray(e).intersectPlane(forceDrag.plane,new THREE.Vector3());if(point){forceDrag.force.copy(point).sub(forceDrag.origin).multiplyScalar(Math.max(1,Math.min(100000,Number($('force-strength').value)||1))).clampLength(0,100000);if(forceDrag.hinge)forceDrag.hinge.cursorForce?.copy(forceDrag.force);if(!forceDrag.hinge||forceDrag.throughBlade)physics.setDrag(physics.drag?.key??forceDrag.key,forceDrag.localPoint,forceDrag.force,forceDrag.loose);view.showForce(forceDrag.origin,point);notice('Applied force: '+forceDrag.force.length().toFixed(0)+' N');}return;}if(physics)return;const tool=$('tool').value;if(mode==='asset'&&['add','subtract','paint'].includes(tool)){const hit=stroke&&guide?onStrokePlane(guide,view.ray(e)):view.pick(e,{marks:false});const brush=readBrush(hit,e.shiftKey);
  if(stroke&&$('stroke-mode').value==='smear')applyBrush(hit,brush);}else view.showBrush(null,1);});
 const endStroke=e=>{if(owner==='camera'){
  if(e.pointerId==null)cameraPointers.clear();else cameraPointers.delete(e.pointerId);
  if(cameraPointers.size){activePointer=cameraPointers.values().next().value;return;}
  activePointer=e.pointerId??activePointer;
 }
 if(activePointer===null||(e.pointerId!=null&&e.pointerId!==activePointer))return;
 activePointer=null;lastSplash=null;owner=null;if(e.type!=='pointerup'&&view.gizmo.dragging)view.gizmo.pointerUp(null);if(e.type==='pointercancel')dropSphere();
 queueMicrotask(()=>{if(activePointer===null){view.controls.enabled=!walk.enabled;view.gizmo.enabled=!walk.enabled;}});
 if(markBrush.pending){
  if(e.type==='pointerup')markBrush.move(e);
  const stroke=markBrush.pending;
  if(markBrush.finish(e.type==='pointerup',begin)){
   if(sound.active){
    const mark=stroke.marks[0],size=mark.length,m=stroke.material;
    const point=stroke.start.clone().applyMatrix4(stroke.obj.matrixWorld);
    sound.report(motionSound(point,m,stroke.palette.get(stroke.mount.materialId),size,m.density*size**3*mark.width*.012,.55,'scrape'));
   }
   if(stroke.points)markBrush.choose(currentPart(),markBrush.selected);
   changedMarks();view.showBrush(null,1);
  }
  return;
 }
 if(forceDrag){if(forceDrag.hinge&&physics)forceDrag.hinge.until=physics.time+(e.type==='pointerup'?Math.max(0,Math.min(5,Number($('force-duration').value)||0)):0);if(physics&&e.type==='pointerup'&&(!forceDrag.hinge||forceDrag.throughBlade))physics.addPulse(physics.drag?.key??forceDrag.key,forceDrag.localPoint,forceDrag.force,Number($('force-duration').value)||0,forceDrag.loose);physics?.clearDrag();view.showForce(null,null);forceDrag=null;view.controls.enabled=!walk.enabled;}if(!stroke)return;stroke=false;guide=null;lastStroke=null;view.controls.enabled=!walk.enabled;if(strokeEdited){pump();changed(false);}strokeEdited=false;};window.addEventListener('pointerup',endStroke);window.addEventListener('pointercancel',endStroke);canvas.addEventListener('lostpointercapture',endStroke);window.addEventListener('blur',endStroke);canvas.addEventListener('pointerleave',()=>{if(!stroke){view.showBrush(null,1);ghost.visible=false;}});
 const moveKeys=new Set(),flyCodes=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE',...(liveBeach?[]:['ShiftLeft','ShiftRight'])]);
 window.addEventListener('keydown',e=>{
  if(e.code==='KeyP'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName)&&!e.target?.isContentEditable){
   if(!e.repeat)pauseButton.click();
   return;
  }
  if(walk.enabled&&e.code==='Escape'){endWalk();return;}if(walk.enabled&&e.code==='Space'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)){e.preventDefault();moveKeys.add('Space');return;}if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName))return;if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&flyCodes.has(e.code)){moveKeys.add(e.code);return;}if(mode==='world'&&worldTool==='stage'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key==='Escape'){worldTool='select';attach();notice('Finished staging.');return;}if(mode==='asset'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   if(e.key==='Escape'&&$('tool').value==='insert'){setBrush('select');return;}
   if(e.key==='Escape'&&markBrush.pending){markBrush.finish(false);return;}
   if(activePointer===null&&e.code==='KeyV'&&['add','subtract','paint'].includes(activeTool())){const input=$('stroke-mode');input.value=input.value==='stamp'?'smear':'stamp';input.onchange();return;}
   if(activePointer===null&&/^[1-7]$/.test(e.key)){setBrush($('brush-bar').children[Number(e.key)-1].dataset.brush);return;}
   if(e.key==='['||e.key===']'){
    const input=$(activeTool()==='curve'?'curve-radius':activeTool()==='gaussian'?'mark-length':'radius');
    input.value=Math.min(Number(input.max),Math.max(Number(input.min),Number(input.value)*(e.key===']'?1.2:1/1.2)));input.oninput();return;
   }
  }
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='f')$('frame').click();if((e.ctrlKey||e.metaKey)&&e.key==='z'){e.preventDefault();e.shiftKey?$('redo').click():$('undo').click();}});
 window.addEventListener('keyup',e=>{if(flyCodes.has(e.code)||e.code==='Space')moveKeys.delete(e.code);});
 window.addEventListener('blur',()=>moveKeys.clear());
 $('validate').onclick=async()=>{if(baking)return notice('Wait for the current sculpt bake to finish.');$('validate').disabled=true;validating=true;try{if(!baker.gpu)await baker.init();else baker.validation=await baker.gpu.validate();$('validation').textContent=JSON.stringify(baker.validation,null,2);}catch(e){notice(e.message);}finally{$('validate').disabled=false;validating=false;pump();}};
 $('air-temp')&&($('air-temp').addEventListener('change',()=>{if(library.world.climate)updateClimateField('airTemperature',Number($('air-temp').value));}));
 $('air-rh')&&($('air-rh').addEventListener('change',()=>{if(library.world.climate)updateClimateField('relativeHumidity',Number($('air-rh').value)/100);}));
 $('diagnostics').textContent=`Sculpt grid: ${baker.gpu&&!baker.gpu.failed&&$('gpu').checked?baker.backend:($('cpu-shortcuts').checked?'CPU worker · exact allocation-light path':'CPU worker reference')}\nRendering & coastal fields: WebGL 2 Gaussian OIT · 60 FPS cap${view.garden&&params.get('plants')==='shared'?' · shared plant projection requested':''}\nPhysics, material & microclimate fields: CPU Rapier WASM + CPU ecological solver`;
 refresh();sync();
 if(view.garden&&$('transect')){
  view.garden.reeds.transparency.shareProjection=params.get('plants')==='shared';
  const transect=params.get('transect')??(liveBeach?'swash':null),select=$('transect');
  const requested=liveBeach?nightId(transect==='jelly-gel'?'wrack-gel':transect):transect;
  select.value=Array.from(select.options).some(o=>o.value===requested)?requested:(test.initialTransect??'wildlife');
  select.onchange();
 }else frameWorldTest();
 // Don't expose an unbound panel while the library and beach are loading.
 const aside=document.querySelector('#asset-studio aside');
 if(liveBeach)aside.insertAdjacentHTML('afterbegin',performanceControls);
 const performanceOptions=liveBeach?bindPerformance($,view,params,()=>physics):null;
 if(live)collapseControls(aside);
 if(observationAir)observation.framePhotometeor(view,observationId,observationAir);
 if(waveStudy)waveStudy.frameWaveStudy(view,library.world.climate,studyId==='wave-control');
 if(skyStudy)frameObservation(view,walk,skyStudy);
 const updateSky=view.upperSky?skyControls(view,walk,$,notice,skyStudy,seed):null;
 notice(loaded.message);boot.mark('Preparing isolated studio sculpt backend');if(cpuOnly){$('gpu').checked=false;$('gpu').disabled=true;}else await baker.init();$('validation').textContent=JSON.stringify(baker.validation,null,2);ensureVisible();
 let lastDraw=0,rateAt=performance.now(),frames=0;
 const pauseButton=$('full-pause');
 pauseButton.onclick=()=>{
  physics?.islandClock?.decisions?.sync();
  const paused=clock.toggle(performance.now());
  resetClock();
  pauseButton.textContent=paused?'Resume all':'Pause all';
  pauseButton.setAttribute('aria-pressed',String(paused));
  $('play').disabled=paused;
  sound.paused=paused;
  if(paused)sound.visibility();
  else void enableSound();
  simulationTotal=frames=0;
  rateAt=performance.now();
  notice(paused?'All paused · P to resume':'Full pause off');
 };
 function syncSeaDatum(c,wSim){
  const tide=gulfTideState(c,0,wind(),stationPressure(c,wSim));
  sea.seaLevel=coastalDatum(tide);
  if(liveBeach&&sand.landscape)sand.landscape.waterDatum=sea.seaLevel;
  sea.tideRate=tide.tideRateMPerHr;
  if(physics?.pondSea)physics.pondSea.tideRate=sea.tideRate;
  const history=library.world.barrierRunup;
  if(history && !clock.paused){
   const record=stormRecord(history,tide.effectiveDatumM,tide.waveRunupM);
   if(record>history){
    library.world.barrierRunup=record;
    for(const land of new Set([sand.landscape,view.garden?.land,physics?.sand?.landscape]))land?.setBarrierRunup(record);
    if(view.wetland){
     view.wetland.uniforms.barrierRunup.value=record;
     if(liveBeach)view.islandShore.refreshStormRoots(view.wetland.reeds);
     else view.wetland.reeds.clear();
     view.wetland.props.tiles.clear();view.sandView.setLandscape(sand.landscape);
    }
    physics?.stand?.tiles.clear();
   }
  }
  if(physics?.pondSea)physics.pondSea.seaLevel=sea.seaLevel;
  if(view.wetland)view.wetland.uniforms.coastalClimateA.value.x=sea.seaLevel;
  return sea.seaLevel;
 }
 function stepEcoCycle(dt,now){
  if(mode!=='world'||!library.world.climate)return;
  const c=library.world.climate;
  const wSim=view.wetland?.weather??null;
  const cycleActive=ecoCycleMode!=='manual';
  const weatherActive=weatherMode!=='steady'&&!!wSim;
  if(wSim?.storm&&!weatherActive&&(wSim.bolts.length||wSim.storm.upper.length||wSim.pendingThunder.length||wSim.surfaceWetness>.001||wSim.storm.charge>.001||(liveBeach&&wSim.needsWaterStep(c)))){
   wSim.step(dt,c,wind(),1);
  }
  if(!cycleActive&&!weatherActive){
   if(view.garden)syncSeaDatum(c,wSim);
   return;
  }

  if(cycleActive){
   const dHours=ecoCycleMode==='realtime'?(dt/3600):ecoCycleMode==='diurnal'?(dt*(24/360)):(dt*0.4);
   const dDays=ecoCycleMode==='seasonal'?(dt*(365/90)):(dHours/24);
   // Use the continuous sky clock even in the accelerated season preview.
   // Seasonal preview accelerates the orbit separately from Earth's spin
   // so a year in 90 seconds does not flash four sunrises per second.
   c.lunarHours=lunarClockHours(c)+24*dDays;
   if(ecoCycleMode==='seasonal')c.spinOffset=((c.spinOffset??0)+dHours-24*dDays)%24;
   const nextHour=((c.solarHour+dHours)%24+24)%24;
   if(view.wetland){
    view.wetland.calendarHours=(view.wetland.calendarHours??0)+24*dDays;
    view.wetland.duneEndHour=nextHour-(ecoCycleMode==='seasonal'?c.spinOffset:0);
   }
   ecoDayCarry+=dDays;
   const wholeDays=ecoCycleMode==='seasonal'?Math.floor(ecoDayCarry):Math.floor((c.solarHour+dHours)/24);
   ecoDayCarry=ecoCycleMode==='seasonal'?ecoDayCarry-wholeDays:0;
   const nextDay=((c.dayOfYear-1+wholeDays)%365+365)%365+1;
   const seas=seasonalRegime(nextDay);
   const diurnalT=-2.2*Math.cos(((nextHour-2.5)/24)*Math.PI*2);
   c.solarHour=nextHour;
   c.dayOfYear=nextDay;
   c.airTemperature=Math.max(4,Math.min(37,seas.meanAirTempC+diurnalT));
  }

  if(weatherActive){
   const wScale=ecoCycleMode==='diurnal'?240:ecoCycleMode==='seasonal'?1440:ecoCycleMode==='realtime'?1:24;
   const baseAnchor=cycleActive
    ? {...c,airTemperature:Math.max(4,Math.min(37,seasonalRegime(c.dayOfYear).meanAirTempC-2.2*Math.cos(((c.solarHour-2.5)/24)*Math.PI*2)))}
    : {...(baseClimateSnap??c),solarHour:c.solarHour,dayOfYear:c.dayOfYear};
   wSim.step(dt,baseAnchor,baseWindSnap??wind(),wScale);
   c.cloudCover=wSim.cloudCover;
   c.relativeHumidity=wSim.targetRH;
   c.airTemperature=Math.max(4,Math.min(38,baseAnchor.airTemperature+wSim.tempDeltaC));
   c.prevailingWindSpeed=wSim.windSpeed;
   c.prevailingWindHeading=wSim.windHeading;
   library.world.wind={speed:wSim.windSpeed,heading:wSim.windHeading,turbulence:wSim.windTurbulence};
   if(physics)physics.wind=library.world.wind;
   if(physics?.materialWorld){
    physics.materialWorld.air.temperature=273.15+c.airTemperature;
    physics.materialWorld.air.humidity=c.relativeHumidity;
   }
   const spdDiff=Math.abs(wSim.windSpeed-lastSeaWindSpd);
   const hdgDiff=Math.abs(((wSim.windHeading-lastSeaWindHdg+540)%360)-180);
   const turbDiff=Math.abs(wSim.windTurbulence-lastSeaWindTurb);
   if((now-lastSeaWindMs>=250)&&(spdDiff>=0.35||hdgDiff>=3.0||turbDiff>=0.08)){
    lastSeaWindMs=now;
    lastSeaWindSpd=wSim.windSpeed;
    lastSeaWindHdg=wSim.windHeading;
    lastSeaWindTurb=wSim.windTurbulence;
    sea.setWind(wSim.windSpeed,wSim.windHeading,wSim.windTurbulence);
    for(const k of ['speed','heading','turbulence']){
     const v=library.world.wind[k]??0;
     $('wind-'+k).value=v;
     $('wind-'+k+'-label').value=k==='heading'?Math.round(v):Number(v).toFixed(1);
    }
   }
  }

  const liveSea=syncSeaDatum(c,wSim);
  if(now-lastAtmSyncMs>=100){
   lastAtmSyncMs=now;
   sand.landscape?.setClimate(c,view.groundSurface);
   const atm=view.applyClimate(c,view.groundSurface,wSim);
   if(view.wetland)view.wetland.uniforms.coastalClimateA.value.x=liveSea;
   syncClimateUI(atm);
  }
 }
 // Run the island clock independently of presentation. Limit recovery after a
 // stall and leave the other studio tests on their original preview clock.
 function resetClock(){
  turns?.cancel();
  clock.islandAt=performance.now();
  if(liveBeach&&physics?.islandClock)physics.islandClock.reserve=0;
 }
 document.addEventListener('visibilitychange',resetClock);
 function stepIsland(){
  if(turns?.remaining)return;
  const wall=clock.island(performance.now());
  if(wall)runIsland(wall);
 }
 function runIsland(wall){
  if(squidSeek||disposed||stop||document.hidden||clock.paused||!playing||!physics?.islandClock){
   turns?.cancel();return;
  }
  try{
   physics.motorEnabled=$('motors').checked;
   // A change in preference applies to the next admission. Finish any
   // already admitted work even if the checkbox changed between slices.
   const split=liveBeach&&physics.islandClock.decisions?.splitUpdates;
   if(split&&!turns&&typeof MessageChannel==='function')turns=new BeachTurns(()=>runIsland(0));
   simulationTotal+=advanceIsland(physics,view,library.world.wind,wall,split||turns?.remaining?turns:null);
  }catch(e){turns?.cancel();playing=false;notice(e.message);}
 }
 const beachPresentation=new BeachPresentation();
 const drawQueue=live?new DrawQueue(view.renderer.getContext()):null;
 let lastPulse=-1,lastTurn=0;
 function tick(now){if(disposed||stop)return;frame=requestAnimationFrame(tick);if(squidSeek||now-lastDraw<1000/60-.3)return;const decisions=physics?.islandClock?.decisions;
 const running=playing&&!clock.paused&&physics?.islandClock;
 // Splitting a recovery interval mustn't multiply expensive draws. If
 // another interval already started, still show the last completed one.
 if(running&&turns?.remaining&&lastTurn===turns.completed)return;
 if(!beachPresentation.due(now,running&&decisions?.worker?decisions.pacing.presentationHz:60))return;
 if(turns)lastTurn=turns.completed;
 // Keep one draw in flight when the editor and a large sculpt compete
 // for the GPU. Leave physics and camera updates on their usual clocks.
 const limitDraws=running||(live&&mode==='asset'&&!physics&&currentPart().stamps.length>LIMITS.stamps);
 const canDraw=!limitDraws||!drawQueue||drawQueue.ready();
 if(physics?.islandClock)physics.islandClock.surveyPaused=!playing;
 lastDraw=now;if(canDraw)view.beachDetail?.sample(now);const dt=clock.frame(now);
 if(!clock.paused)stepEcoCycle(dt,now);
 lightning?.update();
 updateSky?.(now);
 fireStudy?.update(physics);
 if(walk.enabled){if(!clock.paused)walk.step(dt,moveKeys);}
 else if(moveKeys.size&&!view.dragging)view.stepFly(dt,moveKeys,mode==='world'?view.garden?.land:null);
 if(live&&walk.enabled)$('crosshair').hidden=!!handUI?.active;
 if(handUI?.any&&(clock.paused||mode!=='world'))dropSphere();
 if(handUI?.any||liveBeach)handUI.draw();
 if(!clock.paused){
 if(test.poolJets&&view.sea&&(!physics||playing)){
  const pulse=Math.floor(sea.time/.43);
  if(pulse!==lastPulse){
   lastPulse=pulse;
   const gain=Number($('ripple').value);
   const [x,z]=test.poolJets[pulse%test.poolJets.length];
   if(gain>0)sea.ripple(x,z,.034*gain,false,2.4);
  }
 }
 if(gripCursor)updateSphere();
 // Continue weather, walking and hand input even when a frame is still in flight.
 if(!canDraw)return;
 if(physics){physics.motorEnabled=$('motors').checked;try{if(playing&&!physics.islandClock)simulationTotal+=physics.advance(dt);view.applyPhysics(physics);}catch(e){playing=false;notice(e.message);}$('physics-status').textContent=`CPU · Rapier WASM · ${view.garden?(view.garden.reeds.canopy?'canopy worker · ':'local canopy · '):''}${physics.islandClock?(physics.islandClock.decisions?.worker?'CPU worker · decisions and food · ':physics.islandClock.wildlife?physics.islandClock.wildlife.backend+' (wildlife hearing, schools and poses) · ':physics.islandClock.perception?'Rust/WASM wildlife · ':'JS wildlife · '):''}${physics.bodies.size} bodies / ${physics.matter.count} loose parcels / ${physics.joints.length} body joints (${physics.broken} broken) / ${physics.structures.reduce((n,s)=>n+s.brokenBonds,0)} broken bonds / ${physics.structures.reduce((n,s)=>n+Math.max(0,s.bodies.size-1),0)} separated pieces / ${physics.colliderCount} colliders · ${physics.paintedHinges.count} painted hinges${physics.stand?.windWorld?' · wind samples ('+(physics.stand.windRunner?.active?'CPU worker':'CPU local')+'): '+physics.stand.windWorld.joints.length+' joints ('+physics.stand.windWorld.broken+' broken)':''}${physics.matter.meltedMass?' · '+physics.matter.meltedMass.toFixed(2)+' kg melted':''}\n${physics.time.toFixed(2)} s simulated · ${physics.lastStepMs.toFixed(2)} ms last step\nCarved proxy spacing ≤ ${physics.maxProxySpacing.toFixed(3)} m`;if(playing){time=physics.time%currentAsset().duration;$('time').value=time;$('time-label').textContent=time.toFixed(2)+' s';}}else {view.animate(0,false);if(view.sea){authoredWater.advance(sea);sea.advance(dt,authoredWater.collideDrop,sound.active?sound.authoredDrop:undefined);}if(view.sand){sandTime+=dt;view.sand.advance(dt,windAt(wind(),sandTime),view.groundSurface)};}
 }
 try{view.draw();if(limitDraws)drawQueue?.submitted();}catch(e){stop=true;cancelAnimationFrame(frame);notice(e.message);return;}hover.update(now,playing||view.sea||view.sand);if(sound.active){try{sound.update(now,wind(),physics,!physics||playing);}catch(error){stopSound('Sound paused · '+error.message);}}frames++;
 // The animation timestamp can precede already completed solver ticks.
 const sampledAt=liveBeach?performance.now():now;
 if(sampledAt-rateAt>1000){performanceOptions?.read();fields.read(physics);$('comparison').textContent=physics&&test.readout?test.readout(physics):'';if(library.world.climate)syncClimateUI();$('rates').textContent=`${(frames*1000/(sampledAt-rateAt)).toFixed(1)} FPS · ${mode==='asset'?'Asset editor':'World preview'} · ${clock.paused?'All paused':Math.min(1,simulationTotal*1000/(sampledAt-rateAt)).toFixed(2)+'× physics'} · ${view.gaussianCount} surface splats · ${view.paintView.batches.reduce((n,b)=>n+b.rows.length,0)} painted details · ${view.implicitCount} implicit parts${baking?' · rebuilding surface':''}`;frames=0;simulationTotal=0;rateAt=sampledAt;}}
 window.addEventListener('pagehide',()=>{disposed=true;turns?.dispose();drawQueue?.clear();preparation.reset();clearInterval(islandTimer);document.removeEventListener('visibilitychange',resetClock);cancelAnimationFrame(frame);clearTimeout(saveTimer);mouse.dispose();hover.dispose();ghost.dispose();physics?.islandClock?.decisions?.discard();physics?.dispose();baker.dispose();view.dispose();},{once:true});
 if(liveBeach&&view.garden){
  // Populate the visible habitat and compile its initial programs before
  // taking the wildlife snapshot. No physics time is charged for loading.
  boot.mark('Drawing the beach and loading nearby habitat');
  view.animate(0,false);
  view.draw();
  boot.mark('Preparing beach collision shapes, wind and wildlife');
  await prepareBeach();
  if(disposed)return;
  clock.frameAt=clock.islandAt=rateAt=performance.now();
 }
 frame=requestAnimationFrame(tick);boot.finish();
 // Diagnostics are read-only; numerical oracle is also available from the UI.
 window.__assetStudio={get diagnostics(){return {test:test.id,fire:physics?.materialWorld?.fire?.snapshot()??null,mode,paused:clock.paused,visualSeconds:clock.visualSeconds,wildlifeCompute:physics?.islandClock?.decisions?{backend:physics.islandClock.decisions.worker?'CPU decision worker':'local JS',reason:physics.islandClock.decisions.reason,...physics.islandClock.decisions.stats,pending:physics.islandClock.decisions.pending.length}:physics?.islandClock?.wildlife?{backend:physics.islandClock.wildlife.backend,validated:physics.islandClock.wildlife.validation,reason:physics.islandClock.wildlife.reason,...physics.islandClock.wildlife.stats}:null,animalTime:view.garden?.fauna.sim.time,soundsPlayed:{...sound.heard},assets:library.assets.length,materials:library.materials.length,placements:library.world.instances.length,implicit:view.implicitCount,water:!!view.sea,waterTime:view.sea?.time,drops:view.sea?.drops.length,wind:wind(),camera:view.camera.position.toArray(),baking,backend:baker.backend,validation:baker.validation,graphicsLost:!!view.failed,splats:[...view.surfaces.values()].reduce((n,s)=>n+s.positions.length/3,0),bakeMs,physics:physics?.diagnostics()||null,physicsBuilding:preparation.building,physicsPrepared:preparation.ready,weather:view.garden?.weather?.snapshot()??null,ecology:view.garden?.ecology?.snapshot()??null,fauna:view.garden?.fauna?{active:view.garden.fauna.activeAgentCount,total:view.garden.fauna.agents.length,placed:view.garden.fauna.sim.placedLinks.length,stimuli:view.garden.fauna.sim.stimuli.activeCount,ellipsoids:view.garden.fauna.geometry.instanceCount,byGuild:view.garden.fauna.activeCountsByGuild(),sampleStates:view.garden.fauna.agents.filter(a=>a.speciesId==='ghost-crab'||a.speciesId==='baitfish'||a.speciesId==='fiddler-crab').slice(0,12).map(a=>({id:a.id,speciesId:a.speciesId,state:a.state,alertStage:a.alertStage,fear:+((a.fear||0).toFixed(2)),hunger:+((a.hunger||0).toFixed(2)),speed:+((a.speed||0).toFixed(2)),support:a.crabRig?.supportCount}))}:null};}};
}
