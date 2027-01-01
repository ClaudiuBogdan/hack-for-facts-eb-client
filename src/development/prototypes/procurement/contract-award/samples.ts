/**
 * The awards the prototype shows (`&c=<key>`, the first by default), one per shape the page has to
 * hold, each read live from the API. Their buyers are public bodies and their
 * winners companies.
 */
export const SAMPLES = {
  autostrada: { id: 'elicitatie_api_pub:ca:100548706:106357678', label: 'Autostradă, asociere de firme străine, 7 oferte' },
  turn: { id: 'elicitatie_api_pub:ca:100649725:107972879', label: 'Reabilitare, asociere, preț modificat' },
  taxare: { id: 'elicitatie_api_pub:ca:100569319:106688211', label: 'Sistem informatic, o singură ofertă' },
  strazi: { id: 'elicitatie_api_pub:ca:100633613:107693621', label: 'Contract subsecvent, reparații de străzi' },
  medicamente: { id: 'elicitatie_api_pub:ca:100562914:106598682', label: 'Acord-cadru, medicamente, 13 loturi' },
  justitie: { id: 'elicitatie_api_pub:ca:100645680:107903365', label: 'Acord-cadru cu nouă comenzi, echipamente IT' },
  comanda: { id: 'elicitatie_api_pub:ca:100645680:107903364', label: 'O comandă din acel acord-cadru' },
  electricitate: { id: 'elicitatie_api_pub:ca:100621273:107504431', label: 'Fără titlu în SEAP, electricitate' },
} as const
