import { describe, expect, it } from 'vitest';
import { campusState, campusSummary, placeOf, tidyCampus } from './campuses';

describe('campuses', () => {
  it('reads the state after the last comma, whatever the spelling of the federal territories', () => {
    expect(campusState('Kampus Induk, Melaka')).toBe('Melaka');
    expect(campusState('UTM Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur')).toBe('WP Kuala Lumpur');
    expect(campusState('Kampus Utama')).toBeNull();
  });

  it('tidies spacing before commas', () => {
    expect(tidyCampus('Universiti Malaya , Wilayah Persekutuan Kuala Lumpur')).toBe('Universiti Malaya, Wilayah Persekutuan Kuala Lumpur');
  });

  it('names one campus, counts several, and falls back to the entered state without any', () => {
    expect(campusSummary(['Kampus Serdang, Selangor'], null)).toMatchObject({ single: 'Kampus Serdang, Selangor', states: ['Selangor'] });
    const usm = campusSummary(['Kampus Induk, Pulau Pinang', 'Kampus Kejuruteraan, Pulau Pinang', 'Kampus Kesihatan, Kelantan'], null);
    expect(usm.list).toHaveLength(3);
    expect(usm.states).toEqual(['Pulau Pinang', 'Kelantan']);
    expect(usm.single).toBeNull();
    expect(campusSummary([], 'Johor').fallback).toBe('Johor');
  });
});

describe('placeOf', () => {
  it('gives the one state, or campuses and states counted', () => {
    expect(placeOf({ campuses: ['Kampus Induk, Melaka', 'Kampus Teknologi, Melaka'], state: null }, '{campuses} kampus · {states} negeri')).toBe('Melaka');
    expect(placeOf({ campuses: ['A, Johor', 'B, Wilayah Persekutuan Kuala Lumpur'], state: 'Johor' }, '{campuses} kampus · {states} negeri')).toBe('2 kampus · 2 negeri');
    expect(placeOf({ campuses: [], state: 'Perak' }, '')).toBe('Perak');
  });
});
