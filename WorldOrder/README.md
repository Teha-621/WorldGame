# World Order

An original global geopolitical strategy simulation, built in phases. The current slice includes the shared map, country identity/profile models, the adjustable clock and local save/load, fiscal and macroeconomic simulation, trade, diplomacy, and politics and population dynamics.

## Run

Requires Python 3 and an internet connection for the map libraries and atlas data loaded by the browser.

```sh
npm test
npm start
```

Open http://localhost:4173. The clock starts paused. Resume advances the simulation date; speed cycles through 1, 4, and 12 game days per real second. Economic effects are applied monthly to every country with complete source baselines.

## Interface

The left rail has nine sections; screens inside a section are switched with the tabs at the top of the window. The visual theme is in `theme.css`, map geometry and colouring fixes in `src/ui/map-fix.js`.

## Map architecture

- The browser loads one TopoJSON atlas, converts it once to a GeoJSON feature collection, validates it, then adds a single `L.GeoJSON` layer.
- Selection and ownership are keyed by ISO numeric country identifiers. Map mode changes will style that existing layer rather than build another copy.
- The current source is `world-atlas@2/countries-110m.json`, derived from Natural Earth Admin 0 at 1:110m. It is suitable for a global overview, but small islands and microstates are generalized or absent at this scale. This is a first-phase base layer, not a claim of cadastral precision or complete coverage of every recognized sovereign entity.
- The map library, conversion library, and data are delivered from jsDelivr/unpkg at runtime, so the first phase requires connectivity. Pinning and vendoring a reviewed, higher-resolution Natural Earth dataset is the next map-data hardening step.
- Natural Earth describes de facto boundaries by default. Some boundaries and status questions are politically contested; the game should expose its boundary policy and data date before adding ownership simulation.

The structural validator rejects empty datasets, duplicate ISO numeric identifiers, missing names, and invalid or empty Polygon/MultiPolygon geometries. TopoJSON's shared arc representation is kept as the single source and converted only once for display.

Country profiles use the World Bank country API and World Development Indicators for capital, region, income group, population, GDP, GDP per capita, and annual GDP growth. Economic observations display their reported year. Fields that are not sourced or simulated yet stay null and are labeled as not modeled; no starting values are fabricated. World Bank data is fetched on first country selection and cached in memory. An internet connection is required. Name aliases bridge map labels to World Bank names; unmatched IDs are left without metadata rather than guessed.

## Politics and population

Population baselines use World Bank population, annual growth, birth and death rates, net migration, age shares, urbanization, life expectancy, and labor-force observations. The model advances births, deaths, net migration, age cohorts, and workforce monthly where the required source rates exist; it leaves unsupported flows unsimulated. Family-support and migration controls alter scenario rates within bounded ranges. Workforce change has a small explicit effect on modeled GDP growth. V-Dem's regime classification is shown as a historical sourced category, while constitutional form, approval, stability, party support, election schedules and results, reforms, and protests are scenario state. World Bank Worldwide Governance Indicators provide historical political-stability and control-of-corruption estimates; these are displayed as sourced estimates, not current live measurements. Reform and election coefficients are game assumptions, not forecasts or claims about real electoral outcomes.

## Independent country AI

Each country government makes deterministic monthly decisions from its available economic, fiscal, labor-force, demographic, political, bilateral relationship, and interaction-history state. Governments with complete fiscal observations adjust taxes and spending under recession or debt stress and shift a small portion of ministry allocation toward welfare, healthcare, or infrastructure. They respond to population decline and labor-force pressure, pursue diplomacy through relationship thresholds, and may provide bounded foreign aid to a trusted partner in severe recession when their own modeled budget is in surplus. Decisions and reasons are saved per country; missing source baselines disable the decisions that depend on them. These are transparent game policies, not forecasts of real governments. The AI scans a cached monthly diplomacy index and limits each country to one external action per month.

## Campaign goals, crises, and military operations

New campaigns choose a country, start date, mission length, and one of two victory paths. Ascendancy compares each country's percentage GDP growth and rank movement, with stability as a small tie-breaker; the player wins by leading at the mission deadline. Dominance sets the initial top eight rival economies as great powers; successful military operations can subjugate them before the deadline. The mission score, baseline metrics, deadline, and subjugations are saved with the world.

World scenarios that affect the player can open a crisis card with a two-month response window. Each response displays an estimated success chance and any modeled cash cost; deterministic outcomes adjust growth, inflation, approval, and stability. Ignoring a card past its deadline escalates it. The fiscal model starts with a scenario treasury reserve of 2% of reported GDP, spends cash before comparable public debt, and sends surplus cash to debt repayment before rebuilding reserves. The reserve is an explicit game assumption, not a reported government cash balance.

## World events and national security

