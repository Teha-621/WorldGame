import { overviewWindow } from './overview.js?v=35';
import { governmentWindow } from './government.js?v=40';
import { economyWindow } from './economy.js?v=35';
import { diplomacyWindow } from './diplomacy.js?v=50';
import { militaryWindow } from './military.js?v=35';
import { securityWindow } from './security.js?v=35';
import { populationWindow } from './population.js?v=35';
import { infrastructureWindow } from './infrastructure.js?v=35';
import { technologyWindow } from './technology.js?v=35';
import { newsWindow } from './news.js?v=35';
import { crisisDetailWindow, crisisWindow } from './crisis.js?v=35';
import { projectsWindow } from './projects.js?v=35';
import { historyWindow } from './history.js?v=35';
import { cabinetWindow, regionsWindow } from './cabinet.js?v=38';
import {
  environmentWindow, healthcareWindow, educationWindow, migrationWindow,
  scienceWindow, tourismWindow, mediaWindow, judiciaryWindow, cultureWindow
} from './society.js?v=38';
import {
  energyWindow, productionWindow, tradeWindow, centralBankWindow, investmentWindow
} from './statecraft-economy.js?v=41';
import { militaryInventoryWindow, militaryProcurementWindow } from './statecraft-military.js?v=38';
import { organizationsWindow } from './organizations.js?v=38';
import { oppositionWindow, parliamentWindow, partiesWindow, partyProfileWindow } from './politics.js?v=19';

export const windowDefinitions = [
  overviewWindow,
  governmentWindow,
  economyWindow,
  diplomacyWindow,
  militaryWindow,
  securityWindow,
  populationWindow,
  infrastructureWindow,
  technologyWindow,
  newsWindow,
  crisisWindow,
  crisisDetailWindow,
  projectsWindow,
  historyWindow,
  cabinetWindow,
  productionWindow,
  tradeWindow,
  investmentWindow,
  centralBankWindow,
  energyWindow,
  organizationsWindow,
  militaryInventoryWindow,
  militaryProcurementWindow,
  healthcareWindow,
  educationWindow,
  migrationWindow,
  environmentWindow,
  scienceWindow,
  tourismWindow,
  mediaWindow,
  judiciaryWindow,
  cultureWindow,
  regionsWindow,
  partiesWindow,
  partyProfileWindow,
  oppositionWindow,
  parliamentWindow
];
