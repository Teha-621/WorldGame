import { isValidDate, addMonthsToDate, formatDateForDisplay } from './clock.js?v=13';

export const ELECTION_CYCLES = {
  PRESIDENTIAL: 'presidential',
  PARLIAMENTARY: 'parliamentary',
  REFERENDUM: 'referendum'
};

export const PARTY_TYPES = {
  LIBERAL: 'liberal',
  CONSERVATIVE: 'conservative',
  PROGRESSIVE: 'progressive',
  NATIONALIST: 'nationalist',
  LABOR: 'labor',
  GREEN: 'green',
  POPULAR: 'popular',
  SOCIAL: 'social'
};

export const VOTE_ALGORITHMS = {
  FIRST_PAST_THE_POST: 'first-past-the-post',
  PROPORTIONAL: 'proportional',
  MIXED: 'mixed'
};

let electionIdCounter = 0;

export function createElection(country, type, isScheduled = true) {
  const election = {
    id: `election-${++electionIdCounter}`,
    type: ELECTION_CYCLES.PRESIDENTIAL,
    year: country.government.electionCycleYears || (country.government.lastElectionYear || 2021) + 4,
    month: 11, // November
    status: 'planning',
    turnoutFactors: [],
    candidates: [],
    results: null
  };

  processElection(election, country);
  return election;
}

function processElection(election, country) {
  const stability = country.government.stability ?? 50;
  const approval = country.government.approval ?? 50;
  const turnout = 45 + Math.random() * 35 + (stability - 50) * 0.2 + (approval - 50) * 0.3;
  const turnoutPercent = Math.max(20, Math.min(95, turnout));

  // Calculate party support based on current government type and stability
  let parties = [];

  if (country.government.type === 'democracy' || country.government.type === 'parliamentary') {
    // Democratic parties
    const incumbentAdvantage = election.state === 'running' ? (stability > 50 ? 8 : -5) : 0;

    parties = [
      {
        id: 'incumbent',
        name: country.government.rulingParty || 'Incumbent Party',
        ideology: PARTY_TYPES.LIBERAL,
        support: approval / 100 + 0.15 + (incumbentAdvantage / 100),
        seats: 0
      },
      {
        id: 'opposition',
        name: 'Opposition Coalition',
        ideology: PARTY_TYPES.CONSERVATIVE,
        support: (100 - approval) / 100 + 0.10 - (incumbentAdvantage / 100),
        seats: 0
      },
      {
        id: 'populist',
        name: "People's Movement",
        ideology: PARTY_TYPES.POPULAR,
        support: 0.15 + (stability < 40 ? 0.1 : 0),
        seats: 0
      },
      {
        id: 'green',
        name: 'Green Alliance',
        ideology: PARTY_TYPES.GREEN,
        support: 0.12 + (country.environment.trend > 0.5 ? 0.1 : 0),
        seats: 0
      }
    ];
  } else {
    // Non-democratic - fewer parties, higher incumbency advantage
    parties = [
      {
        id: 'ruling',
        name: 'Ruling Party',
        ideology: country.government.type === 'authoritarian' ? PARTY_TYPES.NATIONALIST : PARTY_TYPES.LIBERAL,
        support: 0.55 + (stability / 100 - 0.5) * 0.2,
        seats: 0
      },
      {
        id: 'opposition',
        name: 'Opposition',
        ideology: PARTY_TYPES.CONSERVATIVE,
        support: 0.25 - (stability / 100 - 0.5) * 0.2,
        seats: 0
      },
      {
        id: 'other',
        name: 'Minor Parties',
        ideology: PARTY_TYPES.LIBERAL,
        support: 0.20,
        seats: 0
      }
    ];
  }

  // Normalize supports
  const totalSupport = parties.reduce((sum, p) => sum + Math.max(0, p.support), 0);
  if (totalSupport > 0) {
    parties.forEach(p => p.support = Math.max(0, p.support) / totalSupport);
  }

  // Calculate seats (simplified proportional representation)
  const parliamentSize = country.government.type === 'democracy' || country.government.type === 'parliamentary' ? 300 : 150;
  parties.forEach(p => {
    p.seats = Math.max(0, Math.round(p.support * parliamentSize));
  });

  // Ensure at least one seat for winning party
  const totalSeats = parties.reduce((sum, p) => sum + p.seats, 0);
  if (totalSeats === 0) {
    const winner = parties.reduce((max, p) => p.support > max.support ? p : max, parties[0]);
    winner.seats = 1;
  }

  // Determine winner
  const winner = parties.reduce((max, p) => p.seats > max.seats ? p : max, parties[0]);

  election.results = {
    winner: winner.name,
    partyId: winner.id,
    seats: winner.seats,
    turnoutPercent,
    parties,
    voteCount: parties.reduce((sum, p) => sum + p.seats, 0)
  };

  return election;
}

export function scheduleElection(country, year, month = 11) {
  return {
    id: `scheduled-${++electionIdCounter}`,
    type: ELECTION_CYCLES.PRESIDENTIAL,
    year,
    month,
    status: 'scheduled',
    announced: formatDateForDisplay(`${year}-${String(month).padStart(2, '0')}-01`),
    countryId: country.id
  };
}

export function electionToNews(election, country) {
  if (!election.results) return null;

  const turnout = election.results.turnoutPercent;
  const winner = election.results.winner;

  return {
    headline: election.results.voteCount > 150
      ? `Historic Electoral Shift: ${winner} Wins Major Victory`
      : `Close Election: ${winner} Takes Lead`,
    body: `Turnout reached ${turnout.toFixed(0)}%. ${winner} secured ${election.results.seats} seats in parliament.`,
    category: 'politics',
    priority: turnout < 50 ? 3 : 2,
    type: 'election-result',
    electionId: election.id,
    country: country.name,
    turnout: turnout,
    winner
  };
}

export function calculateApprovalImpact(election) {
  if (!election.results) return 0;
  const turnout = election.results.turnoutPercent;
  const approval = election.results.approval ?? 50;

  // Higher turnout with low approval = negative impact
  // Lower turnout with high approval = positive impact
  return (turnout / 100 - 0.5) * (100 - approval - 50) / 50 * 10;
}

export function checkElectionTrigger(world, simulationMonth) {
  const country = world.countries[world.mission?.playerCountryId];
  if (!country) return null;

  // Elections happen every 4 years
  const lastElectionYear = country.government?.lastElectionYear || 2021;
  const currentYear = simulationMonth.split('-')[0];
  const currentMonth = simulationMonth.split('-')[1];

  // Check if it's election season (November) and 4 years have passed
  if (currentMonth === '11' && currentYear - lastElectionYear >= 4) {
    return createElection(country, ELECTION_CYCLES.PRESIDENTIAL);
  }

  return null;
}

export function getElectionYear(country, offset = 0) {
  const currentYear = country.government?.lastElectionYear || new Date().getFullYear() - 3;
  return currentYear + 4 + (offset * 4);
}

export function electionInProgress(country) {
  const lastElection = country.government?.lastElectionYear || 2020;
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  if (currentYear === lastElection + 3 && currentMonth >= 10) {
    return true; // Campaigning in October/November
  }

  return false;
}