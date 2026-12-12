import {DEFAULT_COASTAL_CLIMATE,solarGeometry,seasonalRegime} from './coastal-climate.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// All guilds experience the same solar angle, season and exposure in a tick.
export function activityClimate(climate,wind,weather){
  const c = {...DEFAULT_COASTAL_CLIMATE, ...(climate || {})};
  const wSpeed = wind?.speed ?? c.prevailingWindSpeed ?? 6.8;
  const hour = c.solarHour ?? 9.8;
  const cloud = weather?.cloudCover ?? c.cloudCover ?? 0.15;
  const rain = clamp(weather?.rainIntensity ?? 0, 0, 1);
  const rainInsectGate = 1 / (1 + Math.pow(rain / 0.35, 2.4));
  const rainAvianGate = 1 / (1 + Math.pow(rain / 0.55, 2.0));
  const sol = solarGeometry(c);
  const season = seasonalRegime(c.dayOfYear, c.airTemperature);
  const dawn = Math.exp(-0.5 * ((hour - 6.3) / 1.8) ** 2);
  const dusk = Math.exp(-0.5 * ((hour - 18.8) / 1.9) ** 2);
  const crepuscular = clamp(0.28 + 0.85 * Math.max(dawn, dusk) + 0.22 * cloud, 0.22, 1.0);
  const middayPeak = Math.exp(-0.5 * ((hour - 12.2) / 4.2) ** 2);
  const nightCool = clamp(1.0 - 0.66 * Math.exp(-0.5 * ((hour - 13.0) / 3.3) ** 2) + 0.22 * cloud, 0.24, 1.0);
  const winterEcto = 1 - 0.55 * season.winterDormancy;

  return {wSpeed,rain,rainInsectGate,rainAvianGate,crepuscular,middayPeak,nightCool,winterEcto,season,sol,c};
}

export function guildActivity(guild,forcing){
  const {wSpeed,rain,rainInsectGate,rainAvianGate,crepuscular,middayPeak,nightCool,winterEcto,season,sol,c}=forcing;
  switch (guild) {
   case 'sandGnats': {
    // Culicoides spp. ~2.5 m/s active flight threshold, amplified behind foredune lee shelter (~0.38x open wind)
    const shelteredWind = wSpeed * 0.38;
    const windGate = 1 / (1 + Math.pow(shelteredWind / 2.5, 3.0));
    const rhGate = clamp(0.45 + 0.70 * (c.relativeHumidity ?? 0.72), 0.35, 1.1);
    return clamp(crepuscular * windGate * rainInsectGate * rhGate * (0.45 + 0.55 * winterEcto), 0.06, 1.0);
   }
   case 'kelpFlies': {
    const boundaryGate = 1 / (1 + Math.pow(wSpeed / 9.2, 2.4));
    return clamp((0.35 + 0.65 * clamp(sol.elevationDeg / 35 + 0.35, 0.2, 1.0)) * boundaryGate * rainInsectGate * (0.55 + 0.45 * winterEcto), 0.10, 1.0);
   }
   case 'dragonlets': {
    const warmAir = clamp(sol.globalWm2 / 550, 0.18, 1.0);
    const windGate = 1 / (1 + Math.pow(wSpeed / 10.5, 2.2));
    return clamp(warmAir * windGate * rainInsectGate * (0.40 + 0.60 * winterEcto), 0.10, 1.0);
   }
   case 'ghostCrabs':
    return clamp(nightCool * (0.42 + 0.58 * clamp((c.airTemperature - 14) / 13, 0.2, 1.0)) * (1 - 0.45 * rain), 0.18, 1.0);
   case 'beachHoppers':
    return clamp((0.22 + 0.78 * nightCool) * (0.55 + 0.45 * winterEcto), 0.20, 1.0);
   case 'fiddlerCrabs':
    return clamp((0.22 + 0.78 * middayPeak) * clamp((c.airTemperature - 13) / 14, 0.25, 1.0) * (1 - 0.55 * rain), 0.16, 1.0);
   case 'hermitCrabs':
    return clamp(0.40 + 0.60 * clamp(sol.elevationDeg / 28 + 0.45, 0.2, 1.0) / (1 + Math.pow(wSpeed / 13, 2.2)), 0.28, 1.0);
   case 'tigerBeetles': case 'racerunners': {
    const beetle=guild==='tigerBeetles';
    const warmSun = clamp(sol.globalWm2 / (beetle?380:520), 0.08, 1.0) * clamp((c.airTemperature - (beetle?13:16)) / 13, 0.14, 1.15);
    const windGate = 1 / (1 + Math.pow(wSpeed / 12.5, 2.4));
    return clamp(warmSun * windGate * rainInsectGate * (0.45 + 0.55 * winterEcto), 0.06, 1.0);
   }
   case 'seagrassShrimp':
    return clamp((0.60 + 0.40 * nightCool) * clamp((season.waterTempC - 12) / 16, 0.35, 1.0), 0.38, 1.0);
   case 'moleCrabs':
    return clamp(0.72 + 0.28 * clamp(wSpeed / 9, 0, 1), 0.65, 1.0);
   case 'swimmingCrabs':
   case 'baitfish':
   case 'redDrum': case 'spottedSeatrout': case 'southernFlounder':
   case 'surfFish':
   case 'pinfish': case 'sheepsheadMinnows': case 'reefSwaleFish':
   case 'bayScallops': case 'coquinaClams': case 'marshPeriwinkles':
   case 'rays':
   case 'coastalSharks':
    return clamp(0.62 + 0.38 * clamp((season.waterTempC - 13) / 16, 0, 1), 0.45, 1.0);
   case 'shorebirds':
   case 'laughingGulls': case 'royalTerns': case 'seabirds': {
    const day = clamp(sol.elevationDeg / 25 + 0.35, 0.2, 1.0);
    const gale = 1 / (1 + Math.pow(wSpeed / 14.5, 2.2));
    return clamp((0.28 + 0.72 * day) * gale * rainAvianGate, 0.16, 1.0);
   }
   default:
    return 1.0;
  }
 }