The event engine creates explicitly labeled deterministic scenario events and varies their exposure by measured trade dependence, urban share, age structure, and institutional state. Active events apply temporary growth, inflation, migration, mortality, political-stability, and security-pressure impulses; event impacts expire without changing sourced historical baselines. No generated crisis is presented as a report about a real country. The security model derives its monthly defense budget from the scenario's modeled ministry allocation when fiscal observations exist, tracks abstract readiness and defense infrastructure, and applies policy posture. Bilateral conflict requires hostile relations and cannot start under an active alliance or non-aggression pact. Conflicts affect relations, escalation, territorial-control proxy, readiness, and post-conflict recovery. A successful player military operation can end a conflict through modeled capitulation and transfer ownership in the simulation. This is a strategic abstraction without tactical military simulation.

## Interface and map views

The world, economy, politics and population, diplomacy, trade, and events/security views share the same country records and single Leaflet geometry layer. The map can visualize GDP, economic growth, population, natural-resource rents, trade exposure, diplomatic relations, alliances, scenario infrastructure, political stability, and active event exposure. Missing data receives a neutral map color and is not imputed. Natural-resource rents use the World Bank's total natural resources rents percentage of GDP indicator; this is a broad aggregate, not a catalog of individual deposits. The economy view shows coverage counts, aggregate observed GDP, source years, and editable scenario fiscal multipliers. Notifications reflect persisted world events. Responsive controls collapse onto the same simulation model on smaller screens.

The economic module uses World Bank GDP, real GDP growth, CPI inflation, unemployment, tax revenue/GDP, expense/GDP, and central-government debt/GDP indicators. Each observation keeps its own year. Countries without GDP, revenue, or expense observations are not simulated fiscally. A comparable debt stock is only initialized when GDP and debt ratios are reported for the same year. Tax and expenditure multipliers and the initial ministry allocation are policy choices for the scenario, not claims about each government's actual tax law or ministry budget. The deterministic response coefficients are deliberately visible in `src/economy.js`; this is a transparent strategy-game model, not an official forecast. USD output assumes a fixed exchange-rate proxy until the currency engine is built.

## Trade

Country merchandise imports and exports use World Bank observations with their reported years. Commodity rows use UN Comtrade public annual previews (2023). The app resolves numeric reporter codes through UN Comtrade's official reporter reference, since ISO-3 fields in preview rows can be empty. Global traded export/import weights act as supply/demand proxies; they do not represent total production or domestic consumption. World Bank Pink Sheet 2024 annual benchmark prices are used for crude oil, regional natural gas/coal, wheat, rice, aluminum, timber, copper, coffee, and cocoa. Customs unit values are shown separately for steel, rare earth metals, electronics, and industrial machinery. Electricity has trade values but no comparable global benchmark in this slice. National stockpiles remain unknown. Tariffs affect monthly import demand, customs revenue, merchandise balance, and global market prices. Bilateral trade agreements and sanctions are applied as explicit scenario friction multipliers because partner-level commodity flows are not modeled yet.

## Diplomacy

The diplomacy panel supports symmetric bilateral relations, opening embassies, deterministic agreement proposals (trade, economic partnership, non-aggression, alliance, and peace), summits, foreign aid, and reversible trade sanctions. Players can found organizations, invite countries when relations permit, and view a derived sphere-of-influence index. Active trade agreements reduce modeled tariff rates for both signatories; sanctions apply a broad trade-friction multiplier because bilateral commodity flows are not yet modeled at country-pair level. Aid moves the modeled fiscal balance and, where a comparable debt stock exists, changes donor and recipient debt accordingly. Relationships evolve monthly from embassy presence, active agreements, and sanctions; reputation, action history, and country memories are persisted in saves. Agreement thresholds and relationship response values are scenario rules, not measured national preferences. Country interest profiles are common defaults until the World AI phase adds differentiated, data-grounded decision policies.

## Clock and saves

The clock engine advances UTC calendar days independently of rendering. Save data uses a versioned localStorage envelope and contains the clock, per-country simulation models, ownership IDs, diplomacy/politics/population data held by those models, event and infrastructure state, and the current selection. Save validation checks the country ID set against the loaded atlas and rejects incompatible, incomplete, or malformed saves. Geometry is never written to a save and loading replaces simulation state while retaining the one in-memory map layer. Saves stay in this browser on this device.

## Source

Natural Earth Admin 0 country boundaries, distributed as TopoJSON by [world-atlas](https://github.com/topojson/world-atlas). Natural Earth data is public domain. The [World Bank Indicators API](https://datahelpdesk.worldbank.org/knowledgebase/articles/898599-indicator-api-queries) provides macroeconomic and demographic observations, with governance estimates from the [Worldwide Governance Indicators](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/GOV_WGI_CC_EST). Regime categories use [V-Dem data distributed through Our World in Data](https://ourworldindata.org/grapher/political-regime). Trade data comes from the [UN Comtrade public API](https://comtrade.un.org/en/api-docs) and benchmark prices from the [World Bank Pink Sheet](https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/world-bank-commodities-price-data-the-pink-sheet). The 1:110m data is deliberately low detail; use a larger-scale Admin 0 dataset before treating this map as final.
