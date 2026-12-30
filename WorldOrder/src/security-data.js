/**
 * Publicly documented national-security structures and real-world units.
 *
 * The catalog intentionally stores only high-level, publicly described
 * information: official names, parent organizations, general missions,
 * broad capabilities and establishment years where they are well documented.
 * Cost figures are not publicly verifiable for most units, so they are marked
 * unavailable and the simulation models operating cost as a transparent share
 * of GDP instead. No tactical, operational or classified detail is included.
 */

export const INSTITUTION_TYPES = Object.freeze({
  'national-police': {
    label: 'National police', group: 'police', icon: 'shield',
    responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety'],
    costGdpShare: 0.0038, readinessBase: 62, jurisdiction: 'national'
  },
  'criminal-investigation': {
    label: 'Criminal investigation', group: 'police', icon: 'search',
    responsibilities: ['criminal-investigation', 'anti-corruption', 'financial-crimes'],
    costGdpShare: 0.0008, readinessBase: 58, jurisdiction: 'national'
  },
  'organized-crime': {
    label: 'Organized-crime investigation', group: 'police', icon: 'target',
    responsibilities: ['organized-crime', 'criminal-investigation', 'anti-corruption'],
    costGdpShare: 0.00035, readinessBase: 59, jurisdiction: 'national'
  },
  counterterrorism: {
    label: 'Counterterrorism', group: 'special', icon: 'target',
    responsibilities: ['counterterrorism', 'hostage-rescue', 'threat-assessment'],
    costGdpShare: 0.00045, readinessBase: 68, jurisdiction: 'national'
  },
  intelligence: {
    label: 'Intelligence & counterintelligence', group: 'intelligence', icon: 'eye',
    responsibilities: ['threat-assessment', 'counterintelligence', 'cyber-defense'],
    costGdpShare: 0.00065, readinessBase: 64, jurisdiction: 'national'
  },
  'border-security': {
    label: 'Border security', group: 'police', icon: 'border',
    responsibilities: ['border-control', 'maritime-security', 'customs'],
    costGdpShare: 0.0009, readinessBase: 58, jurisdiction: 'border'
  },
  gendarmerie: {
    label: 'Gendarmerie', group: 'police', icon: 'shield',
    responsibilities: ['public-order', 'border-control', 'rural-policing', 'public-safety'],
    costGdpShare: 0.0016, readinessBase: 60, jurisdiction: 'national'
  },
  'special-police': {
    label: 'Special police unit', group: 'special', icon: 'target',
    responsibilities: ['tactical-response'],
    costGdpShare: 0.00035, readinessBase: 68, jurisdiction: 'national'
  },
  'military-sof': {
    label: 'Military special operations', group: 'special', icon: 'military',
    responsibilities: ['special-operations', 'border-defense', 'counterterrorism'],
    costGdpShare: 0.0004, readinessBase: 72, jurisdiction: 'national'
  },
  'emergency-response': {
    label: 'Emergency response', group: 'police', icon: 'emergency',
    responsibilities: ['emergency-response', 'disaster-relief', 'public-safety'],
    costGdpShare: 0.0010, readinessBase: 56, jurisdiction: 'national'
  },
  'protective-security': {
    label: 'Protective security', group: 'police', icon: 'shield',
    responsibilities: ['protective-security', 'public-safety'],
    costGdpShare: 0.00025, readinessBase: 65, jurisdiction: 'national'
  }
});

export const GROUP_LABELS = Object.freeze({
  police: 'Police & public safety',
  special: 'Special forces & tactical units',
  intelligence: 'Intelligence & counterintelligence'
});

export const LAW_ENFORCEMENT_RESPONSIBILITIES = Object.freeze([
  { id: 'public-order', label: 'Public order & crowd safety', description: 'Lawful public-order policing and crowd-safety management.' },
  { id: 'community-policing', label: 'Community policing', description: 'Preventive, community-engagement and mediation work.' },
  { id: 'criminal-investigation', label: 'Criminal investigation', description: 'General criminal investigations under judicial oversight.' },
  { id: 'organized-crime', label: 'Organized-crime investigation', description: 'Complex and serious organized-crime investigations.' },
  { id: 'anti-corruption', label: 'Anti-corruption investigations', description: 'Investigations of public-integrity and corruption offences.' },
  { id: 'financial-crimes', label: 'Financial crime analysis', description: 'Financial and economic crime investigation support.' },
  { id: 'counterterrorism', label: 'Counterterrorism', description: 'Prevention and lawful response to terrorism threats.' },
  { id: 'hostage-rescue', label: 'Hostage rescue', description: 'Protective negotiation and rescue coordination.' },
  { id: 'tactical-response', label: 'Tactical police response', description: 'High-risk police operations under legal authorization.' },
  { id: 'threat-assessment', label: 'Threat assessment', description: 'Security intelligence analysis and early warning.' },
  { id: 'counterintelligence', label: 'Counterintelligence', description: 'Protection against foreign interference and subversion.' },
  { id: 'cyber-defense', label: 'Cybersecurity & cyber threat analysis', description: 'Monitoring and defending against cyber threats.' },
  { id: 'border-control', label: 'Border control', description: 'Land-border security and lawful border management.' },
  { id: 'maritime-security', label: 'Maritime security', description: 'Coastal and maritime safety and security.' },
  { id: 'customs', label: 'Customs enforcement', description: 'Customs compliance and contraband interdiction.' },
  { id: 'protective-security', label: 'Protective security', description: 'Close protection for officials and critical sites.' },
  { id: 'emergency-response', label: 'Emergency response', description: 'Disaster relief and emergency medical/fire response.' },
  { id: 'disaster-relief', label: 'Disaster relief coordination', description: 'Civil-protection coordination and recovery support.' },
  { id: 'public-safety', label: 'Public safety services', description: 'General public-safety assistance and coordination.' },
  { id: 'traffic-safety', label: 'Traffic safety', description: 'Road safety and traffic management.' },
  { id: 'rural-policing', label: 'Rural & territorial policing', description: 'Policing outside major urban centres.' },
  { id: 'critical-infrastructure-protection', label: 'Critical-infrastructure protection', description: 'Protection of essential public infrastructure.' },
  { id: 'special-operations', label: 'Military special operations', description: 'Military special operations under exceptional legal authorization.' },
  { id: 'border-defense', label: 'Border defence support', description: 'Military support to border security in exceptional circumstances.' }
]);

export const UNIT_LIMITATIONS = Object.freeze([
  { id: 'no-political-policing', label: 'No political policing', description: 'Cannot be used against lawful political opposition or assembly.' },
  { id: 'judicial-warrant-required', label: 'Judicial warrant required', description: 'Serious investigative measures require judicial authorization.' },
  { id: 'proportional-force-only', label: 'Proportionate force only', description: 'Force strictly limited to lawful, necessary and proportionate use.' },
  { id: 'civilian-oversight', label: 'Civilian oversight', description: 'Subject to independent civilian oversight.' },
  { id: 'parliamentary-reporting', label: 'Parliamentary reporting', description: 'Regular reporting to parliament.' },
  { id: 'data-privacy-protections', label: 'Data privacy protections', description: 'Collection and retention of personal data are restricted.' },
  { id: 'due-process-guarantees', label: 'Due-process guarantees', description: 'Detention and investigation follow due process.' },
  { id: 'exceptional-authorization-only', label: 'Exceptional authorization only', description: 'Deployment requires declared exceptional legal authorization.' },
  { id: 'no-domestic-military-ops', label: 'No domestic military operations', description: 'Excluded from ordinary domestic law enforcement.' }
]);

export const CUSTOM_UNIT_CATEGORIES = Object.freeze([
  { id: 'special-police-unit', label: 'Special Police Unit', type: 'special-police', allowedResponsibilities: ['tactical-response', 'public-order', 'hostage-rescue', 'counterterrorism', 'critical-infrastructure-protection'], description: 'High-risk police response unit under civilian oversight.' },
  { id: 'counterterrorism-unit', label: 'Counterterrorism Unit', type: 'counterterrorism', allowedResponsibilities: ['counterterrorism', 'hostage-rescue', 'threat-assessment', 'tactical-response'], description: 'Specialized counterterrorism and hostage-rescue response.' },
  { id: 'organized-crime-unit', label: 'Organized Crime Investigation Unit', type: 'organized-crime', allowedResponsibilities: ['organized-crime', 'criminal-investigation', 'anti-corruption', 'financial-crimes'], description: 'Serious and organized crime investigations.' },
  { id: 'border-security-unit', label: 'Border Security Unit', type: 'border-security', allowedResponsibilities: ['border-control', 'maritime-security', 'customs', 'public-safety'], description: 'Border management and cross-border security.' },
  { id: 'intelligence-agency', label: 'Intelligence Agency', type: 'intelligence', allowedResponsibilities: ['threat-assessment', 'counterintelligence', 'cyber-defense'], description: 'National threat assessment, counterintelligence and cyber analysis.' },
  { id: 'protective-security-unit', label: 'Protective Security Unit', type: 'protective-security', allowedResponsibilities: ['protective-security', 'public-safety', 'critical-infrastructure-protection'], description: 'Protection of senior officials and critical sites.' },
  { id: 'emergency-response-unit', label: 'Emergency Response Unit', type: 'emergency-response', allowedResponsibilities: ['emergency-response', 'disaster-relief', 'public-safety', 'critical-infrastructure-protection'], description: 'Civil protection and emergency response coordination.' },
  { id: 'military-sof-unit', label: 'Military Special Operations Unit', type: 'military-sof', allowedResponsibilities: ['special-operations', 'border-defense', 'counterterrorism'], description: 'Military special operations; domestic deployment only under exceptional legal authorization.' }
]);

export const LEGAL_FRAMEWORKS = Object.freeze({
  democratic: {
    code: 'democratic',
    label: 'Democratic legal framework',
    description: 'Parliamentary scrutiny and independent courts constrain domestic security powers. Military special operations may support terrorism, hostage or border emergencies at severity 4+, never ordinary civil unrest.',
    oversight: 'parliamentary',
    militaryDomesticRule: 'terrorism-hostage-border-only'
  },
  hybrid: {
    code: 'hybrid',
    label: 'Hybrid legal framework',
    description: 'Executive discretion is broader while courts and parliament retain partial oversight. Military special operations require declared exceptional authorization at severity 4+.',
    oversight: 'mixed',
    militaryDomesticRule: 'exceptional-authorization'
  },
  authoritarian: {
    code: 'authoritarian',
    label: 'Executive-centred legal framework',
    description: 'Security powers are concentrated in the executive. Military deployments still require a declared exceptional authorization in this model and carry heavy legitimacy costs.',
    oversight: 'executive',
    militaryDomesticRule: 'exceptional-authorization'
  }
});

const RECRUIT_TEXT = (level) => `Abstract recruitment standard level ${level}/5 — represented as an aggregate capability attribute, not an operational standard.`;
const TRAINING_TEXT = (level) => `Abstract training investment level ${level}/5 — represented as an aggregate capability attribute.`;
const COST_NOTE = 'Annual operating cost is not publicly disclosed for this unit. The simulation models it transparently as a share of national GDP.';

function org(name, type, options = {}) {
  return { name, type, kind: options.kind || 'institution', ...options };
}

function unit(name, type, options = {}) {
  return { name, type, kind: 'unit', ...options };
}

const ID = {
  USA: '840', UK: '826', FRA: '250', DEU: '276', ITA: '380', ESP: '724', NLD: '528', BEL: '056',
  SWE: '752', NOR: '578', FIN: '246', DNK: '208', CHE: '756', AUT: '040', POL: '616', CZE: '203',
  PRT: '620', GRC: '300', ROU: '642', UKR: '804', RUS: '643', TUR: '792', GEO: '268', ISR: '376',
  EGY: '818', ZAF: '710', NGA: '566', KEN: '404', IND: '356', PAK: '586', BGD: '050', CHN: '156',
  JPN: '392', KOR: '410', IDN: '360', PHL: '608', SGP: '702', MYS: '458', THA: '764', VNM: '704',
  AUS: '036', NZL: '554', CAN: '124', MEX: '484', BRA: '076', ARG: '032', CHL: '152', COL: '170',
  IRN: '364', SAU: '682', ARE: '784', MAR: '504', DZA: '012', ETH: '231', GHA: '288'
};

