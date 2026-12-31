import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ms from '@/dictionaries/ms.json';
import type { Dictionary } from '@/lib/i18n/locale';
import type { RouteView, StepView } from '@/lib/roadmap/view';
import { AskField } from './field-picker';
import { RoadMap } from './road-map';

const { chooseField, chooseGoal, clearGoal, findNextProgrammes, push } = vi.hoisted(() => ({ findNextProgrammes: vi.fn(), chooseField: vi.fn(), chooseGoal: vi.fn(), clearGoal: vi.fn(), push: vi.fn() }));
vi.mock('@/lib/roadmap/actions', () => ({ chooseField, chooseGoal, clearGoal, findNextProgrammes }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const t = (ms as unknown as Dictionary).roadmap;
const step = (qualification: StepView['qualification'], over: Partial<StepView> = {}): StepView => ({
  qualification, name: t.qualifications[qualification].name, tone: 'ok', status: 'Syarat dipenuhi', work: false, what: 'x', duration: null, position: [], requirements: [], notes: [], next: 'y', tier: null, streams: [], ...over,
});
const degree = step('degree', { status: 'Langkah nanti', tone: 'idle', work: true, tier: 'degree' });
const routes: RouteView[] = [
  { key: 'foundation', name: 'Asasi', tone: 'ok', status: 'Syarat dipenuhi', steps: [step('foundation', { requirements: [{ met: false, text: 'Fizik: perlu B, anda D' }] }), degree] },
  { key: 'diploma', name: 'Diploma', tone: 'info', status: 'Hampir layak', steps: [step('diploma', { work: true, tier: 'diploma' }), degree] },
];
const careers = { skills: [], diploma: [{ code: '3111', title: 'Juruteknik', label: 'Juruteknik', salary: 2100, critical: false }], degree: [{ code: '2113', title: 'Ahli Kimia', label: 'Ahli Kimia', salary: 2960, critical: true }], senior: [] };
const field = (key: string, name: string, search: string) => ({ key, name, search, group: 'Kesihatan', href: `#${key}`, tone: 'ok' as const, status: 'Syarat dipenuhi' });
const fields = [field('nursing', 'Kejururawatan', 'kejururawatan nursing jururawat'), field('medicine', 'Perubatan', 'perubatan doktor'), field('chemistry', 'Kimia', 'kimia chemistry')];
const choices = {
  foundation: [
    { id: 'Asasi Sains Fizikal', name: 'Asasi Sains Fizikal', href: '/ms/teroka?q=fizikal', standing: 'eligible' as const },
    { id: 'Asasi Kejuruteraan', name: 'Asasi Kejuruteraan', href: '/ms/teroka?q=kej', standing: 'not_yet' as const },
  ],
};
const FOUNDATION = { route: 'foundation', end: 'degree', picks: {} } as const;
const STUDY = { route: 'diploma', end: 'degree', picks: {} } as const;
type Props = Partial<Parameters<typeof RoadMap>[0]>;
/** The map of a student who has answered (a foundation) unless `saved` is null. */
const map = (over: Props = {}) =>
  render(<RoadMap t={t} field="chemistry" fieldName="Kimia" now="Lepasan SPM" afterSpm why={['Anda kuat dalam Kimia (A).']} routes={routes} careers={careers} mine saved={FOUNDATION} home="/ms/roadmap" explore={{ degree: '/ms/teroka?studyLevel=degree' }} choices={choices} fields={fields} suggested={['chemistry']} {...over} />);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const stops = () => within(screen.getByRole('list', { name: 'Peta laluan ke Kimia' })).getAllByRole('listitem').map((li) => li.querySelector('.font-semibold')!.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  chooseField.mockResolvedValue({ ok: true });
  chooseGoal.mockResolvedValue({ ok: true });
  clearGoal.mockResolvedValue({ ok: true });
  findNextProgrammes.mockResolvedValue({ close: [], refused: [], after: null });
});

describe('RoadMap', () => {
  it('opens the details of a stop, and says a foundation is for further study', async () => {
    map();
    fireEvent.click(screen.getAllByRole('button', { name: 'Lihat butiran Asasi' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Asasi' });
    expect(within(dialog).getByText('Fizik: perlu B, anda D')).toBeTruthy();
    expect(within(dialog).getByText(t.detail.noWork)).toBeTruthy();
    expect(within(dialog).queryByText('Juruteknik')).toBeNull();
  });

  it('keeps the reasons for the field in the details of the degree', async () => {
    map();
    expect(screen.queryByText('Anda kuat dalam Kimia (A).')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /Lihat butiran Ijazah/ })[0]!);
    expect(within(await screen.findByRole('dialog')).getByText('Anda kuat dalam Kimia (A).')).toBeTruthy();
  });

  it('asks one thing at a time before it draws anything, and keeps the finished path', async () => {
    map({ saved: null, degreeNotes: <p>gred ijazah</p>, diplomaNotes: null });
    expect(screen.getByRole('heading', { name: t.ask.afterSpm })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Peta laluan ke Kimia' })).toBeNull();
    expect(screen.queryByText('gred ijazah')).toBeNull();
    press(/^Diploma/);
    expect(screen.getByRole('heading', { name: 'Selepas Diploma, anda nak buat apa?' })).toBe(document.activeElement);
    press(t.ask.work);
    expect(screen.getByRole('heading', { name: t.ask.career })).toBeTruthy();
    // Only work a diploma leads to.
    expect(screen.queryByRole('button', { name: /^Ahli Kimia/ })).toBeNull();
    expect(chooseGoal).not.toHaveBeenCalled();
    press(/^Juruteknik/);
    expect(stops()).toEqual(['Lepasan SPM', 'Diploma', 'Kerjaya']);
    expect(screen.getByRole('button', { name: /^Kerjaya/ }).textContent).toContain('Juruteknik');
    expect(screen.queryByText('gred ijazah')).toBeNull();
    await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'diploma', end: 'diploma', picks: [], career: 'Juruteknik' }));
  });

  it('goes on to the degree after a diploma, and straight there from a foundation', async () => {
    map({ saved: null, degreeNotes: <p>gred ijazah</p> });
    press(/^Diploma/);
    press(/^Sambung belajar/);
    press(t.ask.unsure);
    expect(stops()).toEqual(['Lepasan SPM', 'Diploma', 'Ijazah Sarjana Muda', 'Kerjaya']);
    expect(screen.getByText('gred ijazah')).toBeTruthy();
    await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'diploma', end: 'degree', picks: [], career: null }));
    press(t.map.changeRoute);
    press(/^Asasi/);
    press(t.ask.unsure);
    press(t.ask.unsure);
    expect(stops()).toEqual(['Lepasan SPM', 'Asasi', 'Ijazah Sarjana Muda', 'Kerjaya']);
  });

  it('goes back a question, and draws the map without a career when the student is not sure', () => {
    map({ saved: null });
    press(/^Diploma/);
    press(t.ask.work);
    press(t.ask.back);
    press(t.ask.back);
    expect(screen.getByRole('heading', { name: t.ask.afterSpm })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.ask.back })).toBeNull();
    press(/^Diploma/);
    press(t.ask.work);
    press(t.ask.unsure);
    expect(stops()).toEqual(['Lepasan SPM', 'Diploma', 'Kerjaya']);
  });

  it('keeps nothing of a field the student only looks at, until they choose it', async () => {
    map({ saved: null, mine: false });
    press(/^Asasi/);
    press(t.ask.unsure);
    press(t.ask.unsure);
    expect(chooseGoal).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: t.map.reset })).toBeNull();
    press(t.map.keep);
    await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'foundation', end: 'degree', picks: [], career: null }));
  });

  it('says so when the path cannot be saved', async () => {
    chooseGoal.mockResolvedValue({ ok: false });
    map({ saved: null });
    press(/^Asasi/);
    press(t.ask.unsure);
    press(t.ask.unsure);
    expect(await screen.findByText(t.map.saveError)).toBeTruthy();
  });

  it('changes the field, and says so when it cannot be saved', async () => {
    chooseField.mockResolvedValueOnce({ ok: false });
    map();
    fireEvent.click(screen.getByRole('button', { name: t.map.change }));
    const dialog = await screen.findByRole('dialog', { name: t.picks.browseTitle });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Kejururawatan/ }));
    expect(await within(dialog).findByText(t.picks.failed)).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    // The message can show a moment before the list may be pressed again.
    const again = within(dialog).getByRole<HTMLButtonElement>('button', { name: /^Kejururawatan/ });
    await waitFor(() => expect(again).toBeEnabled());
    fireEvent.click(again);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/ms/roadmap', { scroll: false }));
    expect(chooseField).toHaveBeenLastCalledWith('nursing');
  });

  it('starts over', async () => {
    map();
    press(t.map.reset);
    await waitFor(() => expect(clearGoal).toHaveBeenCalled());
    await waitFor(() => expect(push).toHaveBeenCalledWith('/ms/roadmap', { scroll: false }));
  });

  it('lists careers by qualification', async () => {
    map();
    fireEvent.click(screen.getAllByRole('button', { name: /^Kerjaya/ })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Kerjaya' });
    expect(within(dialog).getByText('Selepas ijazah')).toBeTruthy();
    expect(within(dialog).getByText('Gaji mula RM2,960 sebulan')).toBeTruthy();
  });

  it('shows the kinds of foundation, by what the student can enter', async () => {
    map();
    fireEvent.click(screen.getAllByRole('button', { name: 'Lihat butiran Asasi' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Asasi' });
    expect(within(dialog).getAllByRole('heading', { level: 3 }).slice(0, 2).map((h) => h.textContent)).toEqual(['Syarat dipenuhi', 'Belum cukup syarat']);
    expect(within(dialog).getByRole('link', { name: 'Lihat program Asasi Sains Fizikal' }).getAttribute('href')).toBe('/ms/teroka?q=fizikal');
  });

  it('opens a long list as five suggestions, and says the standing is on SPM', async () => {
    const degrees = Array.from({ length: 10 }, (_, i) => ({ id: `Sarjana Muda Kimia ${i}`, name: `Sarjana Muda Kimia ${i}`, href: `/ms/teroka?q=${i}`, standing: i === 0 ? ('not_yet' as const) : ('eligible' as const) }));
    map({ choices: { degree: degrees }, spmOnly: true });
    fireEvent.click(screen.getAllByRole('button', { name: /Lihat butiran Ijazah/ })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Program ijazah dalam bidang Kimia.')).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: t.choices.suggested })).toBeTruthy();
    expect(within(dialog).getAllByText('Syarat SPM dipenuhi')).toHaveLength(5);
    expect(within(dialog).queryByRole('searchbox')).toBeNull();
    expect(within(dialog).getByText('Sarjana Muda Kimia 5')).toBeTruthy();
    // One the student cannot enter is never suggested.
    expect(within(dialog).queryByText('Sarjana Muda Kimia 0')).toBeNull();
    expect(within(dialog).queryByText('Sarjana Muda Kimia 6')).toBeNull();
    // Already in a side panel: the whole list opens in place.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lihat 5 lagi' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(within(dialog).getByText('Sarjana Muda Kimia 0')).toBeTruthy();
    expect(within(dialog).getByRole('searchbox')).toBeTruthy();
  });

  it('opens the whole list of a question in a side panel, where it can be searched and chosen from', async () => {
    const names = ['Diploma Kimia', 'Diploma Makmal', 'Diploma Fizik', 'Diploma Biologi', 'Diploma Alam Sekitar', 'Diploma Farmasi', 'Diploma Polimer'];
    map({ saved: null, choices: { diploma: names.map((n) => ({ id: n, name: n, href: '#', standing: 'eligible' as const })) } });
    press(/^Diploma/);
    expect(screen.queryByText('Diploma Polimer')).toBeNull();
    press('Lihat 2 lagi');
    const dialog = await screen.findByRole('dialog', { name: t.choices.browse });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(7);
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'xyz' } });
    expect(within(dialog).getByText(t.choices.empty)).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'POLI' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Diploma Polimer/ }));
    expect(screen.getByRole('heading', { name: 'Selepas Diploma, anda nak buat apa?' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists skills courses with their levels, without a page to open, and says when a list is empty', async () => {
    const skills: RouteView = { key: 'skm', name: 'SKM', tone: 'idle', status: 'Perlu disahkan', steps: [step('skm', { work: true, tier: 'skills' }), step('dkm', { work: true, tier: 'skills' })] };
    map({ why: [], routes: [skills], saved: { route: 'skm', end: 'dkm', picks: {} }, choices: { skm: [{ id: 'Operasi Makmal', name: 'Operasi Makmal', standing: null, note: 'Tahap 2–3 · 4 pusat bertauliah' }] } });
    fireEvent.click(screen.getAllByRole('button', { name: `Lihat butiran ${t.qualifications.skm.name}` })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tahap 2–3 · 4 pusat bertauliah')).toBeTruthy();
    expect(within(dialog).queryByRole('link', { name: /Operasi Makmal/ })).toBeNull();
    expect(within(dialog).getByText(t.choices.skillsSource)).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    cleanup();
    map({ why: [], routes: [skills], saved: { route: 'skm', end: 'dkm', picks: {} } });
    fireEvent.click(screen.getAllByRole('button', { name: `Lihat butiran ${t.qualifications.dkm.name}` })[0]!);
    expect(within(await screen.findByRole('dialog')).getByText(t.choices.none)).toBeTruthy();
  });

  it('shows only names on the map; the standing and "can start work" open with the stop', async () => {
    map({ saved: STUDY });
    const [stop] = screen.getAllByRole('button', { name: 'Lihat butiran Diploma' });
    expect(stop!.textContent).toBe('Diploma');
    fireEvent.click(stop!);
    const dialog = await screen.findByRole('dialog', { name: 'Diploma' });
    expect(within(dialog).getByText('Syarat dipenuhi')).toBeTruthy();
    expect(within(dialog).getByText(t.map.work)).toBeTruthy();
  });

  it('says the standing once, and gives the reason when the stop stands worse than its list', async () => {
    const open = async (over: Partial<StepView>) => {
      map({ why: [], routes: [{ ...routes[0]!, steps: [step('foundation', over), degree] }], saved: FOUNDATION });
      fireEvent.click(screen.getAllByRole('button', { name: 'Lihat butiran Asasi' })[0]!);
      return within(await screen.findByRole('dialog'));
    };
    expect((await open({})).getAllByText('Syarat dipenuhi')).toHaveLength(1);
    cleanup();
    const worse = await open({ tone: 'warn', status: 'Belum cukup syarat', position: ['SPM anda memenuhi syarat 0 daripada 5 ijazah.'] });
    expect(worse.getAllByText('SPM anda memenuhi syarat 0 daripada 5 ijazah.')[0]!.closest('details')).toBeNull();
  });

  it('shows the streams degrees accept on STPM', async () => {
    const stpm: RouteView = { key: 'stpm', name: 'STPM', tone: 'idle', status: 'Perlu disahkan', steps: [step('stpm', { streams: [{ id: 'stpm_science', name: 'Sains', count: '20 ijazah' }] }), degree] };
    map({ why: [], routes: [stpm], saved: { route: 'stpm', end: 'degree', picks: {} }, choices: { stpm: [{ id: 'stpm_science', name: 'Sains', standing: null, note: '20 ijazah' }] } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Lihat butiran STPM' })[0]!);
    expect(within(await screen.findByRole('dialog')).getByText('20 ijazah')).toBeTruthy();
  });

  it('makes a career the target, and takes it away again', async () => {
    map();
    fireEvent.click(screen.getAllByRole('button', { name: /^Kerjaya/ })[0]!);
    fireEvent.click(await screen.findByRole('button', { name: /^Ahli Kimia/, pressed: false }));
    await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'foundation', end: 'degree', picks: [], career: 'Ahli Kimia' }));
  });

  it('shows the target on the map until it is taken away', async () => {
    map({ target: 'Ahli Kimia' });
    press(/^Kerjaya/);
    fireEvent.click(await screen.findByRole('button', { name: /^✓?Ahli Kimia/, pressed: true }));
    await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'foundation', end: 'degree', picks: [], career: null }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  describe('programmes', () => {
    const row = (name: string) => ({ id: name, name, href: `/ms/teroka?q=${name}`, standing: null });
    const lists = { diploma: [row('Diploma Kimia'), row('Diploma Makmal')], degree: [row('Sarjana Muda Fizik'), row('Sarjana Muda Kimia'), row('Sarjana Muda Seni')] };

    it('asks for the programme, then work or study, then the degree that follows on, then the work, and keeps it all', async () => {
      findNextProgrammes.mockResolvedValue({ close: ['Sarjana Muda Kimia'], refused: ['Sarjana Muda Seni'], after: 'Diploma Kimia' });
      map({ saved: null, choices: lists });
      press(/^Diploma/);
      expect(screen.getByRole('heading', { name: 'Anda nak ambil Diploma apa?' })).toBe(document.activeElement);
      press(/Diploma Kimia/);
      press(/^Sambung belajar/);
      expect(await screen.findByRole('heading', { name: 'Paling hampir dengan Diploma Kimia' })).toBeTruthy();
      expect(findNextProgrammes).toHaveBeenLastCalledWith({ field: 'chemistry', from: 'diploma', name: 'Diploma Kimia', to: 'degree' });
      expect(screen.queryByRole('button', { name: /Seni/ })).toBeNull();
      expect(screen.getByText('1 lagi tidak menerima lepasan Diploma atau aliran ini.')).toBeTruthy();
      press(/Sarjana Muda Kimia/);
      expect(chooseGoal).not.toHaveBeenCalled();
      press(/^Ahli Kimia/);
      await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'diploma', end: 'degree', picks: [{ step: 'diploma', name: 'Diploma Kimia' }, { step: 'degree', name: 'Sarjana Muda Kimia' }], career: 'Ahli Kimia' }));
      expect(screen.getAllByRole('button', { name: 'Lihat butiran Diploma' })[0]!.textContent).toContain('Diploma Kimia');
    });

    it('changes a programme on the map; the ones after it are chosen again', async () => {
      map({ saved: { route: 'diploma', end: 'degree', picks: { diploma: 'Diploma Kimia', degree: 'Sarjana Muda Kimia' } }, choices: lists });
      fireEvent.click(screen.getAllByRole('button', { name: 'Lihat butiran Diploma' })[0]!);
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('button', { name: /Diploma Kimia/, pressed: true })).toBeTruthy();
      expect(within(dialog).getByRole('link', { name: 'Lihat program Diploma Makmal' })).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: /Diploma Makmal/ }));
      await waitFor(() => expect(chooseGoal).toHaveBeenCalledWith({ field: 'chemistry', route: 'diploma', end: 'degree', picks: [{ step: 'diploma', name: 'Diploma Makmal' }], career: null }));
      await waitFor(() => expect(screen.getAllByRole('button', { name: /Lihat butiran Ijazah/ })[0]!.textContent).toContain(t.map.pick));
    });

    it('says so when a step has no programme to choose, instead of passing over it', () => {
      map({ saved: null, choices: {} });
      press(/^Diploma/);
      expect(screen.getByRole('heading', { name: 'Selepas Diploma, anda nak buat apa?' })).toBeTruthy();
      expect(screen.getByText('Belum ada Diploma untuk bidang ini dalam senarai kami.')).toBeTruthy();
    });

    it('starts from what a diploma holder studied', async () => {
      findNextProgrammes.mockResolvedValue({ close: ['Sarjana Muda Kimia'], refused: [], after: 'Diploma Sains Makmal' });
      const only: RouteView = { key: 'degree', name: 'Ijazah', tone: 'idle', status: '', steps: [degree] };
      map({ why: [], routes: [only], saved: null, choices: lists, holds: { qualification: 'diploma', name: 'Diploma', pick: null } });
      expect(await screen.findByRole('heading', { name: 'Paling hampir dengan Diploma Sains Makmal' })).toBeTruthy();
    });
  });

  it('says there is no verified route instead of drawing one', () => {
    map({ routes: [], saved: null });
    expect(screen.getByText(t.map.noRoute)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.map.change })).toBeTruthy();
  });
});

describe('AskField', () => {
  const ask = (keep = true, suggested = ['chemistry']) => render(<AskField t={t.picks} close="Tutup" fields={fields} suggested={suggested} home="/ms/roadmap" keep={keep} />);

  it('asks for the field first and keeps the answer', async () => {
    ask();
    expect(screen.getByRole('heading', { name: t.picks.question })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kimia' }));
    await waitFor(() => expect(chooseField).toHaveBeenCalledWith('chemistry'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/ms/roadmap', { scroll: false }));
  });

  it('keeps nothing for another qualification: the map only opens', () => {
    ask(false);
    fireEvent.click(screen.getByRole('button', { name: 'Kimia' }));
    expect(chooseField).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('#chemistry', { scroll: false });
  });

  it('finds a field by an everyday word, also with nothing to suggest', async () => {
    ask(true, []);
    fireEvent.click(screen.getByRole('button', { name: t.picks.browseAll }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'jururawat' } });
    expect(screen.getByRole('button', { name: /^Kejururawatan/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Perubatan/ })).toBeNull();
  });
});
