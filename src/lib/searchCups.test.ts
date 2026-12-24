import { describe, expect, it } from 'vitest';
import { searchCups } from './searchCups';
import type { CupEntry } from './types';

const c = (id: string, p: Partial<CupEntry>) => ({ id, method: 'filter', venueKind: 'independent', placeName: null, notes: [], origin: null, note: null, ...p }) as CupEntry;
const list = [
  c('1', { placeName: 'Kadıköy Kahvecisi', origin: 'Etiyopya Guji' }),
  c('2', { venueKind: 'home', note: 'Biraz acı oldu', notes: ['fruity'] }),
  c('3', { method: 'espresso', placeName: 'Çekirdek' }),
];
const ids = (q: string) => searchCups(list, q).map((e) => e.id);

describe('fincan araması', () => {
  it('boş aramada hepsi', () => expect(ids('  ')).toEqual(['1', '2', '3']));
  it('mekan: aksansız ve büyük harfle', () => expect(ids('KADIKOY')).toEqual(['1']));
  it('çekirdek, not, tat notu ve yöntem', () => {
    expect(ids('guji')).toEqual(['1']);
    expect(ids('aci')).toEqual(['2']);
    expect(ids('meyvemsi').length + ids('meyve').length).toBeGreaterThan(0);
    expect(ids('espresso')).toEqual(['3']);
  });
  it('kesme işareti önemsiz (iPhone ’, Android \')', () => {
    const w = [c('w', { placeName: 'Walter’s Coffee' })];
    for (const q of ["walter's", 'Walter’s', 'walters']) expect(searchCups(w, q)).toHaveLength(1);
  });
  it('her kelime geçmeli', () => {
    expect(ids('kadikoy etiyopya')).toEqual(['1']);
    expect(ids('kadikoy espresso')).toEqual([]);
  });
});