const STRUCTURES = {
  [ID.USA]: {
    legal: 'democratic',
    entities: [
      org('Metropolitan Police Department of the District of Columbia (MPD)', 'national-police', { parent: 'District of Columbia Government', est: 1861, mission: 'Municipal police department for the U.S. capital, responsible for public-order policing, community policing and public safety.', caps: ['Public-order policing', 'Community policing', 'Criminal investigations'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety'], structure: 'Municipal police department' }),
      org('Federal Bureau of Investigation (FBI)', 'criminal-investigation', { parent: 'U.S. Department of Justice', est: 1908, mission: 'Federal criminal investigations and domestic intelligence support.', caps: ['Federal criminal investigations', 'Domestic intelligence coordination', 'Interagency investigative task forces'], structure: 'National federal agency with field offices' }),
      unit('FBI Hostage Rescue Team (HRT)', 'counterterrorism', { parent: 'Federal Bureau of Investigation', est: 1982, mission: 'Federal tactical hostage rescue and counterterrorism support.', caps: ['Hostage rescue coordination', 'Counterterrorism tactical support'], resp: ['counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Full-time federal tactical team' }),
      unit('FBI Special Weapons and Tactics (SWAT)', 'special-police', { parent: 'Federal Bureau of Investigation', est: 1972, mission: 'Federal tactical support for high-risk law-enforcement operations.', caps: ['High-risk warrant support', 'Tactical containment'], resp: ['tactical-response'], training: 4, recruit: 4, equip: 4, structure: 'Field-office tactical teams' }),
      org('Drug Enforcement Administration (DEA)', 'criminal-investigation', { parent: 'U.S. Department of Justice', est: 1973, mission: 'Federal drug-trafficking investigations and interdiction coordination.', caps: ['Transnational crime investigations', 'Regulatory and criminal enforcement'], structure: 'National federal agency' }),
      org('United States Secret Service', 'protective-security', { parent: 'U.S. Department of Homeland Security', est: 1865, mission: 'Protection of national leaders and financial-crime investigations.', caps: ['Protective operations', 'Financial crime investigations'], structure: 'Federal protective and investigative agency' }),
      org('U.S. Border Patrol', 'border-security', { parent: 'U.S. Customs and Border Protection', est: 1924, mission: 'Security of the land borders between ports of entry.', caps: ['Border security', 'Border-area emergency response'], jurisdiction: 'border', structure: 'National border force with sectors' }),
      org('National Security Agency (NSA)', 'intelligence', { parent: 'U.S. Department of Defense', est: 1952, mission: 'Signals intelligence and cybersecurity analysis for national security.', caps: ['Signals intelligence', 'Cybersecurity threat analysis'], responsibilities: ['threat-assessment', 'counterintelligence', 'cyber-defense'], structure: 'National intelligence agency' }),
      unit('U.S. Navy SEALs', 'military-sof', { parent: 'U.S. Naval Special Warfare Command', est: 1962, mission: 'Naval special operations across maritime and littoral environments.', caps: ['Maritime special operations', 'Joint special operations support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Naval special warfare groups and teams' }),
      unit('75th Ranger Regiment', 'military-sof', { parent: 'U.S. Army Special Operations Command', est: 1984, mission: 'Rapidly deployable Army special operations infantry.', caps: ['Rapid deployment', 'Joint special operations support'], resp: ['special-operations'], training: 5, recruit: 4, equip: 5, structure: 'Regimental special operations formation' }),
      unit('Delta Force (1st SFOD-D)', 'military-sof', { parent: 'U.S. Army Special Operations Command', est: 1977, mission: 'Army special operations and high-priority national missions.', caps: ['High-priority special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Special missions unit' }),
      org('Federal Emergency Management Agency (FEMA)', 'emergency-response', { parent: 'U.S. Department of Homeland Security', est: 1979, mission: 'Federal disaster response, recovery and emergency coordination.', caps: ['Disaster coordination', 'Emergency management'], structure: 'National emergency-management agency' })
    ]
  },
  [ID.UK]: {
    legal: 'democratic',
    entities: [
      org('Metropolitan Police Service', 'national-police', { parent: 'Home Office', mission: 'Policing of Greater London and national specialist policing functions.', caps: ['Public-order policing', 'Specialist policing'], structure: 'Territorial police service with national specialist commands' }),
      org('National Crime Agency (NCA)', 'criminal-investigation', { parent: 'Home Office', est: 2013, mission: 'Serious and organized crime investigations across the United Kingdom.', caps: ['Organized crime investigations', 'Economic crime investigations'], responsibilities: ['criminal-investigation', 'organized-crime', 'financial-crimes'], structure: 'National investigative agency' }),
      unit('Counter Terrorism Command (SO15)', 'counterterrorism', { parent: 'Metropolitan Police Service', est: 2006, mission: 'Counterterrorism investigations and response leadership in London and nationally.', caps: ['Counterterrorism investigations', 'Terrorism response coordination'], resp: ['counterterrorism', 'threat-assessment', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Specialist police command' }),
      unit('Specialist Firearms Command (MO19)', 'special-police', { parent: 'Metropolitan Police Service', mission: 'Specialist firearms policing and high-risk incident response.', caps: ['Armed policing support', 'High-risk incident response'], resp: ['tactical-response', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Specialist firearms command' }),
      org('Border Force', 'border-security', { parent: 'Home Office', est: 2012, mission: 'Border control and immigration enforcement at ports and border locations.', caps: ['Border checks', 'Customs and immigration enforcement'], jurisdiction: 'border', structure: 'National border agency' }),
      org('MI5 Security Service', 'intelligence', { parent: 'Home Office', est: 1909, mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Civilian security-intelligence agency' }),
      org('Secret Intelligence Service (MI6)', 'intelligence', { parent: 'Foreign, Commonwealth & Development Office', est: 1909, mission: 'Foreign intelligence collection and analysis for national security.', caps: ['Foreign intelligence analysis', 'Diplomatic security support'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Foreign intelligence agency' }),
      unit('Special Air Service (SAS)', 'military-sof', { parent: 'British Army', est: 1941, mission: 'Army special operations in land, counterterrorism and reconnaissance roles.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Special forces regiment' }),
      unit('Special Boat Service (SBS)', 'military-sof', { parent: 'Royal Navy', est: 1940, mission: 'Maritime special operations and coastal reconnaissance.', caps: ['Maritime special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Naval special forces unit' }),
      org('HM Coastguard', 'emergency-response', { mission: 'Maritime search, rescue and civil emergency coordination.', caps: ['Maritime search and rescue', 'Coastal emergency response'], responsibilities: ['emergency-response', 'maritime-security', 'disaster-relief'], structure: 'National maritime emergency service' })
    ]
  },
  [ID.FRA]: {
    legal: 'democratic',
    entities: [
      org('Police Nationale', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service responsible for urban policing and public security.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police force' }),
      org('Gendarmerie Nationale', 'gendarmerie', { parent: 'Ministry of the Interior', est: 1791, mission: 'Military-status police force responsible for rural and territorial policing.', caps: ['Territorial policing', 'Public-order support'], structure: 'National gendarmerie with territorial commands' }),
      unit('RAID', 'special-police', { parent: 'Police Nationale', est: 1985, mission: 'National Police high-risk intervention and counterterrorism support.', caps: ['High-risk intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'National intervention unit' }),
      unit('GIGN', 'counterterrorism', { parent: 'Gendarmerie Nationale', est: 1974, mission: 'Gendarmerie intervention and hostage-rescue operations.', caps: ['Hostage rescue', 'Counterterrorism intervention'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'National gendarmerie intervention group' }),
      unit('Brigades de Recherche et d’Intervention (BRI)', 'criminal-investigation', { parent: 'Police Nationale', est: 1964, mission: 'Investigation and intervention in serious and organized crime.', caps: ['Organized-crime investigations', 'Criminal investigation support'], resp: ['criminal-investigation', 'organized-crime', 'financial-crimes'], training: 4, recruit: 4, equip: 4, structure: 'Regional investigative brigades' }),
      org('DGSI', 'intelligence', { parent: 'Ministry of the Interior', est: 2014, mission: 'Domestic intelligence, counterterrorism analysis and counterintelligence.', caps: ['Domestic threat assessment', 'Counterterrorism analysis'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Internal intelligence service' }),
      org('DGSE', 'intelligence', { parent: 'Ministry of the Armed Forces', est: 1982, mission: 'Foreign intelligence and strategic analysis.', caps: ['Foreign intelligence analysis', 'Strategic warning'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'External intelligence service' }),
      unit('Commandement des Opérations Spéciales (COS)', 'military-sof', { parent: 'French Armed Forces', est: 1992, mission: 'Joint command for military special operations.', caps: ['Joint special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Joint special-operations command' }),
      org('Sécurité Civile', 'emergency-response', { parent: 'Ministry of the Interior', mission: 'Civil protection, firefighting and emergency response coordination.', caps: ['Civil protection', 'Emergency response'], structure: 'National civil-security service' })
    ]
  },
  [ID.DEU]: {
    legal: 'democratic',
    entities: [
      org('Bundespolizei', 'national-police', { parent: 'Federal Ministry of the Interior', est: 1951, mission: 'Federal police responsible for border, railway and aviation security.', caps: ['Federal policing', 'Border security'], responsibilities: ['public-order', 'border-control', 'criminal-investigation', 'public-safety', 'traffic-safety'], structure: 'Federal police force' }),
      org('Bundeskriminalamt (BKA)', 'criminal-investigation', { parent: 'Federal Ministry of the Interior', est: 1951, mission: 'Federal criminal investigations and international police cooperation.', caps: ['Serious crime investigations', 'International cooperation'], responsibilities: ['criminal-investigation', 'organized-crime', 'anti-corruption'], structure: 'Federal criminal police office' }),
      unit('GSG 9', 'counterterrorism', { parent: 'Bundespolizei', est: 1972, mission: 'Federal counterterrorism and hostage-rescue intervention.', caps: ['Hostage rescue', 'Counterterrorism intervention'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Federal special operations unit' }),
      unit('Spezialeinsatzkommandos (SEK)', 'special-police', { parent: 'State police forces', mission: 'State-level police tactical intervention for high-risk incidents.', caps: ['High-risk police intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'State tactical police units' }),
      org('Bundesamt für Verfassungsschutz (BfV)', 'intelligence', { parent: 'Federal Ministry of the Interior', est: 1950, mission: 'Domestic security intelligence and counterextremism analysis.', caps: ['Domestic threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Federal domestic intelligence service' }),
      org('Bundesnachrichtendienst (BND)', 'intelligence', { parent: 'Federal Chancellery', est: 1956, mission: 'Foreign intelligence analysis and strategic warning.', caps: ['Foreign intelligence analysis', 'Strategic warning'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Federal foreign intelligence service' }),
      unit('Kommando Spezialkräfte (KSK)', 'military-sof', { parent: 'Bundeswehr', est: 1996, mission: 'Military special operations and crisis-response support.', caps: ['Special operations', 'Hostage rescue support'], resp: ['special-operations', 'hostage-rescue', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Bundeswehr special forces command' }),
      org('Technisches Hilfswerk (THW)', 'emergency-response', { parent: 'Federal Ministry of the Interior', est: 1950, mission: 'Technical civil-protection and disaster-relief operations.', caps: ['Technical disaster relief', 'Infrastructure emergency response'], structure: 'Federal civil-protection organisation' })
    ]
  },
  [ID.ITA]: {
    legal: 'democratic',
    entities: [
      org('Polizia di Stato', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police responsible for public security and highways.', caps: ['Public-order policing', 'Public security'], structure: 'National police force' }),
      org('Arma dei Carabinieri', 'gendarmerie', { parent: 'Ministry of Defence', est: 1814, mission: 'Military-status police force with territorial policing and defence roles.', caps: ['Territorial policing', 'Organized-crime investigations'], structure: 'National gendarmerie' }),
      unit('Nucleo Operativo Centrale di Sicurezza (NOCS)', 'counterterrorism', { parent: 'Polizia di Stato', est: 1978, mission: 'State Police counterterrorism and hostage-rescue unit.', caps: ['Hostage rescue', 'Counterterrorism intervention'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Central security operations unit' }),
      unit('Gruppo di Intervento Speciale (GIS)', 'counterterrorism', { parent: 'Arma dei Carabinieri', est: 1978, mission: 'Carabinieri special intervention and counterterrorism unit.', caps: ['Special intervention', 'Hostage rescue support'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Carabinieri special intervention group' }),
      unit('Raggruppamento Operativo Speciale (ROS)', 'organized-crime', { parent: 'Arma dei Carabinieri', est: 1990, mission: 'Specialized investigations into organized crime and mafia groups.', caps: ['Organized-crime investigations', 'Serious crime analysis'], resp: ['organized-crime', 'criminal-investigation', 'anti-corruption'], training: 4, recruit: 4, equip: 4, structure: 'Special operations grouping' }),
      org('Direzione Investigativa Antimafia (DIA)', 'criminal-investigation', { parent: 'Ministry of the Interior', est: 1991, mission: 'Interagency investigations into mafia-type organized crime.', caps: ['Organized-crime investigations', 'Interagency coordination'], responsibilities: ['organized-crime', 'criminal-investigation', 'financial-crimes'], structure: 'Interagency investigative directorate' }),
      org('Agenzia Informazioni e Sicurezza Interna (AISI)', 'intelligence', { parent: 'Presidency of the Council of Ministers', mission: 'Domestic intelligence and counterintelligence.', caps: ['Domestic threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Internal intelligence agency' }),
      org('Dipartimento della Protezione Civile', 'emergency-response', { parent: 'Presidency of the Council of Ministers', est: 1992, mission: 'National civil-protection coordination and disaster response.', caps: ['Disaster coordination', 'Emergency response'], structure: 'National civil-protection department' })
    ]
  },
  [ID.ESP]: {
    legal: 'democratic',
    entities: [
      org('Policía Nacional', 'national-police', { parent: 'Ministry of the Interior', mission: 'National urban police and public-security force.', caps: ['Public security', 'Criminal investigations'], structure: 'National police force' }),
      org('Guardia Civil', 'gendarmerie', { parent: 'Ministry of the Interior and Ministry of Defence', est: 1844, mission: 'Military-status police force for rural, coastal and border policing.', caps: ['Territorial policing', 'Coastal and border security'], structure: 'National gendarmerie' }),
      unit('Grupo Especial de Operaciones (GEO)', 'counterterrorism', { parent: 'Policía Nacional', est: 1977, mission: 'National Police special operations and counterterrorism intervention.', caps: ['Hostage rescue', 'Counterterrorism intervention'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Special operations group' }),
      unit('Unidad Especial de Intervención (UEI)', 'special-police', { parent: 'Guardia Civil', mission: 'Guardia Civil special intervention and hostage-rescue support.', caps: ['High-risk intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue', 'counterterrorism'], training: 5, recruit: 4, equip: 4, structure: 'Special intervention unit' }),
      org('Centro Nacional de Inteligencia (CNI)', 'intelligence', { parent: 'Ministry of Defence', est: 2002, mission: 'National intelligence assessment and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence centre' }),
      org('Unidad Militar de Emergencias (UME)', 'emergency-response', { parent: 'Ministry of Defence', est: 2005, mission: 'Military emergency-response support to civil authorities.', caps: ['Disaster response', 'Infrastructure emergency support'], structure: 'Military emergency unit' })
    ]
  },
  [ID.NLD]: {
    legal: 'democratic',
    entities: [
      org('Politie', 'national-police', { parent: 'Ministry of Justice and Security', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Criminal investigations'], structure: 'National police with regional units' }),
      org('Koninklijke Marechaussee', 'gendarmerie', { parent: 'Ministry of Defence', est: 1814, mission: 'Military-status police force responsible for border policing, military policing and civilian policing tasks.', caps: ['Border policing', 'Public-order support'], responsibilities: ['public-order', 'border-control', 'public-safety', 'rural-policing'], structure: 'National gendarmerie' }),
      unit('Dienst Speciale Interventies (DSI)', 'special-police', { parent: 'Politie and Ministry of Defence', mission: 'National specialist intervention and counterterrorism coordination.', caps: ['High-risk intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Special interventions service' }),
      org('Algemene Inlichtingen- en Veiligheidsdienst (AIVD)', 'intelligence', { parent: 'Ministry of the Interior and Kingdom Relations', est: 2002, mission: 'Domestic and foreign security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'General intelligence and security service' }),
      org('Militaire Inlichtingen- en Veiligheidsdienst (MIVD)', 'intelligence', { parent: 'Ministry of Defence', mission: 'Military intelligence and security service.', caps: ['Military threat analysis', 'Counterintelligence support'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Military intelligence and security service' }),
      unit('Korps Commandotroepen (KCT)', 'military-sof', { parent: 'Royal Netherlands Army', est: 1942, mission: 'Army special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Army special forces corps' })
    ]
  },
  [ID.BEL]: {
    legal: 'democratic',
    entities: [
      org('Police Fédérale', 'national-police', { parent: 'Federal Public Service Interior', mission: 'Federal police for specialized and national policing tasks, including border and railway policing.', caps: ['Federal policing', 'Public-order support', 'Border policing'], responsibilities: ['public-order', 'criminal-investigation', 'public-safety', 'border-control', 'traffic-safety'], structure: 'Federal police service' }),
      unit('Direction Spéciale des Unités (DSU)', 'special-police', { parent: 'Police Fédérale', mission: 'Federal special intervention and hostage-rescue support.', caps: ['High-risk intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue', 'counterterrorism'], training: 5, recruit: 4, equip: 4, structure: 'Federal special units directorate' }),
      org('VSSE', 'intelligence', { parent: 'Federal Public Service Justice', mission: 'State security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'State security service' }),
      unit('Special Forces Group (SFG)', 'military-sof', { parent: 'Belgian Armed Forces', mission: 'Military special operations and hostage-rescue support.', caps: ['Special operations', 'Hostage rescue support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Joint special forces group' })
    ]
  },
  [ID.SWE]: {
    legal: 'democratic',
    entities: [
      org('Polisen', 'national-police', { parent: 'Ministry of Justice', mission: 'National police authority for policing, public safety and border policing.', caps: ['Community policing', 'Criminal investigations', 'Border policing'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'National police authority' }),
      unit('Nationella insatsstyrkan', 'special-police', { parent: 'Polisen', mission: 'National police tactical intervention and counterterrorism support.', caps: ['High-risk intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'National police intervention unit' }),
      org('Säkerhetspolisen (SÄPO)', 'intelligence', { parent: 'Swedish Police Authority', est: 1989, mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Security police authority' }),
      unit('Särskilda operationsgruppen (SOG)', 'military-sof', { parent: 'Swedish Armed Forces', mission: 'Joint military special operations force.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 4, equip: 4, structure: 'Joint special operations group' }),
      org('Swedish Civil Contingencies Agency (MSB)', 'emergency-response', { est: 2009, mission: 'Civil protection, crisis preparedness and emergency coordination.', caps: ['Disaster coordination', 'Emergency management'], structure: 'National civil contingencies agency' })
    ]
  },
  [ID.NOR]: {
    legal: 'democratic',
    entities: [
      org('Politiet', 'national-police', { parent: 'Ministry of Justice and Public Security', mission: 'National police service for public safety, criminal investigation and border control.', caps: ['Community policing', 'Criminal investigations', 'Border control'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'National police service' }),
      unit('Delta (Beredskapstroppen)', 'counterterrorism', { parent: 'Oslo Police District', est: 1976, mission: 'National police counterterrorism and hostage-rescue response.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'National police emergency response unit' }),
      org('PST', 'intelligence', { parent: 'Norwegian Police Security Service', mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Police security service' }),
      unit('Forsvarets spesialstyrker (FSK)', 'military-sof', { parent: 'Norwegian Armed Forces', mission: 'Military special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Armed forces special operations command' }),
      org('Direktoratet for samfunnssikkerhet og beredskap (DSB)', 'emergency-response', { mission: 'Civil protection, fire safety and emergency preparedness.', caps: ['Civil protection', 'Emergency coordination'], structure: 'National civil-protection directorate' })
    ]
  },
  [ID.FIN]: {
    legal: 'democratic',
    entities: [
      org('Poliisi', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Criminal investigations'], structure: 'National police board and units' }),
      org('Finnish Border Guard', 'border-security', { parent: 'Ministry of the Interior', est: 1919, mission: 'Land and maritime border security, border control and border-area emergency response.', caps: ['Border control', 'Maritime security'], jurisdiction: 'border', structure: 'National border guard organisation' }),
      unit('Karhu', 'special-police', { parent: 'Poliisi', mission: 'Police rapid-response and high-risk incident support.', caps: ['High-risk intervention', 'Tactical support'], resp: ['tactical-response', 'hostage-rescue', 'counterterrorism'], training: 4, recruit: 4, equip: 4, structure: 'National police response unit' }),
      org('Suojelupoliisi (SUPO)', 'intelligence', { parent: 'Ministry of the Interior', est: 1949, mission: 'Domestic security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Security intelligence service' }),
      unit('Utti Jaeger Regiment', 'military-sof', { parent: 'Finnish Defence Forces', mission: 'Army special forces and special operations training and readiness.', caps: ['Special operations', 'Border defence support'], resp: ['special-operations', 'border-defense'], training: 5, recruit: 4, equip: 4, structure: 'Army special forces unit' })
    ]
  },
  [ID.DNK]: {
    legal: 'democratic',
    entities: [
      org('Rigspolitiet', 'national-police', { parent: 'Ministry of Justice', mission: 'National police authority for public safety, criminal investigation and border policing.', caps: ['Community policing', 'Criminal investigations', 'Border policing'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'National police authority' }),
      unit('Aktionsstyrken (AKS)', 'special-police', { parent: 'Rigspolitiet', mission: 'National police action force and counterterrorism support.', caps: ['High-risk intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'National police action force' }),
      org('Politiets Efterretningstjeneste (PET)', 'intelligence', { parent: 'Danish Security and Intelligence Service', mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Police intelligence service' }),
      unit('Jægerkorpset', 'military-sof', { parent: 'Danish Armed Forces', mission: 'Army special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 4, equip: 4, structure: 'Army special forces corps' })
    ]
  },
  [ID.CHE]: {
    legal: 'democratic',
    entities: [
      org('fedpol', 'national-police', { parent: 'Federal Department of Justice and Police', mission: 'Federal police coordination, criminal investigation support and protective security.', caps: ['Federal criminal investigations', 'Protective security'], structure: 'Federal police office' }),
      org('Federal Office for Customs and Border Security (FOCBS)', 'border-security', { parent: 'Federal Department of Finance', mission: 'Customs administration and border security at Swiss border crossings.', caps: ['Border control', 'Customs enforcement'], jurisdiction: 'border', structure: 'Federal customs and border security office' }),
      unit('Armee-Aufklärungsdetachement 10 (AAD 10)', 'military-sof', { parent: 'Swiss Armed Forces', mission: 'Military special reconnaissance and counterterrorism support.', caps: ['Special reconnaissance', 'Hostage rescue support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 4, structure: 'Army special forces detachment' }),
      org('Nachrichtendienst des Bundes (NDB)', 'intelligence', { parent: 'Federal Department of Defence, Civil Protection and Sport', mission: 'Federal intelligence analysis and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Federal intelligence service' })
    ]
  },
  [ID.AUT]: {
    legal: 'democratic',
    entities: [
      org('Polizei', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service for public safety, criminal investigation and border policing.', caps: ['Public-order policing', 'Criminal investigations', 'Border policing'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'National police service' }),
      unit('Einsatzkommando Cobra (EKO Cobra)', 'counterterrorism', { parent: 'Ministry of the Interior', est: 1978, mission: 'National police counterterrorism and hostage-rescue unit.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'National police special operations command' }),
      org('Direktion Staatsschutz und Nachrichtendienst (DSN)', 'intelligence', { parent: 'Ministry of the Interior', mission: 'Domestic security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'State security and intelligence directorate' }),
      unit('Jagdkommando', 'military-sof', { parent: 'Austrian Armed Forces', mission: 'Military special operations and counterterrorism support.', caps: ['Special operations', 'Hostage rescue support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Army special forces unit' })
    ]
  },
  [ID.POL]: {
    legal: 'democratic',
    entities: [
      org('Policja', 'national-police', { parent: 'Ministry of the Interior and Administration', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police force' }),
      org('Straż Graniczna (Border Guard)', 'border-security', { parent: 'Ministry of the Interior and Administration', est: 1990, mission: 'Land and maritime border protection and border traffic control.', caps: ['Border control', 'Maritime security'], jurisdiction: 'border', structure: 'National border guard formation' }),
      unit('Centralne Biuro Śledcze Policji (CBŚP)', 'organized-crime', { parent: 'Policja', mission: 'Police investigations into serious and organized crime.', caps: ['Organized-crime investigations', 'Financial crime analysis'], resp: ['organized-crime', 'criminal-investigation', 'financial-crimes'], training: 4, recruit: 4, equip: 4, structure: 'Central investigative bureau' }),
      unit('Biuro Operacji Antyterrorystycznych (BOA)', 'counterterrorism', { parent: 'Policja', mission: 'Police counterterrorism and high-risk intervention.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 4, equip: 4, structure: 'Police anti-terrorism operations bureau' }),
      org('Agencja Bezpieczeństwa Wewnętrznego (ABW)', 'intelligence', { parent: 'Prime Minister', est: 2002, mission: 'Domestic security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Internal security agency' }),
      unit('GROM', 'military-sof', { parent: 'Polish Armed Forces', est: 1990, mission: 'Military special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Military special forces unit' }),
      org('Państwowa Straż Pożarna (PSP)', 'emergency-response', { parent: 'Ministry of the Interior and Administration', mission: 'National fire service and emergency response coordination.', caps: ['Fire and rescue', 'Disaster response'], responsibilities: ['emergency-response', 'disaster-relief', 'public-safety'], structure: 'National fire service' })
    ]
  },
  [ID.UKR]: {
    legal: 'hybrid',
    entities: [
      org('National Police of Ukraine', 'national-police', { parent: 'Ministry of Internal Affairs', est: 2015, mission: 'National police service for public safety and criminal investigation.', caps: ['Public safety', 'Criminal investigations'], structure: 'National police force' }),
      org('Security Service of Ukraine (SBU)', 'intelligence', { parent: 'President of Ukraine', est: 1991, mission: 'State security, counterintelligence and counterterrorism.', caps: ['Counterintelligence', 'Threat assessment'], responsibilities: ['threat-assessment', 'counterintelligence', 'counterterrorism'], structure: 'State security service' }),
      unit('Alpha Special Operations Centre', 'counterterrorism', { parent: 'Security Service of Ukraine', mission: 'Counterterrorism and high-risk state-security response.', caps: ['Counterterrorism intervention', 'Hostage rescue support'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Special operations centre' }),
      org('State Border Guard Service of Ukraine', 'border-security', { parent: 'Ministry of Internal Affairs', mission: 'Border security and border-guard operations.', caps: ['Border control', 'Border incident response'], jurisdiction: 'border', structure: 'State border guard service' }),
      org('National Guard of Ukraine', 'gendarmerie', { parent: 'Ministry of Internal Affairs', est: 2014, mission: 'Public-order protection and national defence support.', caps: ['Public-order protection', 'Critical infrastructure protection'], responsibilities: ['public-order', 'critical-infrastructure-protection', 'public-safety'], structure: 'National guard' }),
      unit('Special Operations Forces (SSO)', 'military-sof', { parent: 'Armed Forces of Ukraine', est: 2016, mission: 'Joint military special operations command.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Joint special operations command' }),
      org('State Emergency Service of Ukraine', 'emergency-response', { parent: 'Ministry of Internal Affairs', mission: 'Civil protection, rescue and emergency response.', caps: ['Disaster response', 'Rescue operations'], structure: 'State emergency service' })
    ]
  },
  [ID.RUS]: {
    legal: 'authoritarian',
    entities: [
      org('Ministry of Internal Affairs (MVD)', 'national-police', { parent: 'Government of the Russian Federation', mission: 'National police and internal affairs administration.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National interior ministry' }),
      unit('OMON', 'special-police', { parent: 'Rosgvardiya', est: 1988, mission: 'Special-purpose public-order policing units.', caps: ['Public-order enforcement', 'Crowd management support'], resp: ['public-order', 'tactical-response'], training: 4, recruit: 4, equip: 4, structure: 'Special-purpose police units' }),
      unit('SOBR', 'special-police', { parent: 'Rosgvardiya', est: 1992, mission: 'Rapid-response special police units for serious crime and disorder.', caps: ['Rapid tactical response', 'High-risk police operations'], resp: ['tactical-response', 'counterterrorism'], training: 4, recruit: 4, equip: 4, structure: 'Rapid-response special units' }),
      org('Federal Security Service (FSB)', 'intelligence', { parent: 'Government of the Russian Federation', est: 1995, mission: 'State security, counterintelligence and counterterrorism.', caps: ['Counterintelligence', 'Counterterrorism coordination'], responsibilities: ['threat-assessment', 'counterintelligence', 'counterterrorism'], structure: 'State security service' }),
      org('Border Guard Service of the FSB', 'border-security', { parent: 'Federal Security Service', est: 1993, mission: 'Land and maritime border security and border management.', caps: ['Border control', 'Maritime security'], jurisdiction: 'border', structure: 'Border guard service within the FSB' }),
      unit('Alpha Group', 'counterterrorism', { parent: 'Federal Security Service', est: 1974, mission: 'Special-purpose counterterrorism and hostage-rescue response.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Special operations unit' }),
      unit('Vympel', 'special-police', { parent: 'Federal Security Service', est: 1981, mission: 'Special operations support for state security.', caps: ['Special operations support', 'High-risk security response'], resp: ['tactical-response', 'counterterrorism'], training: 5, recruit: 5, equip: 4, structure: 'Special operations unit' }),
      unit('Special Operations Forces (SSO)', 'military-sof', { parent: 'Russian Armed Forces', mission: 'Military special operations command.', caps: ['Special operations', 'Reconnaissance'], resp: ['special-operations'], training: 5, recruit: 5, equip: 5, structure: 'Special operations command' }),
      org('EMERCOM', 'emergency-response', { parent: 'Ministry of Emergency Situations', mission: 'Disaster response, civil defence and emergency management.', caps: ['Disaster response', 'Civil protection'], structure: 'National emergency ministry' })
    ]
  },
  [ID.TUR]: {
    legal: 'hybrid',
    entities: [
      org('Turkish National Police', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police organisation' }),
      org('Gendarmerie General Command', 'gendarmerie', { parent: 'Ministry of the Interior', est: 1839, mission: 'Military-status police force for rural and border security.', caps: ['Territorial policing', 'Border security support'], structure: 'National gendarmerie' }),
      unit('Police Special Operations (Özel Harekat)', 'special-police', { parent: 'Turkish National Police', mission: 'Police special operations and high-risk intervention.', caps: ['High-risk intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Special operations units' }),
      org('National Intelligence Organization (MİT)', 'intelligence', { parent: 'Presidency of the Republic', est: 1965, mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence service' }),
      unit('Underwater Offence (SAT)', 'military-sof', { parent: 'Turkish Naval Forces', mission: 'Naval special operations and counterterrorism support.', caps: ['Maritime special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 4, structure: 'Naval special forces unit' }),
      org('AFAD', 'emergency-response', { parent: 'Ministry of the Interior', est: 2009, mission: 'Disaster and emergency management coordination.', caps: ['Disaster coordination', 'Emergency response'], structure: 'National disaster-management agency' })
    ]
  },
  [ID.GEO]: {
    legal: 'hybrid',
    entities: [
      org('Ministry of Internal Affairs of Georgia', 'national-police', { parent: 'Government of Georgia', mission: 'National police services, public safety and criminal investigations.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National interior ministry' }),
      org('Central Criminal Police Department', 'criminal-investigation', { parent: 'Ministry of Internal Affairs', mission: 'Central criminal police and serious-crime investigations.', caps: ['Serious crime investigations', 'Organized-crime investigations'], responsibilities: ['criminal-investigation', 'organized-crime', 'anti-corruption'], structure: 'Central criminal police department' }),
      org('Border Police of Georgia', 'border-security', { parent: 'Ministry of Internal Affairs', mission: 'Border security and border management.', caps: ['Border control', 'Border incident response'], jurisdiction: 'border', structure: 'Border police service' }),
      org('State Security Service of Georgia', 'intelligence', { parent: 'Government of Georgia', est: 2015, mission: 'State security, counterintelligence and threat assessment.', caps: ['Counterintelligence', 'Threat assessment'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'State security service' }),
      unit('Special Operations Department', 'special-police', { parent: 'Ministry of Internal Affairs', mission: 'Special police operations and high-risk intervention support.', caps: ['High-risk police intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Special operations department' }),
      org('Emergency Management Service', 'emergency-response', { parent: 'Ministry of Internal Affairs', mission: 'Civil emergency response and disaster management.', caps: ['Emergency response', 'Disaster coordination'], structure: 'Emergency management service' }),
      unit('Special Operations Forces', 'military-sof', { parent: 'Georgian Defence Forces', mission: 'Military special operations and defence support.', caps: ['Special operations', 'Border defence support'], resp: ['special-operations', 'border-defense'], training: 4, recruit: 4, equip: 4, structure: 'Special operations command' })
    ]
  },
  [ID.ISR]: {
    legal: 'democratic',
    entities: [
      org('Israel Police', 'national-police', { parent: 'Ministry of National Security', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police force' }),
      org('Israel Border Police (Mishmeret HaGvul)', 'border-security', { parent: 'Israel Police', est: 1953, mission: 'Border security, border-area policing and public-order support.', caps: ['Border security', 'Public-order support'], responsibilities: ['border-control', 'public-order', 'public-safety'], jurisdiction: 'border', structure: 'Border police force within the Israel Police' }),
      unit('Yamam', 'counterterrorism', { parent: 'Israel Police', est: 1974, mission: 'National counterterrorism and hostage-rescue police unit.', caps: ['Hostage rescue', 'Counterterrorism intervention'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'National counterterrorism police unit' }),
      org('Shin Bet (Israel Security Agency)', 'intelligence', { parent: 'Prime Minister’s Office', est: 1948, mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence', 'counterterrorism'], structure: 'Security agency' }),
      org('Mossad', 'intelligence', { parent: 'Prime Minister’s Office', est: 1949, mission: 'Foreign intelligence collection and strategic analysis.', caps: ['Foreign intelligence analysis', 'Strategic warning'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Foreign intelligence agency' }),
      unit('Sayeret Matkal', 'military-sof', { parent: 'Israel Defense Forces', est: 1957, mission: 'General-staff special operations and hostage rescue support.', caps: ['Special operations', 'Hostage rescue support'], resp: ['special-operations', 'hostage-rescue', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'General-staff special forces unit' }),
      org('Home Front Command', 'emergency-response', { parent: 'Israel Defense Forces', mission: 'Civil-defence coordination and emergency response support.', caps: ['Emergency coordination', 'Disaster response'], structure: 'Military civil-defence command' })
    ]
  },
  [ID.EGY]: {
    legal: 'authoritarian',
    entities: [
      org('Egyptian National Police', 'national-police', { parent: 'Ministry of Interior', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police organisation' }),
      org('Border Guard Forces', 'border-security', { parent: 'Ministry of Interior', mission: 'Land and maritime border security and border-area control.', caps: ['Border control', 'Border-area security'], jurisdiction: 'border', structure: 'Border guard force' }),
      org('Central Security Forces', 'gendarmerie', { parent: 'Ministry of Interior', mission: 'Public-order and riot-control policing under the Interior Ministry.', caps: ['Public-order enforcement', 'Critical site protection'], responsibilities: ['public-order', 'critical-infrastructure-protection', 'public-safety'], structure: 'Paramilitary security force' }),
      org('General Intelligence Service (GIS)', 'intelligence', { parent: 'Presidency', est: 1954, mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence service' }),
      unit('Thunderbolt Forces', 'military-sof', { parent: 'Egyptian Armed Forces', mission: 'Army special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Army special forces units' })
    ]
  },
  [ID.ZAF]: {
    legal: 'democratic',
    entities: [
      org('South African Police Service (SAPS)', 'national-police', { parent: 'Ministry of Police', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Public-order policing'], structure: 'National police service' }),
      org('SAPS Border Policing', 'border-security', { parent: 'South African Police Service', mission: 'Border policing and law-enforcement coordination at ports of entry and border areas.', caps: ['Border control', 'Border-area policing'], jurisdiction: 'border', structure: 'Border policing component of the national police' }),
      unit('Directorate for Priority Crime Investigation (Hawks)', 'organized-crime', { parent: 'South African Police Service', est: 2009, mission: 'Priority and organized crime investigations.', caps: ['Organized-crime investigations', 'Anti-corruption investigations'], resp: ['organized-crime', 'criminal-investigation', 'anti-corruption'], training: 4, recruit: 4, equip: 4, structure: 'Specialized investigative directorate' }),
      unit('Special Task Force (STF)', 'special-police', { parent: 'South African Police Service', est: 1976, mission: 'Police special intervention and hostage-rescue support.', caps: ['High-risk intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Specialist police task force' }),
      org('State Security Agency (SSA)', 'intelligence', { parent: 'Presidency', est: 2009, mission: 'Domestic and foreign intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National security agency' }),
      unit('SANDF Special Forces Brigade', 'military-sof', { parent: 'South African National Defence Force', mission: 'Military special operations and border-support roles.', caps: ['Special operations', 'Border defence support'], resp: ['special-operations', 'border-defense'], training: 5, recruit: 4, equip: 4, structure: 'Special forces brigade' })
    ]
  },
  [ID.NGA]: {
    legal: 'hybrid',
    entities: [
      org('Nigeria Police Force (NPF)', 'national-police', { parent: 'Ministry of Interior', est: 1930, mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police force' }),
      org('Nigeria Immigration Service', 'border-security', { parent: 'Ministry of Interior', mission: 'Border control, immigration enforcement and border management.', caps: ['Border control', 'Immigration enforcement'], responsibilities: ['border-control'], jurisdiction: 'border', structure: 'National immigration and border control service' }),
      org('Department of State Services (DSS)', 'intelligence', { parent: 'Presidency', mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'State security service' }),
      org('Nigeria Security and Civil Defence Corps (NSCDC)', 'emergency-response', { parent: 'Ministry of Interior', mission: 'Critical-infrastructure protection and civil-defence support.', caps: ['Critical infrastructure protection', 'Emergency support'], responsibilities: ['critical-infrastructure-protection', 'emergency-response', 'public-safety'], structure: 'Civil-defence corps' })
    ]
  },
  [ID.KEN]: {
    legal: 'hybrid',
    entities: [
      org('National Police Service', 'national-police', { parent: 'Ministry of Interior and National Administration', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Public-order policing'], structure: 'National police service' }),
      org('Directorate of Criminal Investigations (DCI)', 'criminal-investigation', { parent: 'National Police Service', mission: 'Criminal investigations and serious-crime analysis.', caps: ['Criminal investigations', 'Financial crime analysis'], responsibilities: ['criminal-investigation', 'organized-crime', 'financial-crimes'], structure: 'Investigative directorate' }),
      org('General Service Unit (GSU)', 'gendarmerie', { parent: 'National Police Service', mission: 'Paramilitary police unit for public-order and border support.', caps: ['Public-order support', 'Border security support'], responsibilities: ['public-order', 'border-control', 'public-safety'], structure: 'Paramilitary police unit' }),
      org('National Intelligence Service (NIS)', 'intelligence', { parent: 'Presidency', mission: 'National security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence service' })
    ]
  },
  [ID.IND]: {
    legal: 'democratic',
    entities: [
      org('Central Reserve Police Force (CRPF)', 'gendarmerie', { parent: 'Ministry of Home Affairs', est: 1939, mission: 'Paramilitary police force for internal security and public order.', caps: ['Internal security support', 'Public-order operations'], responsibilities: ['public-order', 'critical-infrastructure-protection', 'public-safety'], structure: 'Central paramilitary police force' }),
      org('Border Security Force (BSF)', 'border-security', { parent: 'Ministry of Home Affairs', est: 1965, mission: 'Guarding India’s land borders and border-area security.', caps: ['Border control', 'Border-area security'], jurisdiction: 'border', structure: 'Central armed police force for border security' }),
      unit('National Investigation Agency (NIA)', 'criminal-investigation', { parent: 'Ministry of Home Affairs', est: 2008, mission: 'Specialized investigation of terrorism and serious organized crime.', caps: ['Terrorism investigations', 'Organized-crime investigations'], resp: ['criminal-investigation', 'counterterrorism', 'organized-crime'], training: 4, recruit: 4, equip: 4, structure: 'Central investigative agency' }),
      unit('National Security Guard (NSG)', 'counterterrorism', { parent: 'Ministry of Home Affairs', est: 1984, mission: 'Federal counterterrorism and hostage-rescue force.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Federal special response force' }),
      org('Intelligence Bureau (IB)', 'intelligence', { parent: 'Ministry of Home Affairs', est: 1887, mission: 'Domestic intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Domestic intelligence bureau' }),
      org('Research and Analysis Wing (R&AW)', 'intelligence', { parent: 'Cabinet Secretariat', est: 1968, mission: 'Foreign intelligence and strategic analysis.', caps: ['Foreign intelligence analysis', 'Strategic warning'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'External intelligence agency' }),
      unit('MARCOS', 'military-sof', { parent: 'Indian Navy', est: 1987, mission: 'Naval special operations and maritime counterterrorism support.', caps: ['Maritime special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 4, structure: 'Naval special forces unit' }),
      org('National Disaster Response Force (NDRF)', 'emergency-response', { parent: 'Ministry of Home Affairs', est: 2006, mission: 'Specialized disaster-response and emergency operations.', caps: ['Disaster response', 'Rescue operations'], structure: 'National disaster-response force' })
    ]
  },
  [ID.PAK]: {
    legal: 'hybrid',
    entities: [
      org('Pakistan Police', 'national-police', { parent: 'Provincial Home Departments', mission: 'Provincial police services for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'Provincial police organisations' }),
      org('Federal Investigation Agency (FIA)', 'criminal-investigation', { parent: 'Ministry of Interior', est: 1974, mission: 'Federal investigations into serious, financial and immigration crimes.', caps: ['Federal criminal investigations', 'Financial crime analysis'], responsibilities: ['criminal-investigation', 'anti-corruption', 'financial-crimes'], structure: 'Federal investigative agency' }),
      org('Inter-Services Intelligence (ISI)', 'intelligence', { parent: 'Pakistan Armed Forces', est: 1948, mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence directorate' }),
      org('Pakistan Rangers', 'gendarmerie', { parent: 'Ministry of Interior', mission: 'Paramilitary force for border and internal security support.', caps: ['Border security support', 'Public-order support'], responsibilities: ['border-control', 'public-order', 'public-safety'], structure: 'Paramilitary rangers' }),
      unit('Special Service Group (SSG)', 'military-sof', { parent: 'Pakistan Army', est: 1956, mission: 'Army special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 4, structure: 'Army special forces group' })
    ]
  },
  [ID.BGD]: {
    legal: 'hybrid',
    entities: [
      org('Bangladesh Police', 'national-police', { parent: 'Ministry of Home Affairs', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police service' }),
      org('Border Guard Bangladesh (BGB)', 'border-security', { parent: 'Ministry of Home Affairs', mission: 'Border security and border-area law enforcement.', caps: ['Border control', 'Border-area security'], jurisdiction: 'border', structure: 'National border guard force' }),
      unit('Rapid Action Battalion (RAB)', 'special-police', { parent: 'Ministry of Home Affairs', est: 2004, mission: 'Specialized law-enforcement battalion for serious crime and public safety.', caps: ['Serious crime response', 'Public-safety operations'], resp: ['tactical-response', 'criminal-investigation', 'public-order'], training: 4, recruit: 4, equip: 4, structure: 'Specialized security battalion' }),
      org('Directorate General of Forces Intelligence (DGFI)', 'intelligence', { parent: 'Bangladesh Armed Forces', mission: 'Military intelligence and national security analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Military intelligence directorate' }),
      org('Fire Service and Civil Defence', 'emergency-response', { parent: 'Ministry of Home Affairs', mission: 'Firefighting, rescue and civil-defence operations.', caps: ['Fire and rescue', 'Disaster response'], structure: 'Civil-defence service' })
    ]
  },
  [ID.CHN]: {
    legal: 'authoritarian',
    entities: [
      org('Ministry of Public Security (People’s Police)', 'national-police', { parent: 'State Council', mission: 'National public-security administration and policing.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National public-security ministry' }),
      org('People’s Armed Police (PAP)', 'gendarmerie', { parent: 'Central Military Commission', est: 1982, mission: 'Armed police for internal security, public order and critical-site protection.', caps: ['Internal security support', 'Critical infrastructure protection'], responsibilities: ['public-order', 'critical-infrastructure-protection', 'border-defense'], structure: 'National armed police force' }),
      org('Ministry of State Security (MSS)', 'intelligence', { parent: 'State Council', est: 1983, mission: 'State security, counterintelligence and foreign intelligence.', caps: ['Counterintelligence', 'Threat assessment'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National security ministry' }),
      org('China Coast Guard', 'border-security', { parent: 'People’s Armed Police', est: 2013, mission: 'Maritime law enforcement and coastal security.', caps: ['Maritime security', 'Coastal enforcement'], jurisdiction: 'maritime', structure: 'Maritime law-enforcement service' }),
      unit('PLA Special Operations Forces', 'military-sof', { parent: 'People’s Liberation Army', mission: 'Military special operations and reconnaissance support.', caps: ['Special operations', 'Reconnaissance'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Army special operations units' }),
      org('National Comprehensive Fire and Rescue Team', 'emergency-response', { parent: 'Ministry of Emergency Management', est: 2018, mission: 'Firefighting, rescue and disaster response.', caps: ['Fire and rescue', 'Disaster response'], structure: 'National fire and rescue service' })
    ]
  },
  [ID.JPN]: {
    legal: 'democratic',
    entities: [
      org('National Police Agency', 'national-police', { parent: 'National Public Safety Commission', est: 1954, mission: 'National police administration and coordination of prefectural police.', caps: ['Police coordination', 'Public safety'], structure: 'National police agency with prefectural forces' }),
      org('Japan Coast Guard', 'border-security', { parent: 'Ministry of Land, Infrastructure, Transport and Tourism', est: 1948, mission: 'Maritime security, coastal safety and maritime law enforcement.', caps: ['Maritime security', 'Coastal safety'], responsibilities: ['maritime-security', 'public-safety'], jurisdiction: 'maritime', structure: 'National coast guard' }),
      unit('Special Assault Team (SAT)', 'counterterrorism', { parent: 'National Police Agency', est: 1996, mission: 'Prefectural police counterterrorism and hostage-rescue units.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 4, structure: 'Prefectural tactical units' }),
      org('Public Security Intelligence Agency (PSIA)', 'intelligence', { parent: 'Ministry of Justice', est: 1952, mission: 'Domestic security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Security intelligence agency' }),
      unit('Japan Coast Guard Special Security Team (SST)', 'special-police', { parent: 'Japan Coast Guard', est: 1985, mission: 'Maritime counterterrorism and high-risk maritime incident response.', caps: ['Maritime tactical response', 'Counterterrorism support'], resp: ['tactical-response', 'maritime-security', 'counterterrorism'], jurisdiction: 'maritime', training: 5, recruit: 5, equip: 4, structure: 'Coast guard special security team' }),
      unit('Special Forces Group (SFG)', 'military-sof', { parent: 'Japan Ground Self-Defense Force', est: 2004, mission: 'Ground Self-Defense Force special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Ground Self-Defense Force special forces group' })
    ]
  },
  [ID.KOR]: {
    legal: 'democratic',
    entities: [
      org('Korean National Police Agency', 'national-police', { parent: 'Ministry of the Interior and Safety', est: 1991, mission: 'National police administration and public safety.', caps: ['Public safety', 'Criminal investigations'], structure: 'National police agency' }),
      org('Korea Coast Guard', 'border-security', { parent: 'Ministry of Oceans and Fisheries', est: 1953, mission: 'Maritime security, coastal search and rescue, and maritime law enforcement.', caps: ['Maritime security', 'Maritime search and rescue'], responsibilities: ['maritime-security', 'public-safety', 'border-control'], jurisdiction: 'maritime', structure: 'National coast guard' }),
      unit('Korean National Police SWAT', 'special-police', { parent: 'Korean National Police Agency', mission: 'Police tactical response for high-risk incidents.', caps: ['High-risk police intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Regional police special units' }),
      org('National Intelligence Service (NIS)', 'intelligence', { parent: 'President of South Korea', est: 1961, mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence service' }),
      unit('707th Special Mission Battalion', 'military-sof', { parent: 'Republic of Korea Army', est: 1981, mission: 'Army special missions and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Special mission battalion' }),
      unit('UDT/SEAL', 'military-sof', { parent: 'Republic of Korea Navy', est: 1955, mission: 'Naval special operations and maritime counterterrorism support.', caps: ['Maritime special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 4, structure: 'Naval special forces units' }),
      org('National Emergency Management Agency', 'emergency-response', { parent: 'Ministry of the Interior and Safety', mission: 'Emergency management, disaster response and civil protection.', caps: ['Disaster response', 'Emergency coordination'], structure: 'National emergency management agency' })
    ]
  },
  [ID.IDN]: {
    legal: 'hybrid',
    entities: [
      org('Indonesian National Police', 'national-police', { parent: 'Presidency', mission: 'National police service for public safety, criminal investigation and border-area policing.', caps: ['Community policing', 'Public-order policing', 'Border control'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'National police force' }),
      unit('Brigade Mobil (BRIMOB)', 'gendarmerie', { parent: 'Indonesian National Police', est: 1946, mission: 'Paramilitary police unit for public-order and high-risk operations.', caps: ['Public-order operations', 'High-risk police response'], resp: ['public-order', 'tactical-response', 'critical-infrastructure-protection'], training: 4, recruit: 4, equip: 4, structure: 'Mobile brigade corps' }),
      org('State Intelligence Agency (BIN)', 'intelligence', { parent: 'Presidency', mission: 'National intelligence coordination and analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence agency' }),
      unit('Kopassus', 'military-sof', { parent: 'Indonesian Army', est: 1952, mission: 'Army special forces and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 4, equip: 4, structure: 'Army special forces command' }),
      org('National Disaster Management Authority (BNPB)', 'emergency-response', { parent: 'Presidency', est: 2008, mission: 'Disaster-management coordination and emergency response.', caps: ['Disaster coordination', 'Emergency response'], structure: 'National disaster-management agency' })
    ]
  },
  [ID.PHL]: {
    legal: 'democratic',
    entities: [
      org('Philippine National Police (PNP)', 'national-police', { parent: 'Department of the Interior and Local Government', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Criminal investigations'], structure: 'National police force' }),
      org('Philippine Coast Guard', 'border-security', { parent: 'Department of Transportation', est: 1967, mission: 'Maritime security, coastal law enforcement and maritime safety.', caps: ['Maritime security', 'Coastal enforcement'], responsibilities: ['maritime-security', 'public-safety'], jurisdiction: 'maritime', structure: 'National coast guard' }),
      unit('Special Action Force (SAF)', 'special-police', { parent: 'Philippine National Police', est: 1983, mission: 'Police special operations and counterterrorism support.', caps: ['High-risk police intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Special police force' }),
      org('National Bureau of Investigation (NBI)', 'criminal-investigation', { parent: 'Department of Justice', est: 1936, mission: 'National investigative agency for serious crimes.', caps: ['Serious crime investigations', 'Financial crime analysis'], responsibilities: ['criminal-investigation', 'organized-crime', 'financial-crimes'], structure: 'National investigative bureau' }),
      org('National Intelligence Coordinating Agency (NICA)', 'intelligence', { parent: 'Office of the President', mission: 'Intelligence coordination and national threat assessment.', caps: ['Threat assessment', 'Counterintelligence coordination'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Intelligence coordinating agency' }),
      unit('AFP Special Operations Command (SOCOM)', 'military-sof', { parent: 'Armed Forces of the Philippines', mission: 'Joint military special operations command.', caps: ['Joint special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 4, recruit: 4, equip: 4, structure: 'Unified special operations command' }),
      org('Office of Civil Defense', 'emergency-response', { parent: 'Department of National Defense', mission: 'Civil-defence and disaster-response coordination.', caps: ['Disaster response', 'Emergency coordination'], structure: 'National civil-defence office' })
    ]
  },
  [ID.SGP]: {
    legal: 'democratic',
    entities: [
      org('Singapore Police Force', 'national-police', { parent: 'Ministry of Home Affairs', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Criminal investigations'], structure: 'National police force' }),
      unit('Police Coast Guard', 'border-security', { parent: 'Singapore Police Force', mission: 'Maritime policing, coastal security and border-area maritime enforcement.', caps: ['Maritime security', 'Coastal patrol'], responsibilities: ['maritime-security', 'border-control', 'public-safety'], jurisdiction: 'maritime', training: 4, recruit: 4, equip: 4, structure: 'Maritime policing unit of the national police' }),
      unit('Special Tactics and Rescue (STAR)', 'counterterrorism', { parent: 'Singapore Police Force', mission: 'Police tactical and counterterrorism response.', caps: ['Counterterrorism intervention', 'Hostage rescue'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'Special tactics and rescue unit' }),
      org('Internal Security Department (ISD)', 'intelligence', { parent: 'Ministry of Home Affairs', mission: 'Internal security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Internal security agency' }),
      org('Singapore Civil Defence Force (SCDF)', 'emergency-response', { parent: 'Ministry of Home Affairs', mission: 'Firefighting, rescue and emergency medical response.', caps: ['Fire and rescue', 'Emergency response'], structure: 'National civil-defence force' })
    ]
  },
  [ID.MYS]: {
    legal: 'hybrid',
    entities: [
      org('Royal Malaysia Police (PDRM)', 'national-police', { parent: 'Ministry of Home Affairs', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police force' }),
      unit('Marine Police', 'border-security', { parent: 'Royal Malaysia Police', mission: 'Maritime policing and coastal border security.', caps: ['Maritime security', 'Coastal enforcement'], responsibilities: ['maritime-security', 'border-control', 'public-safety'], jurisdiction: 'maritime', training: 4, recruit: 4, equip: 4, structure: 'Marine policing department of the national police' }),
      unit('Pasukan Gerakan Khas (PGK)', 'special-police', { parent: 'Royal Malaysia Police', mission: 'Police special operations and counterterrorism support.', caps: ['High-risk police intervention', 'Counterterrorism support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Police special operations command' }),
      org('Special Branch', 'intelligence', { parent: 'Royal Malaysia Police', mission: 'Security intelligence and counterintelligence within the police service.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Police intelligence department' }),
      org('Malaysian Anti-Corruption Commission (MACC)', 'criminal-investigation', { parent: 'Prime Minister’s Department', mission: 'Anti-corruption investigation and prevention.', caps: ['Anti-corruption investigations', 'Financial crime analysis'], responsibilities: ['anti-corruption', 'criminal-investigation', 'financial-crimes'], structure: 'National anti-corruption commission' }),
      org('Malaysia Civil Defence Force', 'emergency-response', { parent: 'Ministry of Home Affairs', mission: 'Civil-defence and disaster-response operations.', caps: ['Disaster response', 'Emergency support'], structure: 'Civil-defence force' })
    ]
  },
  [ID.THA]: {
    legal: 'hybrid',
    entities: [
      org('Royal Thai Police', 'national-police', { parent: 'Prime Minister’s Office', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police service' }),
      org('Border Patrol Police', 'border-security', { parent: 'Royal Thai Police', mission: 'Border-area policing and security support.', caps: ['Border security', 'Rural public safety'], jurisdiction: 'border', structure: 'Border police organisation' }),
      org('Department of Special Investigation (DSI)', 'criminal-investigation', { parent: 'Ministry of Justice', est: 2002, mission: 'Special investigations of complex and serious crime.', caps: ['Serious crime investigations', 'Financial crime analysis'], responsibilities: ['criminal-investigation', 'organized-crime', 'financial-crimes'], structure: 'Special investigative department' }),
      org('National Intelligence Agency', 'intelligence', { parent: 'Prime Minister’s Office', mission: 'National intelligence and security analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence agency' }),
      unit('Royal Thai Army Special Warfare Command', 'military-sof', { parent: 'Royal Thai Army', mission: 'Army special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Special warfare command' }),
      org('Department of Disaster Prevention and Mitigation', 'emergency-response', { parent: 'Ministry of Interior', mission: 'Disaster prevention, mitigation and emergency coordination.', caps: ['Disaster response', 'Emergency coordination'], structure: 'National disaster-mitigation department' })
    ]
  },
  [ID.VNM]: {
    legal: 'authoritarian',
    entities: [
      org('Vietnam People’s Public Security', 'national-police', { parent: 'Ministry of Public Security', mission: 'National police and public-security administration, including state security, counterterrorism and security intelligence.', caps: ['Public-order policing', 'Criminal investigations', 'Counterterrorism', 'Threat assessment'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'counterterrorism', 'threat-assessment', 'counterintelligence'], structure: 'Public-security ministry' }),
      unit('Mobile Police', 'special-police', { parent: 'Ministry of Public Security', mission: 'Mobile police for public-order and high-risk security tasks.', caps: ['Public-order operations', 'High-risk response support'], resp: ['public-order', 'tactical-response', 'critical-infrastructure-protection'], training: 4, recruit: 4, equip: 4, structure: 'Mobile police command' }),
      org('Vietnam Border Guard', 'border-security', { parent: 'Ministry of National Defence', est: 1959, mission: 'Land and maritime border security and management.', caps: ['Border security', 'Coastal enforcement'], jurisdiction: 'border', structure: 'Border guard force' }),
      unit('Vietnam People’s Army Special Operations Forces', 'military-sof', { parent: 'Vietnam People’s Army', mission: 'Army special operations and reconnaissance support.', caps: ['Special operations', 'Reconnaissance'], resp: ['special-operations', 'border-defense'], training: 5, recruit: 5, equip: 4, structure: 'Army special forces units' }),
      org('Vietnam Disaster and Dyke Management Authority', 'emergency-response', { parent: 'Ministry of Agriculture and Environment', mission: 'Disaster management and flood-protection coordination.', caps: ['Disaster coordination', 'Flood emergency response'], structure: 'Disaster-management authority' })
    ]
  },
  [ID.AUS]: {
    legal: 'democratic',
    entities: [
      org('Australian Federal Police (AFP)', 'national-police', { parent: 'Attorney-General’s Department', est: 1979, mission: 'Federal policing, serious crime investigations and protective security.', caps: ['Federal criminal investigations', 'Protective security'], structure: 'National federal police' }),
      org('Australian Border Force', 'border-security', { parent: 'Department of Home Affairs', est: 2015, mission: 'Border control, customs enforcement and border security.', caps: ['Border control', 'Customs enforcement'], jurisdiction: 'border', structure: 'National border and customs agency' }),
      unit('Tactical Assault Group (TAG)', 'counterterrorism', { parent: 'Australian Defence Force and state police', mission: 'National counterterrorism tactical response coordination.', caps: ['Counterterrorism intervention', 'Hostage rescue support'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 5, structure: 'National police-military tactical capability' }),
      org('Australian Security Intelligence Organisation (ASIO)', 'intelligence', { parent: 'Attorney-General’s Department', est: 1949, mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Security intelligence organisation' }),
      org('Australian Secret Intelligence Service (ASIS)', 'intelligence', { parent: 'Department of Foreign Affairs and Trade', est: 1952, mission: 'Foreign intelligence collection and analysis.', caps: ['Foreign intelligence analysis', 'Strategic warning'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Foreign intelligence service' }),
      unit('Special Air Service Regiment (SASR)', 'military-sof', { parent: 'Australian Army', est: 1957, mission: 'Army special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Special forces regiment' }),
      unit('2nd Commando Regiment', 'military-sof', { parent: 'Australian Army', est: 2008, mission: 'Army special operations and tactical support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 5, structure: 'Special forces regiment' }),
      org('Emergency Management Australia', 'emergency-response', { parent: 'Department of Home Affairs', mission: 'National emergency-management coordination.', caps: ['Disaster coordination', 'Emergency response'], structure: 'National emergency-management agency' })
    ]
  },
  [ID.NZL]: {
    legal: 'democratic',
    entities: [
      org('New Zealand Police', 'national-police', { parent: 'Ministry of Police', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Criminal investigations'], structure: 'National police service' }),
      org('New Zealand Customs Service', 'border-security', { parent: 'New Zealand Government', mission: 'Customs administration, border control and border security.', caps: ['Border control', 'Customs enforcement'], jurisdiction: 'border', structure: 'National customs and border agency' }),
      org('New Zealand Security Intelligence Service (NZSIS)', 'intelligence', { parent: 'Department of the Prime Minister and Cabinet', est: 1956, mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Security intelligence service' }),
      unit('New Zealand Special Air Service (NZSAS)', 'military-sof', { parent: 'New Zealand Defence Force', est: 1955, mission: 'Special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 4, structure: 'Special forces unit' }),
      org('Fire and Emergency New Zealand', 'emergency-response', { est: 2017, mission: 'Firefighting, rescue and emergency response.', caps: ['Fire and rescue', 'Emergency response'], structure: 'National fire and emergency service' })
    ]
  },
  [ID.CAN]: {
    legal: 'democratic',
    entities: [
      org('Royal Canadian Mounted Police (RCMP)', 'national-police', { parent: 'Public Safety Canada', est: 1873, mission: 'Federal policing, national security investigations and contract policing.', caps: ['Federal policing', 'National security investigations'], structure: 'National federal police service' }),
      org('Canada Border Services Agency (CBSA)', 'border-security', { parent: 'Public Safety Canada', est: 2003, mission: 'Border services, customs and immigration enforcement at ports of entry.', caps: ['Border control', 'Customs enforcement'], jurisdiction: 'border', structure: 'Federal border services agency' }),
      unit('Emergency Response Team (ERT)', 'special-police', { parent: 'Royal Canadian Mounted Police', mission: 'Federal police tactical intervention and high-risk response.', caps: ['High-risk intervention', 'Tactical support'], resp: ['tactical-response', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Federal police tactical teams' }),
      org('Canadian Security Intelligence Service (CSIS)', 'intelligence', { parent: 'Public Safety Canada', est: 1984, mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Security intelligence service' }),
      org('Communications Security Establishment (CSE)', 'intelligence', { parent: 'Department of National Defence', est: 1946, mission: 'Cybersecurity and signals-intelligence analysis.', caps: ['Cybersecurity threat analysis', 'Signals intelligence'], responsibilities: ['threat-assessment', 'counterintelligence', 'cyber-defense'], structure: 'National cyber and signals intelligence agency' }),
      unit('Joint Task Force 2 (JTF2)', 'military-sof', { parent: 'Canadian Special Operations Forces Command', est: 1993, mission: 'Special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 5, structure: 'Special operations unit' }),
      unit('Canadian Special Operations Regiment (CSOR)', 'military-sof', { parent: 'Canadian Special Operations Forces Command', est: 2006, mission: 'Special operations in support of Canadian forces and civil authorities.', caps: ['Special operations', 'Special reconnaissance'], resp: ['special-operations', 'counterterrorism'], training: 4, recruit: 4, equip: 4, structure: 'Special operations regiment' }),
      org('Public Safety Canada', 'emergency-response', { parent: 'Government of Canada', mission: 'Federal emergency management and public-safety coordination.', caps: ['Emergency coordination', 'Disaster response'], structure: 'Federal public-safety department' })
    ]
  },
  [ID.MEX]: {
    legal: 'hybrid',
    entities: [
      org('Guardia Nacional', 'gendarmerie', { parent: 'Secretariat of Security and Citizen Protection', est: 2019, mission: 'National guard for public safety, public order and rural security.', caps: ['Public safety', 'Public-order support'], responsibilities: ['public-order', 'public-safety', 'border-control'], structure: 'National guard force' }),
      org('Fiscalía General de la República (FGR)', 'criminal-investigation', { parent: 'Attorney General’s Office', mission: 'Federal criminal investigation and prosecution support.', caps: ['Federal criminal investigations', 'Organized-crime investigations'], responsibilities: ['criminal-investigation', 'organized-crime'], structure: 'Federal investigative prosecutor’s office' }),
      org('National Intelligence Centre (CNI)', 'intelligence', { parent: 'Secretariat of Security and Citizen Protection', mission: 'Civilian intelligence and national threat assessment.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Civilian intelligence agency' }),
      unit('Fuerzas Especiales (FES)', 'military-sof', { parent: 'Mexican Navy', mission: 'Naval special operations and counterterrorism support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism', 'hostage-rescue'], training: 5, recruit: 5, equip: 4, structure: 'Naval special forces units' }),
      unit('GAFE', 'military-sof', { parent: 'Mexican Army', mission: 'Army special forces operations and support.', caps: ['Special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 4, recruit: 4, equip: 4, structure: 'Army special forces groups' }),
      org('National Civil Protection Coordination', 'emergency-response', { parent: 'Secretariat of Security and Citizen Protection', mission: 'Civil-protection and disaster-response coordination.', caps: ['Disaster response', 'Emergency coordination'], structure: 'National civil-protection agency' })
    ]
  },
  [ID.BRA]: {
    legal: 'democratic',
    entities: [
      org('Polícia Federal', 'criminal-investigation', { parent: 'Ministry of Justice and Public Security', mission: 'Federal criminal police for serious and cross-state crime, including border policing and immigration control.', caps: ['Federal criminal investigations', 'Organized-crime investigations', 'Border policing'], responsibilities: ['criminal-investigation', 'organized-crime', 'anti-corruption', 'border-control'], structure: 'Federal investigative police' }),
      org('State Military Police (Polícia Militar)', 'gendarmerie', { parent: 'State governments', mission: 'State-level uniformed police responsible for visible public-order policing, community policing and public safety.', caps: ['Public-order policing', 'Community policing', 'Traffic safety'], responsibilities: ['public-order', 'community-policing', 'public-safety', 'traffic-safety'], structure: 'State military police forces' }),
      unit('Comando de Operações Táticas (COT)', 'counterterrorism', { parent: 'Polícia Federal', est: 1987, mission: 'Federal police tactical and counterterrorism response.', caps: ['High-risk federal intervention', 'Counterterrorism support'], resp: ['counterterrorism', 'hostage-rescue', 'tactical-response'], training: 5, recruit: 5, equip: 4, structure: 'Federal tactical operations command' }),
      unit('Batalhão de Operações Policiais Especiais (BOPE)', 'special-police', { parent: 'Rio de Janeiro Military Police', est: 1978, mission: 'State military-police special operations unit.', caps: ['High-risk police operations', 'Special police response'], resp: ['tactical-response', 'hostage-rescue', 'public-order'], training: 4, recruit: 4, equip: 4, structure: 'State special police battalion' }),
      org('Agência Brasileira de Inteligência (ABIN)', 'intelligence', { parent: 'Institutional Security Cabinet', est: 1999, mission: 'National intelligence and counterintelligence coordination.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence agency' }),
      org('Receita Federal do Brasil (Federal Revenue Service)', 'border-security', { parent: 'Ministry of Finance', mission: 'Customs administration and customs enforcement at borders and ports.', caps: ['Customs enforcement', 'Border customs control'], responsibilities: ['customs'], jurisdiction: 'border', structure: 'Federal customs and revenue administration' }),
      unit('GRUMEC', 'military-sof', { parent: 'Brazilian Navy', mission: 'Naval special operations and maritime counterterrorism support.', caps: ['Maritime special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 5, equip: 4, structure: 'Naval combat divers group' }),
      org('National Civil Defence', 'emergency-response', { parent: 'Ministry of Integration and Regional Development', mission: 'Civil-defence and disaster-response coordination.', caps: ['Disaster response', 'Emergency coordination'], structure: 'National civil-defence secretariat' })
    ]
  },
  [ID.ARG]: {
    legal: 'democratic',
    entities: [
      org('Policía Federal Argentina', 'national-police', { parent: 'Ministry of Security', mission: 'Federal police service for public safety and federal investigations.', caps: ['Federal policing', 'Criminal investigations'], structure: 'Federal police force' }),
      org('Gendarmería Nacional Argentina', 'gendarmerie', { parent: 'Ministry of Security', est: 1938, mission: 'Border security and territorial policing.', caps: ['Border security', 'Territorial policing'], structure: 'National gendarmerie' }),
      org('Prefectura Naval Argentina', 'border-security', { parent: 'Ministry of Security', est: 1810, mission: 'Maritime safety and security along inland and coastal waters.', caps: ['Maritime security', 'Coastal safety'], jurisdiction: 'maritime', structure: 'Maritime security service' }),
      unit('Grupo Especial de Operaciones Federales (GEOF)', 'special-police', { parent: 'Policía Federal Argentina', mission: 'Federal police special operations and high-risk intervention.', caps: ['High-risk intervention', 'Hostage rescue support'], resp: ['tactical-response', 'counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 4, structure: 'Federal special operations group' }),
      org('Secretaría de Inteligencia del Estado (SIDE)', 'intelligence', { parent: 'Presidency', mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence secretariat' })
    ]
  },
  [ID.CHL]: {
    legal: 'democratic',
    entities: [
      org('Carabineros de Chile', 'gendarmerie', { parent: 'Ministry of the Interior and Public Security', est: 1927, mission: 'National police and public-order force with military-style organisation.', caps: ['Public-order policing', 'Public safety'], structure: 'National police force' }),
      org('Policía de Investigaciones de Chile (PDI)', 'criminal-investigation', { parent: 'Ministry of the Interior and Public Security', mission: 'Criminal investigative police service.', caps: ['Criminal investigations', 'Organized-crime investigations'], responsibilities: ['criminal-investigation', 'organized-crime', 'financial-crimes'], structure: 'National investigative police' }),
      unit('Grupo de Operaciones Policiales Especiales (GOPE)', 'special-police', { parent: 'Carabineros de Chile', mission: 'Special police operations and high-risk intervention.', caps: ['High-risk police intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue', 'public-order'], training: 4, recruit: 4, equip: 4, structure: 'Special police operations group' }),
      org('Agencia Nacional de Inteligencia (ANI)', 'intelligence', { parent: 'Presidency', est: 2004, mission: 'National intelligence coordination and threat assessment.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence agency' })
    ]
  },
  [ID.COL]: {
    legal: 'democratic',
    entities: [
      org('Policía Nacional de Colombia', 'national-police', { parent: 'Ministry of National Defence', est: 1891, mission: 'National police force for public safety and criminal investigation.', caps: ['Community policing', 'Public safety'], structure: 'National police force' }),
      org('Migración Colombia', 'border-security', { parent: 'National Government of Colombia', mission: 'Migration authority responsible for border control and immigration enforcement.', caps: ['Border control', 'Immigration enforcement'], responsibilities: ['border-control', 'customs'], jurisdiction: 'border', structure: 'National migration authority' }),
      unit('GAULA', 'special-police', { parent: 'Policía Nacional de Colombia', mission: 'Anti-kidnapping and extortion response units.', caps: ['Kidnapping response coordination', 'Protective investigation support'], resp: ['tactical-response', 'hostage-rescue', 'criminal-investigation'], training: 4, recruit: 4, equip: 4, structure: 'Regional anti-kidnapping units' }),
      unit('DIJIN', 'criminal-investigation', { parent: 'Policía Nacional de Colombia', mission: 'Central criminal investigation directorate.', caps: ['Criminal investigations', 'Organized-crime investigations'], resp: ['criminal-investigation', 'organized-crime', 'financial-crimes'], training: 4, recruit: 4, equip: 4, structure: 'Central investigative directorate' }),
      org('Dirección Nacional de Inteligencia (DNI)', 'intelligence', { parent: 'Presidency', est: 2011, mission: 'National intelligence and counterintelligence coordination.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence directorate' }),
      unit('Comando Conjunto de Operaciones Especiales', 'military-sof', { parent: 'Colombian Military Forces', mission: 'Joint special operations command.', caps: ['Joint special operations', 'Counterterrorism support'], resp: ['special-operations', 'counterterrorism'], training: 5, recruit: 4, equip: 4, structure: 'Joint special operations command' })
    ]
  },
  [ID.IRN]: {
    legal: 'authoritarian',
    entities: [
      org('Law Enforcement Command (NAJA)', 'national-police', { parent: 'Ministry of Interior', est: 1991, mission: 'National police and public-security enforcement, including border policing.', caps: ['Public-order policing', 'Criminal investigations', 'Border policing'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'National law-enforcement command' }),
      org('Ministry of Intelligence', 'intelligence', { parent: 'Government of Iran', est: 1984, mission: 'Domestic security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence ministry' }),
      org('Iranian Red Crescent', 'emergency-response', { parent: 'Non-governmental humanitarian society', est: 1922, mission: 'Disaster relief and emergency humanitarian response.', caps: ['Disaster relief', 'Emergency response'], structure: 'National humanitarian society' })
    ]
  },
  [ID.SAU]: {
    legal: 'authoritarian',
    entities: [
      org('Ministry of Interior Police', 'national-police', { parent: 'Ministry of Interior', mission: 'National police and public-security operations.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National interior police' }),
      org('General Directorate of Border Guard', 'border-security', { parent: 'Ministry of Interior', mission: 'Land and maritime border security and border control.', caps: ['Border control', 'Maritime security'], jurisdiction: 'border', structure: 'National border guard directorate' }),
      org('Saudi Arabian National Guard', 'gendarmerie', { parent: 'Ministry of the National Guard', mission: 'Internal security and critical-site protection force.', caps: ['Internal security', 'Critical infrastructure protection'], responsibilities: ['public-order', 'critical-infrastructure-protection', 'public-safety'], structure: 'National guard force' }),
      org('General Intelligence Presidency (GIP)', 'intelligence', { parent: 'Presidency', mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence service' }),
      org('Saudi Civil Defence', 'emergency-response', { parent: 'Ministry of Interior', mission: 'Firefighting, rescue and civil-protection response.', caps: ['Fire and rescue', 'Disaster response'], structure: 'National civil-defence service' })
    ]
  },
  [ID.ARE]: {
    legal: 'authoritarian',
    entities: [
      org('Ministry of Interior Police', 'national-police', { parent: 'Ministry of Interior', mission: 'Federal and emirate police services for public safety and border control.', caps: ['Public safety', 'Criminal investigations', 'Border control'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'Federal and local police forces' }),
      org('State Security Apparatus', 'intelligence', { parent: 'Federal Government', mission: 'Domestic state-security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'State security agency' }),
      org('UAE Civil Defence', 'emergency-response', { parent: 'Ministry of Interior', mission: 'Firefighting, rescue and emergency response.', caps: ['Fire and rescue', 'Disaster response'], structure: 'Civil-defence service' })
    ]
  },
  [ID.MAR]: {
    legal: 'hybrid',
    entities: [
      org('Direction Générale de la Sûreté Nationale (DGSN)', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service for public safety and criminal investigation.', caps: ['Public-order policing', 'Criminal investigations'], structure: 'National police directorate' }),
      org('Royal Gendarmerie', 'gendarmerie', { parent: 'Ministry of the Interior and Ministry of Defence', mission: 'Territorial and border policing with military status.', caps: ['Territorial policing', 'Border security'], structure: 'National gendarmerie' }),
      org('Direction de la Surveillance du Territoire (DST)', 'intelligence', { parent: 'DGSN', mission: 'Domestic security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'Internal security directorate' }),
      org('Protection Civile', 'emergency-response', { parent: 'Ministry of the Interior', mission: 'Civil protection, firefighting and emergency response.', caps: ['Fire and rescue', 'Disaster response'], structure: 'National civil-protection service' })
    ]
  },
  [ID.DZA]: {
    legal: 'hybrid',
    entities: [
      org('Sûreté Nationale', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service for public safety and criminal investigation.', caps: ['Public safety', 'Criminal investigations'], structure: 'National police directorate' }),
      org('Gendarmerie Nationale', 'gendarmerie', { parent: 'Ministry of National Defence', mission: 'Territorial and border policing with military status.', caps: ['Territorial policing', 'Border security'], structure: 'National gendarmerie' }),
      org('Département du Renseignement et de la Sécurité (DRS)', 'intelligence', { parent: 'Presidency', mission: 'National intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence department' }),
      unit('Groupe d’Intervention Spécial (GIS)', 'special-police', { parent: 'Sûreté Nationale', mission: 'Police special intervention and hostage-rescue support.', caps: ['High-risk intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue', 'counterterrorism'], training: 4, recruit: 4, equip: 4, structure: 'Special intervention group' }),
      org('Protection Civile', 'emergency-response', { parent: 'Ministry of the Interior', mission: 'Civil protection and emergency response.', caps: ['Fire and rescue', 'Disaster response'], structure: 'National civil-protection service' })
    ]
  },
  [ID.ETH]: {
    legal: 'authoritarian',
    entities: [
      org('Ethiopian Federal Police', 'national-police', { parent: 'Federal Police Commission', mission: 'Federal police service for public safety, criminal investigation and border-area policing.', caps: ['Public-order policing', 'Criminal investigations', 'Border policing'], responsibilities: ['public-order', 'community-policing', 'criminal-investigation', 'public-safety', 'traffic-safety', 'border-control'], structure: 'Federal police commission' }),
      org('National Intelligence and Security Service (NISS)', 'intelligence', { parent: 'Federal Government', mission: 'National security intelligence and counterterrorism analysis.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National intelligence service' })
    ]
  },
  [ID.GHA]: {
    legal: 'democratic',
    entities: [
      org('Ghana Police Service', 'national-police', { parent: 'Ministry of the Interior', mission: 'National police service for public safety and criminal investigation.', caps: ['Community policing', 'Criminal investigations'], structure: 'National police service' }),
      org('Ghana Immigration Service', 'border-security', { parent: 'Ministry of the Interior', mission: 'Border control, immigration enforcement and border management.', caps: ['Border control', 'Immigration enforcement'], responsibilities: ['border-control'], jurisdiction: 'border', structure: 'National immigration and border control service' }),
      org('Bureau of National Investigations (BNI)', 'intelligence', { parent: 'Ministry of National Security', mission: 'Domestic security intelligence and counterintelligence.', caps: ['Threat assessment', 'Counterintelligence'], responsibilities: ['threat-assessment', 'counterintelligence'], structure: 'National investigative security bureau' }),
      org('Ghana National Fire Service', 'emergency-response', { parent: 'Ministry of the Interior', mission: 'Firefighting, rescue and emergency response.', caps: ['Fire and rescue', 'Emergency response'], structure: 'National fire service' })
    ]
  }
};

const TYPE_DEFAULTS = INSTITUTION_TYPES;

function normalizeEntity(countryId, source, raw, index) {
  const typeMeta = TYPE_DEFAULTS[raw.type] || TYPE_DEFAULTS['national-police'];
  const slug = String(raw.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  const trainingLevel = raw.training ?? (raw.kind === 'unit' ? 4 : 3);
  const recruitmentLevel = raw.recruit ?? (raw.kind === 'unit' ? 4 : 3);
  const equipmentLevel = raw.equip ?? (raw.kind === 'unit' ? 4 : 3);
  const baseReadiness = raw.readiness ?? Math.min(88, typeMeta.readinessBase + (raw.kind === 'unit' ? 4 : 0));
  return {
    id: `${countryId}:${index}:${slug}`,
    name: raw.name,
    type: raw.type,
    kind: raw.kind || 'institution',
    categoryLabel: typeMeta.label,
    parent: raw.parent || null,
    establishedYear: raw.est ?? null,
    mission: raw.mission || 'General mandate as publicly described for this organisation.',
    capabilities: [...(raw.caps || [])],
    structureSummary: raw.structure || 'Publicly documented organisational structure is summarised at a high level.',
    annualCostEstimate: raw.annualCostEstimate ?? null,
    annualCostNote: raw.annualCostEstimate != null ? 'Credible public estimate supplied in scenario data.' : COST_NOTE,
    recruitmentRequirement: RECRUIT_TEXT(recruitmentLevel),
    trainingRequirement: TRAINING_TEXT(trainingLevel),
    responsibilities: [...(raw.resp || raw.responsibilities || typeMeta.responsibilities)],
    jurisdiction: raw.jurisdiction || typeMeta.jurisdiction,
    source: source === 'public-baseline' ? 'Publicly documented structure (compiled public summaries)' : 'Modeled structure based on national regime, region and capacity data',
    sourceType: source,
    establishedYearNote: raw.est == null ? 'Establishment year not included where not confidently documented.' : null,
    readiness: baseReadiness,
    baseReadiness,
    trainingLevel,
    recruitmentLevel,
    equipmentLevel,
    costGdpShare: raw.costGdpShare ?? typeMeta.costGdpShare,
    custom: false,
    status: 'active',
    createdMonth: null,
    activationConditions: raw.activationConditions || (raw.type === 'military-sof' ? 'Exceptional legal authorization only; not available for ordinary policing.' : 'Lawful tasking under parent institution authority.'),
    limitations: [...(raw.limitations || [
      'no-political-policing',
      ...(['national-police', 'criminal-investigation', 'organized-crime', 'intelligence', 'counterterrorism', 'special-police', 'protective-security', 'gendarmerie', 'border-security'].includes(raw.type) ? ['judicial-warrant-required', 'proportional-force-only'] : []),
      'civilian-oversight',
      ...(raw.type === 'military-sof' ? ['exceptional-authorization-only', 'no-domestic-military-ops'] : [])
    ])],
    oversightAuthority: raw.oversightAuthority || (raw.type === 'military-sof' ? 'Defence ministry and executive with legislative notification' : 'Interior ministry and independent civilian oversight body'),
    budgetShare: null,
    lastFundedMonth: null,
    fundingStatus: 'adequate',
    efficiency: null,
    readinessHistory: []
  };
}

function buildModeledStructure(countryId, countryName, legalCode) {
  const name = countryName || `Country ${countryId}`;
  const legal = legalCode || 'hybrid';
  const raw = [
    org(`${name} National Police Service`, 'national-police', { parent: 'Ministry of Interior', mission: `National police service of ${name} responsible for public safety and criminal investigation.` }),
    org(`${name} Criminal Investigation Bureau`, 'criminal-investigation', { parent: `${name} National Police Service`, mission: 'Criminal investigations and serious-crime analysis.' }),
    org(`${name} Border Security Agency`, 'border-security', { parent: 'Ministry of Interior', mission: 'Border management and border-area security.', jurisdiction: 'border' }),
    org(`${name} Emergency Response Agency`, 'emergency-response', { parent: 'Ministry of Interior', mission: 'Civil protection, rescue and emergency response coordination.' }),
    org(`${name} National Intelligence Service`, 'intelligence', { parent: 'Office of the Head of Government', mission: 'National threat assessment, counterintelligence and security intelligence.' })
  ];
  if (legal !== 'democratic' || countryId.charCodeAt(countryId.length - 1) % 2 === 0) {
    raw.push(org(`${name} Gendarmerie`, 'gendarmerie', { parent: 'Ministry of Interior and Ministry of Defence', mission: 'Territorial policing and border security with military status.', responsibilities: ['public-order', 'border-control', 'rural-policing', 'public-safety'] }));
  }
  raw.push(unit(`${name} Special Intervention Unit`, 'special-police', { parent: `${name} National Police Service`, mission: 'High-risk police intervention and hostage-rescue support under lawful authorization.', caps: ['High-risk police intervention', 'Hostage rescue support'], resp: ['tactical-response', 'hostage-rescue'], training: 3, recruit: 3, equip: 3 }));
  if (legal !== 'democratic' || countryId.charCodeAt(countryId.length - 1) % 3 === 0) {
    raw.push(unit(`${name} Counterterrorism Unit`, 'counterterrorism', { parent: `${name} National Police Service`, mission: 'Counterterrorism response and threat coordination.', caps: ['Counterterrorism intervention', 'Threat coordination'], resp: ['counterterrorism', 'hostage-rescue'], training: 4, recruit: 4, equip: 3 }));
  }
  raw.push(unit(`${name} Special Operations Forces`, 'military-sof', { parent: `${name} Armed Forces`, mission: 'Military special operations under exceptional legal authorization.', caps: ['Special operations', 'Border defence support'], resp: ['special-operations', 'border-defense'], training: 4, recruit: 4, equip: 3 }));
  return raw.map((item, index) => normalizeEntity(countryId, 'modeled-template', item, index));
}

export function resolveLegalFrameworkCode(country, storedCode = null) {
  const regime = country?.government?.regimeClassification;
  if (regime === 'Liberal democracy' || regime === 'Electoral democracy') return 'democratic';
  if (regime === 'Closed autocracy') return 'authoritarian';
  if (regime === 'Electoral autocracy') return 'hybrid';
  if (storedCode && LEGAL_FRAMEWORKS[storedCode]) return storedCode;
  const curated = STRUCTURES[String(country?.id)];
  if (curated?.legal) return curated.legal;
  return 'hybrid';
}

export function getLegalFramework(country, storedCode = null) {
  const code = resolveLegalFrameworkCode(country, storedCode);
  return LEGAL_FRAMEWORKS[code] || LEGAL_FRAMEWORKS.hybrid;
}

export function buildCountrySecurityStructure(countryId, countryName = '') {
  const key = String(countryId);
  const curated = STRUCTURES[key];
  if (curated) {
    const entities = curated.entities.map((item, index) => normalizeEntity(key, 'public-baseline', item, index));
    return {
      sourceType: 'public-baseline',
      sourceLabel: 'Publicly documented baseline structure',
      baseLegalFramework: curated.legal || 'hybrid',
      entities
    };
  }
  const legalCode = ['authoritarian', 'hybrid', 'democratic'][Number(key.replace(/\D/g, '').slice(-2) || 0) % 3];
  return {
    sourceType: 'modeled-template',
    sourceLabel: 'Modeled institutional template (no country-specific public baseline in dataset)',
    baseLegalFramework: legalCode,
    entities: buildModeledStructure(key, countryName, legalCode)
  };
}

export function getPublicUnitCatalog(countryId) {
  return STRUCTURES[String(countryId)]?.entities || [];
}

export const CURATED_COUNTRY_COUNT = Object.keys(STRUCTURES).length;
