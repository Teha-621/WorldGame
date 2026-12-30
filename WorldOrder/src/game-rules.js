const MAX_GREAT_POWERS = 8;

export const VICTORY_PATHS = Object.freeze([
  { id: 'ascendancy', name: 'Ascendancy', description: 'Finish the mission ranked first by economic growth and rank gains.' },
  { id: 'dominance', name: 'Dominance', description: 'Subjugate every rival great power before the mission ends.' }
]);

function missionEndDate(startDate, years) {
  const [year, month, day] = startDate.split('-').map(Number);
  const finalDay = new Date(Date.UTC(year + years, month, 0)).getUTCDate();
  return `${String(year + years).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(day, finalDay)).padStart(2, '0')}`;
}

export function createMission(world, playerCountryId, durationYears = 25, victoryPath = 'ascendancy') {
  if (!world?.countries?.[playerCountryId]) throw new Error('Choose a valid player country');
  if (!Number.isInteger(durationYears) || durationYears < 5 || durationYears > 100) throw new RangeError('Mission length must be 5–100 years');
  if (!VICTORY_PATHS.some((path) => path.id === victoryPath)) throw new TypeError('Choose a valid victory path');
  const mission = {
    playerCountryId, startDate: world.clock.date, endDate: missionEndDate(world.clock.date, durationYears), durationYears, victoryPath,
    status: 'active', result: null, startMetrics: {}, rivalGreatPowerIds: [],
    subjugatedCountryIds: [], lastStanding: null, completedDate: null
  };
  world.mission = mission;
  captureMissionBaseline(world);
  return mission;
}

export function captureMissionBaseline(world) {
  const mission = world?.mission;
  if (!mission || mission.status !== 'active') return mission;
  const metrics = Object.fromEntries(Object.values(world.countries).map((country) => [country.id, {
    gdp: Number.isFinite(country.economy.gdp) ? country.economy.gdp : null,
    gdpPerCapita: Number.isFinite(country.economy.gdpPerCapita) ? country.economy.gdpPerCapita : null,
    stability: Number.isFinite(country.government.stability) ? country.government.stability : 50
  }]));
  Object.values(world.countries)
    .filter((country) => Number.isFinite(country.economy.gdp) && country.economy.gdp > 0)
    .sort((a, b) => b.economy.gdp - a.economy.gdp)
    .forEach((country, index) => { metrics[country.id].rank = index + 1; });
  const majorPowers = Object.values(world.countries)
    .filter((country) => country.id !== mission.playerCountryId && Number.isFinite(country.economy.gdp))
    .sort((a, b) => b.economy.gdp - a.economy.gdp)
    .slice(0, MAX_GREAT_POWERS)
    .map((country) => country.id);
  mission.startMetrics = metrics;
  mission.rivalGreatPowerIds = majorPowers;
  return mission;
}

export function getAscendancyStandings(world) {
  const mission = world?.mission;
  if (!mission) return [];
  const currentRanks = Object.values(world.countries)
    .filter((country) => Number.isFinite(country.economy.gdp) && country.economy.gdp > 0)
    .sort((a, b) => b.economy.gdp - a.economy.gdp)
    .map((country, index) => [country.id, index + 1]);
  const rankById = new Map(currentRanks);
  return Object.values(world.countries).map((country) => {
    const baseline = mission.startMetrics?.[country.id] || {};
    const startRank = Number.isInteger(baseline.rank) ? baseline.rank : null;
    const currentRank = rankById.get(country.id) || null;
    const percentGrowth = Number.isFinite(baseline.gdp) && baseline.gdp > 0 && Number.isFinite(country.economy.gdp)
      ? (country.economy.gdp / baseline.gdp - 1) * 100 : 0;
    const rankGain = startRank && currentRank ? startRank - currentRank : 0;
    const stability = Number.isFinite(country.government.stability) ? country.government.stability : 50;
    const score = percentGrowth + rankGain * 2 + (stability - 50) * 0.05;
    return { countryId: country.id, name: country.identity.name, score, percentGrowth, startRank, currentRank, rankGain };
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function advanceMission(world, currentDate) {
  const mission = world?.mission;
  if (!mission || mission.status !== 'active') return null;
  const dominanceComplete = mission.rivalGreatPowerIds.length > 0 && mission.rivalGreatPowerIds.every((id) => mission.subjugatedCountryIds.includes(id));
  let standings = null;
  if (dominanceComplete || currentDate >= mission.endDate) {
    standings = getAscendancyStandings(world);
    mission.lastStanding = standings.slice(0, 10);
  }
  if (mission.victoryPath === 'dominance' && dominanceComplete) {
    mission.status = 'won';
    mission.result = 'Dominance achieved: every rival great power has been subjugated.';
    mission.completedDate = currentDate;
  } else if (currentDate >= mission.endDate) {
    const playerRank = standings.findIndex((entry) => entry.countryId === mission.playerCountryId) + 1;
    mission.status = mission.victoryPath === 'ascendancy' && playerRank === 1 ? 'won' : 'lost';
    mission.result = mission.status === 'won'
      ? 'Mission complete: your country finished first in Ascendancy.'
      : `Mission complete: your final Ascendancy rank was ${playerRank || 'unranked'}.`;
    mission.completedDate = currentDate;
  }
  if (mission.status !== 'active') world.clock.paused = true;
  return { mission, standings };
}

export function addSubjugatedCountry(world, countryId) {
  const mission = world?.mission;
  if (!mission || !mission.rivalGreatPowerIds.includes(countryId)) return false;
  if (!mission.subjugatedCountryIds.includes(countryId)) mission.subjugatedCountryIds.push(countryId);
  return true;
}
