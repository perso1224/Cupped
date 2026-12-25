import { tr } from '../i18n/tr';
import type { TastePlace } from './taste';
import type { Method } from './types';

/** Favorinin adı; yer ile yöntem ayrılamıyorsa ikisi birlikte: "Filtre · Petra" */
export function favoriteName(method: Method, place?: TastePlace): string {
  if (!place) return tr.methods[method];
  return tr.taste.at(tr.methods[method], place.kind === 'cafe' ? place.name : tr.taste.places[place.kind]);
}
