'use server';

import { EntryRoutes, EpanduanInstitutions, InstitutionSourceKinds, InstitutionTypes, MAX_CAMPUSES, MalaysianStates, StudyLevel, StudyModes, isEntryRoute } from '@edulaunch/contracts';
import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { readFrom, withFrom } from './trail';
import { isLocale, type Locale } from '../i18n/locale';
import { getAccount, getAccessToken } from '../supabase/server';
import * as api from './api';
import { afterForm3Source } from './after-form3';
import { acceptable, compareFound, draftFromFound, entryRoutesFromFound, onlyRoutesChanged, updateFromFound } from './epanduan-import';
import { markInstitutionSeen } from './epanduan-updates';
import { checkLines, EditorState, gradesFor, type CheckedLines } from './requirement-form';
import { groupSourceUrl, rulesFromGroup, type MatchableSubject } from './epanduan-text';
import { holdReasons, hasUnpublished, type HoldReason } from './publishable';
import { readMerit } from './merit-input';
import { newestVersion, rereadDecision, type RereadSkip } from './reread';
import { requirementSlots } from './requirement-slots';
import { loadCatalogueData } from './catalogue-data';
import { getReferenceData } from '../catalogue/api';

/** Error keys shown from `dict.admin.errors` (or a form's own `errors`). */
export type AdminErrorKey =
  | 'generic'
  | 'forbidden'
  | 'conflict'
  | 'draft_exists'
  | 'invalid_rule'
  | 'missing_evidence'
  | 'invalid_source'
  | 'invalid_program'
  | 'invalid_institution'
  | 'not_found'
  | 'confirmation_mismatch'
  | 'upu_code_taken'
  | 'run_in_progress'
  | 'service_unavailable'
  | 'noRules';

const KNOWN: readonly string[] = ['forbidden', 'conflict', 'draft_exists', 'invalid_rule', 'missing_evidence', 'invalid_source', 'invalid_program', 'invalid_institution', 'not_found', 'confirmation_mismatch', 'upu_code_taken', 'run_in_progress', 'service_unavailable'];

export interface AdminFormState {
  /** A new time on every successful save, to show "Saved". */
  savedAt?: number;
  error?: AdminErrorKey;
  /** Field problems, by field name, as keys of the form's own `errors`. */
  fieldErrors?: Record<string, string>;
  /** Requirement editor: problems by line and rule. */
  problems?: CheckedLines['problems'];
  /** Programmes accepted from ePanduan; any that could not be saved are named with the reason. */
  imported?: { created: number; updated: number; failed: number; failures?: Array<{ name: string; error: AdminErrorKey }> };
  /** Programmes published (one or many): how many, what went along, what was held back or refused, and why. */
  published?: PublishSummary;
  /** Reading requirements again from ePanduan: drafts made or refilled, slots already the same, and slots left alone. */
  reread?: RereadSummary;
  /** Drafts made from the official data for the choices after Form 3. */
  afterForm3?: api.AfterForm3Report;
}

/** What a publish did. */
export interface PublishSummary {
  done: number;
  /** Requirement drafts published along, and those left as drafts (no lines, or no source link). */
  requirements: number;
  requirementsLeft: number;
  /** Not complete yet, so a bulk publish leaves them as drafts. */
  held: Array<{ id: string; name: string; reasons: HoldReason[] }>;
  failed: Array<{ id: string; name: string; error: AdminErrorKey }>;
}

export interface RereadSummary {
  programmes: number;
  created: number;
  refilled: number;
  same: number;
  skipped: Array<{ programId: string; name: string; reason: RereadSkip | 'failed' }>;
}

const localeOf = (form: FormData): Locale => {
  const value = String(form.get('locale'));
  return isLocale(value) ? value : 'ms';
};

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

/** The signed-in admin's token. Anyone else goes to their own home (the proxy checks too). */
async function adminToken(locale: Locale): Promise<string> {
  const account = await getAccount();
  const token = await getAccessToken();
  if (!account || !token || account.role !== 'admin') redirect(`/${locale}`);
  return token;
}

/** The list the admin came from, sent with the form (`dari`), when it is a safe admin address. */
function fromOf(form: FormData): string | null {
  return readFrom(text(form, 'dari'), localeOf(form));
}

const knownError = (code: string): AdminErrorKey => (KNOWN.includes(code) ? (code as AdminErrorKey) : 'generic');
const errorKey = (err: unknown): AdminErrorKey => (err instanceof api.AdminApiError ? knownError(err.code) : 'generic');

/** Admin pages and the student pages that show catalogue data load again with the change. */
function refresh() {
  revalidatePath('/[lang]', 'layout');
}

/** Universities on ePanduan are public universities; FB, FC and OP are the polytechnics, community colleges and MARA's colleges. */
function typeFromEpanduan(code: string | null): (typeof InstitutionTypes)[number] | undefined {
  if (!code) return undefined;
  if (code === 'FB') return 'polytechnic';
  if (code === 'FC') return 'community_college';
  if (code === 'OP') return 'mara_college';
  return code.startsWith('U') ? 'public_university' : undefined;
}

export async function saveInstitution(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const id = text(form, 'id');
  const epanduanCode = EpanduanInstitutions.find((x) => x.code === text(form, 'epanduanCode'))?.code ?? null;
  const body = {
    name: text(form, 'name'),
    shortName: text(form, 'shortName') || null,
    // An institution from ePanduan takes its type from its code; the form asks only when the code does not say.
    type: InstitutionTypes.find((t) => t === text(form, 'type')) ?? typeFromEpanduan(epanduanCode),
    websiteUrl: text(form, 'websiteUrl') || null,
    state: MalaysianStates.find((x) => x === text(form, 'state')) ?? null,
    epanduanCode,
  };
  const fieldErrors: Record<string, string> = {};
  if (body.name.length < 3 || body.name.length > 160) fieldErrors.name = 'nameRequired';
  if (!body.type) fieldErrors.type = 'typeRequired';
  if (body.websiteUrl && !/^https?:\/\/\S+$/.test(body.websiteUrl)) fieldErrors.websiteUrl = 'websiteInvalid';
  if (Object.keys(fieldErrors).length || !body.type) return { fieldErrors };

  const token = await adminToken(locale);
  let created: string | null = null;
  try {
    if (id) await api.updateInstitution(token, id, { ...body, type: body.type });
    else created = (await api.createInstitution(token, { ...body, type: body.type })).id;
  } catch (err) {
    return { error: errorKey(err) };
  }
  // The directory filters list institutions from a cached copy; this refreshes it.
  updateTag('catalogue-reference');
  refresh();
  // A new institution opens on its profile; one from ePanduan, KPM or Kolej Vokasional opens on Import, where its programmes are read next.
  if (created) redirect(`/${locale}/admin/institusi/${created}${body.epanduanCode || afterForm3Source(body.type) ? '?tab=import' : ''}`);
  return { savedAt: Date.now() };
}

/** Deletes an institution and everything under it, once its name is typed exactly, and returns to the list. */
export async function deleteInstitution(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const token = await adminToken(locale);
  try {
    await api.deleteInstitution(token, text(form, 'id'), text(form, 'confirm'));
  } catch (err) {
    return { error: errorKey(err) };
  }
  updateTag('catalogue-reference');
  refresh();
  redirect(`/${locale}/admin/institusi`);
}

export async function addInstitutionSource(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const kind = InstitutionSourceKinds.find((k) => k === text(form, 'kind'));
  const url = text(form, 'url');
  const fieldErrors: Record<string, string> = {};
  if (!kind) fieldErrors.kind = 'kindRequired';
  if (!/^https?:\/\/\S+$/.test(url)) fieldErrors.url = 'urlInvalid';
  if (Object.keys(fieldErrors).length || !kind) return { fieldErrors };
  const token = await adminToken(locale);
  try {
    await api.addInstitutionSource(token, text(form, 'id'), { kind, url, label: text(form, 'label') || null });
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  return { savedAt: Date.now() };
}

export async function removeInstitutionSource(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const token = await adminToken(locale);
  try {
    await api.removeInstitutionSource(token, text(form, 'id'), text(form, 'sourceId'));
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  return { savedAt: Date.now() };
}

/** The programme form's fields. `isStream`: a Form 4 stream has no programme code. */
function programmeDetails(form: FormData, isStream: boolean) {
  const name = text(form, 'name');
  const durationText = text(form, 'durationSemesters');
  const duration = durationText ? Number(durationText) : null;
  const fieldIds = form.getAll('fieldIds').map(String).filter(Boolean);
  const fieldErrors: Record<string, string> = {};
  if (name.length < 3 || name.length > 160) fieldErrors.name = 'nameRequired';
  if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 16)) fieldErrors.durationSemesters = 'durationInvalid';
  const programCode = text(form, 'programCode').toUpperCase() || null;
  // Required, with no fixed format yet (the official guideline for these codes is still being checked).
  if (!isStream && !programCode) fieldErrors.programCode = 'upuRequired';
  if (programCode && programCode.length > 30) fieldErrors.programCode = 'upuTooLong';
  const sourceUrl = text(form, 'sourceUrl') || null;
  if (sourceUrl && !/^https?:\/\/\S+$/.test(sourceUrl)) fieldErrors.sourceUrl = 'sourceInvalid';
  Object.assign(fieldErrors, readMerit(text(form, 'averageMerit'), text(form, 'meritYear')).errors);
  const flag = (name: string) => form.get(name) === 'on';
  const list = (name: string) => form.getAll(name).map((v) => String(v).trim()).filter(Boolean);
  return {
    details: {
      name,
      durationSemesters: duration,
      fieldIds: [...new Set(fieldIds)].slice(0, 10),
      programCode,
      internalCode: text(form, 'internalCode') || null,
      faculty: text(form, 'faculty') || null,
      necCode: /^\d{4}$/.test(text(form, 'necCode')) ? text(form, 'necCode') : null,
      studyMode: StudyModes.find((m) => m === text(form, 'studyMode')) ?? null,
      campuses: list('campuses').slice(0, MAX_CAMPUSES),
      hasInterview: flag('hasInterview'),
      isStem: flag('isStem'),
      isTvet: flag('isTvet'),
      bumiputeraOnly: flag('bumiputeraOnly'),
      jointDegree: flag('jointDegree'),
      feeder: flag('feeder'),
      careers: list('careers').slice(0, 100),
      fees: text(form, 'fees').slice(0, 1000) || null,
      note: text(form, 'note').slice(0, 2000) || null,
      sourceUrl,
    },
    fieldErrors,
  };
}

export async function createProgramme(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const institutionId = text(form, 'institutionId');
  const level = StudyLevel.safeParse(text(form, 'studyLevel'));
  // A choice after Form 3 has no programme code, and only a Kolej Vokasional course has an institution.
  const isStream = level.success && level.data === 'form4_stream';
  const { details, fieldErrors } = programmeDetails(form, isStream);
  if (!level.success) fieldErrors.studyLevel = 'levelRequired';
  if (!isStream && !institutionId) fieldErrors.institutionId = 'institutionRequired';
  if (Object.keys(fieldErrors).length || !level.success) return { fieldErrors };

  const token = await adminToken(locale);
  let id: string;
  try {
    ({ id } = await api.createProgramme(token, { ...details, institutionId: institutionId || null, studyLevel: level.data }));
  } catch (err) {
    return { error: errorKey(err) };
  }
  const admissionSaved = await saveAdmission(token, id, form).then(() => true, () => false);
  await keepFormTranslations(token, form);
  // Typed with an ePanduan code: Syarat Khas is read in the background, as for accepted programmes.
  if (details.programCode) await api.readSpecialRequirements(token, details.programCode.slice(0, 2), [details.programCode]).catch(() => null);
  refresh();
  // The programme exists by now, so sending the form again would only say its code is taken: the admin goes on in its edit form.
  redirect(`/${locale}/admin/program/${id}${admissionSaved ? '' : '/sunting?medan=merit&separa=1'}`);
}

const FormTranslations = z.array(
  z.object({ kind: z.enum(['programme_name', 'career', 'detail', 'requirement']), source: z.string().trim().min(1).max(3000), sourceLanguage: z.enum(['ms', 'en']), translated: z.string().trim().min(1).max(3000) }),
).max(60);

/**
 * The other language the admin wrote or checked in the programme form (name, careers, fees, note) or the requirement
 * editor (sentences). Kept after the form is saved; when it fails, the automatic translation still fills the gap later.
 */
async function keepFormTranslations(token: string, form: FormData) {
  let raw: unknown;
  try {
    raw = JSON.parse(text(form, 'translations') || '[]');
  } catch {
    return;
  }
  const items = FormTranslations.safeParse(raw);
  if (!items.success || !items.data.length) return;
  await api.keepTranslations(token, items.data).then(() => updateTag('catalogue-translations')).catch(() => null);
}

/**
 * Entry routes ("route|category" values) and the average merit from the programme form. They apply at once, as an
 * import does; the programme's own details wait until it is published.
 */
async function saveAdmission(token: string, id: string, form: FormData) {
  if (!form.has('admission')) return;
  const rows = form
    .getAll('entryRouteRows')
    .map(String)
    .map((v) => {
      const [entryRoute = '', category = ''] = v.split('|');
      return { entryRoute, sourceCategory: CATEGORY.test(category) ? category : null };
    })
    .filter((r) => isEntryRoute(r.entryRoute));
  await api.setEntryRoutes(token, id, rows);
  // Checked with the other fields before anything is saved; an empty field takes the figure off.
  await api.setAverageMerit(token, id, readMerit(text(form, 'averageMerit'), text(form, 'meritYear')).merit);
}

export type EpanduanLookup =
  | { status: 'found'; programme: api.FoundProgramme; institutionId: string | null }
  | { status: 'not_found' | 'unavailable' };

/**
 * The programme with this code as last read from ePanduan, for the programme form's "fill from ePanduan", with the
 * institution its code belongs to when exactly one institution has that ePanduan code.
 */
export async function lookupEpanduanProgramme(locale: string, code: string): Promise<EpanduanLookup> {
  const token = await adminToken(isLocale(locale) ? locale : 'ms');
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,30}$/.test(clean)) return { status: 'not_found' };
  try {
    const [[programme], institutions] = await Promise.all([api.listFoundProgrammes(token, [clean]), api.listAdminInstitutions(token)]);
    if (!programme) return { status: 'not_found' };
    const owners = institutions.filter((i) => i.epanduanCode === clean.slice(0, 2));
    return { status: 'found', programme, institutionId: owners.length === 1 ? owners[0]!.id : null };
  } catch {
    return { status: 'unavailable' };
  }
}

/** Saves the edit page (and with `intent=publish` publishes it) and returns to the programme. */
export async function updateProgramme(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const id = text(form, 'id');
  // The form has no programme code field for a Form 4 stream.
  const { details, fieldErrors } = programmeDetails(form, !form.has('programCode'));
  // A draft that was never published may still move to another institution or level.
  const level = StudyLevel.safeParse(text(form, 'studyLevel'));
  const institutionId = text(form, 'institutionId');
  const placement = form.has('studyLevel') && level.success ? { studyLevel: level.data, institutionId: institutionId || null } : {};
  if (form.has('studyLevel') && level.success && level.data !== 'form4_stream' && !institutionId) fieldErrors.institutionId = 'institutionRequired';
  if (Object.keys(fieldErrors).length) return { fieldErrors };
  const token = await adminToken(locale);
  try {
    await api.updateProgramme(token, id, { ...details, ...placement });
    await saveAdmission(token, id, form);
    await keepFormTranslations(token, form);
    if (text(form, 'intent') === 'publish') {
      // A refusal comes back in the answer, not as an error.
      const [refused] = (await api.publishProgrammes(token, [id])).failed;
      if (refused) return { error: knownError(refused.code) };
    }
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  redirect(withFrom(`/${locale}/admin/program/${id}`, fromOf(form)));
}

/** Publish, discard a change, archive, reopen, take back to a draft, or delete a programme. */
export async function decideProgramme(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const action = text(form, 'action');
  const id = text(form, 'id');
  const token = await adminToken(locale);
  try {
    if (action === 'publish') {
      const { programCode } = await api.getProgrammeDetail(token, id);
      await syncProgrammes(token, [{ id, programCode }]);
      const published = await publishIds(token, [{ id, name: '' }]);
      refresh();
      if (published.failed[0]) return { error: published.failed[0].error };
      return { savedAt: Date.now(), published };
    }
    if (action === 'delete') await api.deleteProgramme(token, id);
    else if (action === 'discard' || action === 'archive' || action === 'reopen' || action === 'unpublish') await api.changeProgrammeStatus(token, id, action);
    else return { error: 'generic' };
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  if (action === 'delete') {
    // It goes with its requirements; the admin returns to where it was listed.
    const back = text(form, 'back');
    redirect(back.startsWith(`/${locale}/admin/`) ? back : `/${locale}/admin/program`);
  }
  return { savedAt: Date.now() };
}

/** Programmes sent to the catalogue at a time (it takes 50 at most). */
const PUBLISH_CHUNK = 25;

async function publishIds(token: string, programmes: Array<{ id: string; name: string }>): Promise<PublishSummary> {
  const out: PublishSummary = { done: 0, requirements: 0, requirementsLeft: 0, held: [], failed: [] };
  const names = new Map(programmes.map((p) => [p.id, p.name]));
  for (let i = 0; i < programmes.length; i += PUBLISH_CHUNK) {
    const part = programmes.slice(i, i + PUBLISH_CHUNK);
    try {
      const r = await api.publishProgrammes(token, part.map((p) => p.id));
      out.done += r.published.length;
      out.requirements += r.requirements;
      out.requirementsLeft += r.requirementsLeft;
      out.failed.push(...r.failed.map((f) => ({ id: f.id, name: names.get(f.id) ?? f.id, error: knownError(f.code) })));
    } catch (err) {
      out.failed.push(...part.map((p) => ({ ...p, error: errorKey(err) })));
    }
  }
  return out;
}

/**
 * Publishes the ticked programmes, or (with `all`) every unpublished one under the list's filters. The system checks
 * each first: one that is not complete (no field, no duration, no requirement, or Syarat Khas not read yet) stays a
 * draft and is listed with the reason. It can still be published from its own page.
 */
export async function publishMany(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const token = await adminToken(localeOf(form));
  const all = text(form, 'all') === '1';
  const ids = new Set(form.getAll('ids').map(String).filter((x) => z.uuid().safeParse(x).success));
  if (!all && ids.size === 0) return { error: 'generic' };
  try {
    // Ticked rows may come from several searches, so the filters only say what "all" means.
    const filters: api.ProgrammeQuery = {
      query: (all && text(form, 'q')) || undefined,
      institutionId: z.uuid().safeParse(text(form, 'institutionId')).data,
      ...(all
        ? {
            level: StudyLevel.safeParse(text(form, 'level')).data,
            campus: text(form, 'campus').slice(0, 160) || undefined,
            state: text(form, 'state').slice(0, 80) || undefined,
            faculty: text(form, 'faculty').slice(0, 160) || undefined,
            requirements: z.enum(api.RequirementFilters).safeParse(text(form, 'requirements')).data,
          }
        : {}),
    };
    const status = all ? api.ReviewStatus.safeParse(text(form, 'status')).data : undefined;
    // What can be published at all: drafts, and published programmes with something newer.
    const kinds: api.ProgrammeQuery[] = [...(status !== 'published' ? [{ status: 'draft' as const }] : []), ...(status !== 'draft' ? [{ withChanges: true }] : [])];
    const choose = async () => {
      const rows: api.ProgrammeRow[] = [];
      for (const kind of status === 'archived' ? [] : kinds) {
        for (let page = 1; ; page++) {
          const r = await api.listProgrammes(token, { ...filters, ...kind, page, pageSize: 100 });
          rows.push(...r.items);
          if (r.items.length === 0 || page * r.pageSize >= r.total) break;
        }
      }
      return rows.filter((r) => hasUnpublished(r) && (all || ids.has(r.id)));
    };
    let chosen = await choose();
    // Drafts made before Syarat Khas was read take it in first, so nothing is published with half its requirements.
    const synced = await syncProgrammes(token, chosen);
    if (synced.created || synced.updated) chosen = await choose();
    const special = await specialFor(token, chosen);
    const held = chosen.map((r) => ({ id: r.id, name: r.name, reasons: holdReasons(r, special) })).filter((h) => h.reasons.length > 0);
    const stay = new Set(held.map((h) => h.id));
    const published = await publishIds(token, chosen.filter((r) => !stay.has(r.id)));
    refresh();
    return { savedAt: Date.now(), published: { ...published, held } };
  } catch (err) {
    return { error: errorKey(err) };
  }
}

/** What ePanduan's Syarat Khas reading says for these programmes. */
const specialFor = (token: string, rows: Array<{ programCode: string | null }>) =>
  api.listSpecialRequirements(token, [...new Set(rows.flatMap((r) => (r.programCode ? [r.programCode] : [])))]);

/**
 * Starts a draft for a programme and route (from the published rules when there are any) and opens it.
 * If a draft already exists for that route, opens that one instead.
 */
const CATEGORY = /^[a-z0-9]+:[A-Z0-9]+$/;

export async function startRequirement(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const programId = text(form, 'programId');
  const entryRoute = text(form, 'entryRoute');
  if (!isEntryRoute(entryRoute)) return { error: 'generic' };
  // The ePanduan candidate category the requirement is for (one requirement each when categories differ).
  const category = text(form, 'category');
  const sourceCategory = CATEGORY.test(category) ? category : null;
  const token = await adminToken(locale);
  let id: string;
  try {
    ({ id } = await api.createRequirementDraft(token, { programId, entryRoute, sourceCategory }));
  } catch (err) {
    const existing = err instanceof api.AdminApiError && err.code === 'draft_exists' ? err.message.match(/\(([0-9a-f-]{36})\)/)?.[1] : undefined;
    if (!existing) return { error: errorKey(err) };
    id = existing;
  }
  // Copied from published requirements of another programme: saved into the new draft at once, for the admin to check.
  const copyFrom = text(form, 'copyFrom');
  if (z.uuid().safeParse(copyFrom).success) {
    // Copied or not, the draft opens; when nothing could be copied the editor says so.
    const copied = await copyInto(token, id, copyFrom);
    refresh();
    redirect(withFrom(`/${locale}/admin/syarat/${id}?disalin=${copied ? '1' : 'gagal'}`, fromOf(form)));
  }
  refresh();
  // From an ePanduan category: the editor fills an empty draft from its text, for the admin to check and save.
  const fill = text(form, 'fill');
  redirect(withFrom(`/${locale}/admin/syarat/${id}${CATEGORY.test(fill) ? `?isi=${encodeURIComponent(fill)}` : ''}`, fromOf(form)));
}

/** Copies another requirement's lines into an empty draft; false when nothing was copied (the draft keeps its own). */
async function copyInto(token: string, draftId: string, sourceId: string): Promise<boolean> {
  try {
    const [draft, source] = await Promise.all([api.getRequirementDetail(token, draftId), api.getRequirementDetail(token, sourceId)]);
    if (draft.rules.length || !source.rules.length) return false;
    await api.saveRequirementDraft(token, draftId, {
      sourceUrl: source.sourceUrl,
      // Another route (or the same programme's other route) keeps the draft's own ePanduan category.
      sourceCategory: source.entryRoute === draft.entryRoute ? source.sourceCategory : draft.sourceCategory,
      rules: source.rules.map((r) => ({ ...r, officialText: r.officialText ?? '' })),
    });
    return true;
  } catch {
    // Rules another route cannot take (subjects of another exam) are refused; the empty draft opens instead.
    return false;
  }
}

/** Saves the requirement editor; with `intent=publish` it also publishes it. */
export async function saveRequirement(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  let state: EditorState;
  try {
    state = EditorState.parse(JSON.parse(text(form, 'state')));
  } catch {
    return { error: 'generic' };
  }
  const publish = text(form, 'intent') === 'publish';
  const { rules, problems } = checkLines(state.lines.map((l, i) => ({ ...l, key: String(i) })));
  if (problems.length) return { problems };
  if (publish && rules.length === 0) return { error: 'noRules' };
  const sourceUrl = state.sourceUrl.trim() || null;
  if (sourceUrl && !/^https?:\/\/\S+$/.test(sourceUrl)) return { error: 'invalid_source' };
  if (publish && !sourceUrl) return { error: 'missing_evidence' };

  const id = text(form, 'id');
  const token = await adminToken(locale);
  try {
    await api.saveRequirementDraft(token, id, { sourceUrl, sourceCategory: state.sourceCategory, rules });
    await keepFormTranslations(token, form);
    if (publish) await api.publishRequirement(token, id);
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  // Back to the programme's requirements, which say what was done ("draft saved" or "published").
  redirect(withFrom(`/${locale}/admin/program/${text(form, 'programId')}?tab=syarat&selesai=${publish ? 'terbit' : 'draf'}`, fromOf(form)));
}

export async function discardRequirement(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const token = await adminToken(locale);
  try {
    await api.discardRequirementDraft(token, text(form, 'id'));
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  redirect(withFrom(`/${locale}/admin/program/${text(form, 'programId')}?tab=syarat`, fromOf(form)));
}

/** Removes an entry route that has no requirements yet from a programme. */
/**
 * Removes one route from a programme with everything written for it: the admin's own draft (`draftId`), then the
 * route itself, so its tab no longer shows. Published requirements are not removed this way. Programmes accepted before routes were kept get theirs from ePanduan first.
 */
export async function removeEntryRoute(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const token = await adminToken(locale);
  const programId = text(form, 'programId');
  const entryRoute = text(form, 'entryRoute');
  const draftId = text(form, 'draftId');
  // Only these candidate categories of the route go (the tab removed); none given removes the whole route.
  const categories = form.getAll('categories').map(String).filter((c) => CATEGORY.test(c));
  const removed = (r: { entryRoute: string; sourceCategory: string | null }) =>
    r.entryRoute === entryRoute && (categories.length === 0 || (r.sourceCategory !== null && categories.includes(r.sourceCategory)));
  try {
    if (draftId) await api.discardRequirementDraft(token, draftId);
    const programme = await api.getProgrammeDetail(token, programId);
    if (programme.entryRoutes.length === 0 && programme.programCode) {
      const [found] = await api.listFoundProgrammes(token, [programme.programCode]);
      await api.setEntryRoutes(token, programId, found ? entryRoutesFromFound(found).filter((r) => !removed(r)) : []);
    } else {
      await api.removeEntryRoute(token, programId, entryRoute, categories);
    }
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  redirect(withFrom(`/${locale}/admin/program/${programId}?tab=syarat`, fromOf(form)));
}

/**
 * Turns ePanduan's requirement text into drafts, so the admin checks and edits instead of writing from nothing: one
 * draft per requirement slot (route and group of categories with the same text) that has none yet, or only the slot
 * given (`slot`), which then opens in the editor. Lines that cannot be checked as read stay as notes to finish.
 */
export async function draftFromEpanduan(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const token = await adminToken(locale);
  const programId = text(form, 'programId');
  const only = text(form, 'slot');
  let opened: string | null = null;
  try {
    const subjects = await subjectsForReading();
    const result = await syncEpanduanDrafts(token, programId, subjects, only || undefined);
    if (result === null) return { error: 'conflict' };
    opened = result.created.at(-1) ?? null;
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  if (only && opened) redirect(withFrom(`/${locale}/admin/syarat/${opened}?disalin=epanduan`, fromOf(form)));
  redirect(withFrom(`/${locale}/admin/program/${programId}?tab=syarat&selesai=dari-epanduan`, fromOf(form)));
}

/**
 * Refreshes the drafts of an institution's programmes from ePanduan once Syarat Khas has been read: missing drafts
 * are made, and drafts nobody has touched since they were made from Syarat Am get Syarat Khas too. Called by the
 * import tab when reading finishes; edited drafts are never replaced.
 */
export async function refreshEpanduanDrafts(locale: string, institutionId: string): Promise<{ created: number; updated: number }> {
  const token = await adminToken(isLocale(locale) ? locale : 'ms');
  let totals = { created: 0, updated: 0 };
  try {
    const programmes = await api.listInstitutionProgrammes(token, institutionId);
    totals = await syncProgrammes(token, programmes.filter((x) => x.status !== 'archived'));
  } catch {
    return totals;
  }
  if (totals.created || totals.updated) refresh();
  return totals;
}

/** Runs `work` on every item, a few at a time. */
async function fewAtATime<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const waiting = [...items];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let item = waiting.shift(); item !== undefined; item = waiting.shift()) await work(item);
    }),
  );
}

/** Brings the requirement drafts of these programmes up to date with ePanduan (see syncEpanduanDrafts). */
async function syncProgrammes(token: string, programmes: Array<{ id: string; programCode: string | null }>): Promise<{ created: number; updated: number }> {
  const totals = { created: 0, updated: 0 };
  // ePanduan's readings for every programme at once, instead of two requests per programme.
  const codes = programmes.flatMap((x) => (x.programCode ? [x.programCode] : []));
  if (codes.length === 0) return totals;
  const [found, special, subjects] = await Promise.all([api.listFoundProgrammes(token, codes), api.listSpecialRequirements(token, codes), subjectsForReading()]);
  const readings = { found: new Map(found.map((f) => [f.code, f])), special };
  await fewAtATime(
    programmes.filter((p) => p.programCode && readings.found.has(p.programCode)),
    async (p) => {
      const result = await syncEpanduanDrafts(token, p.id, subjects, undefined, readings).catch(() => null);
      totals.created += result?.created.length ?? 0;
      totals.updated += result?.updated ?? 0;
    },
  );
  return totals;
}

type ReadingSubjects = { subjects: MatchableSubject[]; validGrade: (subjectId: string, grade: string) => boolean };

/** The catalogue's subjects, as the requirement reader matches them. */
async function subjectsForReading(): Promise<ReadingSubjects> {
  const reference = await getReferenceData();
  const qualification = new Map(reference.subjects.map((s) => [s.id, s.qualification]));
  return {
    subjects: reference.subjects.map((s) => ({ id: s.id, qualification: s.qualification, keywords: [s.name, s.nameEn ?? '', ...s.aliases].filter(Boolean) })),
    validGrade: (subjectId, grade) => gradesFor(qualification.get(subjectId)).includes(grade),
  };
}

/** Two rule lists say the same thing (order, kind, values, sentence). */
function sameRules(a: Array<Partial<api.AdminRule>>, b: Array<Partial<api.AdminRule>>): boolean {
  const key = (r: Partial<api.AdminRule>) =>
    JSON.stringify([r.part, r.section ?? null, r.conditionType, r.minGrade ?? null, r.minValue === null || r.minValue === undefined ? null : Number(r.minValue), r.minCount ?? null, (r.officialText ?? '').trim(), r.subjectId ?? null, r.subjectIds ?? []]);
  return a.length === b.length && a.every((r, i) => key(r) === key(b[i]!));
}

/**
 * A programme's requirement drafts from its ePanduan text: one for each slot without a requirement (or only the
 * slot given), and an untouched draft made before Syarat Khas was read is filled again with it. Null when the
 * programme has no ePanduan reading.
 */
async function syncEpanduanDrafts(
  token: string,
  programId: string,
  reading: ReadingSubjects,
  only?: string,
  /** ePanduan's readings already fetched for many programmes (an institution at once). */
  readings?: { found: Map<string, api.FoundProgramme>; special: api.SpecialRequirement[] },
): Promise<{ created: string[]; updated: number } | null> {
  const programme = await api.getProgrammeDetail(token, programId);
  if (!programme.programCode) return null;
  const code = programme.programCode;
  const [found, special] = readings
    ? [readings.found.get(code), readings.special.filter((x) => x.code === code)]
    : await Promise.all([api.listFoundProgrammes(token, [code]).then((x) => x[0]), api.listSpecialRequirements(token, [code])]);
  if (!found) return null;
  const kept = new Set(programme.entryRoutes);
  const categories = found.categories.filter((c) => c.route && (kept.size === 0 || kept.has(c.route)));
  const result = { created: [] as string[], updated: 0 };
  for (const slot of requirementSlots(EntryRoutes, categories, special, programme.requirements)) {
    if (!slot.group || (only && slot.key !== only)) continue;
    const rules = rulesFromGroup(slot.group, reading.subjects, reading.validGrade);
    if (slot.versions.length === 0) {
      const { id } = await api.createRequirementDraft(token, { programId, entryRoute: slot.route, sourceCategory: slot.category });
      if (rules.length) await api.saveRequirementDraft(token, id, { sourceUrl: groupSourceUrl(slot.group), sourceCategory: slot.category, rules });
      result.created.push(id);
      continue;
    }
    // A first draft, made from Syarat Am before Syarat Khas was read, and not edited since: take Syarat Khas too.
    const [only1] = slot.versions;
    if (slot.versions.length !== 1 || only1!.status !== 'draft') continue;
    if (slot.group.special && slot.group.special.status !== 'done') continue;
    const detail = await api.getRequirementDetail(token, only1!.id);
    // Creating a draft and saving its rules are two requests: one that stopped in between left an empty draft.
    if (detail.rules.length === 0 && rules.length > 0) {
      await api.saveRequirementDraft(token, only1!.id, { sourceUrl: groupSourceUrl(slot.group), sourceCategory: slot.category, rules });
      result.updated += 1;
      continue;
    }
    if (!slot.group.special) continue;
    const withoutSpecial = rulesFromGroup({ ...slot.group, special: null }, reading.subjects, reading.validGrade);
    if (sameRules(detail.rules, withoutSpecial) && !sameRules(detail.rules, rules)) {
      await api.saveRequirementDraft(token, only1!.id, { sourceUrl: detail.sourceUrl ?? groupSourceUrl(slot.group), sourceCategory: slot.category, rules });
      result.updated += 1;
    }
  }
  return result;
}

/**
 * Reads one programme's requirements again from its ePanduan text (after the reader improved): a published
 * requirement that now reads differently gets a new draft version, a draft nobody edited is refilled, and anything a
 * person edited is left alone. Nothing is published.
 */
async function rereadProgramme(
  token: string,
  programId: string,
  reading: ReadingSubjects,
  readings: { found: Map<string, api.FoundProgramme>; special: api.SpecialRequirement[] },
): Promise<Omit<RereadSummary, 'programmes'>> {
  const out: Omit<RereadSummary, 'programmes'> = { created: 0, refilled: 0, same: 0, skipped: [] };
  const programme = await api.getProgrammeDetail(token, programId);
  const found = programme.programCode ? readings.found.get(programme.programCode) : undefined;
  if (!found) return out;
  const special = readings.special.filter((x) => x.code === programme.programCode);
  const kept = new Set(programme.entryRoutes);
  const categories = found.categories.filter((c) => c.route && (kept.size === 0 || kept.has(c.route)));
  for (const slot of requirementSlots(EntryRoutes, categories, special, programme.requirements)) {
    if (!slot.group) continue; // written without ePanduan
    const latest = newestVersion(slot.versions);
    const rules = rulesFromGroup(slot.group, reading.subjects, reading.validGrade);
    if (rules.length === 0) continue;
    const specialStatus = slot.group.special?.status ?? null;
    if (!latest) {
      // No requirement for this slot yet: a first draft, as drafting from ePanduan makes.
      if (specialStatus === 'pending' || specialStatus === 'failed') {
        out.skipped.push({ programId, name: programme.name, reason: 'special_not_read' });
        continue;
      }
      const { id } = await api.createRequirementDraft(token, { programId, entryRoute: slot.route, sourceCategory: slot.category });
      await api.saveRequirementDraft(token, id, { sourceUrl: groupSourceUrl(slot.group), sourceCategory: slot.category, rules });
      out.created += 1;
      continue;
    }
    const detail = await api.getRequirementDetail(token, latest.id);
    const decision = rereadDecision({ latest: detail, same: sameRules(detail.rules, rules), special: specialStatus });
    const body = { sourceUrl: detail.sourceUrl ?? groupSourceUrl(slot.group), sourceCategory: slot.category, rules };
    if (decision.kind === 'same') out.same += 1;
    else if (decision.kind === 'skip') out.skipped.push({ programId, name: programme.name, reason: decision.reason });
    else if (decision.kind === 'refill') {
      await api.saveRequirementDraft(token, latest.id, body);
      out.refilled += 1;
    } else {
      const { id } = await api.createRequirementDraft(token, { programId, entryRoute: slot.route, sourceCategory: slot.category });
      await api.saveRequirementDraft(token, id, body);
      out.created += 1;
    }
  }
  return out;
}

/** Reads programmes' requirements again from ePanduan, institution by institution (see rereadProgramme); only one
 * institution's when the form names it. */
export async function rereadFromEpanduan(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const token = await adminToken(localeOf(form));
  const summary: RereadSummary = { programmes: 0, created: 0, refilled: 0, same: 0, skipped: [] };
  try {
    const only = text(form, 'institutionId');
    const [all, reading] = await Promise.all([api.listInstitutions(token), subjectsForReading()]);
    for (const institution of only ? all.filter((i) => i.id === only) : all) {
      const programmes = (await api.listInstitutionProgrammes(token, institution.id)).filter((p) => p.programCode && p.status !== 'archived');
      if (programmes.length === 0) continue;
      const codes = programmes.map((p) => p.programCode!);
      const [found, special] = await Promise.all([api.listFoundProgrammes(token, codes), api.listSpecialRequirements(token, codes)]);
      const readings = { found: new Map(found.map((f) => [f.code, f])), special };
      for (const p of programmes) {
        summary.programmes += 1;
        try {
          const r = await rereadProgramme(token, p.id, reading, readings);
          summary.created += r.created;
          summary.refilled += r.refilled;
          summary.same += r.same;
          summary.skipped.push(...r.skipped);
        } catch {
          summary.skipped.push({ programId: p.id, name: p.name, reason: 'failed' });
        }
      }
    }
  } catch (err) {
    return { error: errorKey(err) };
  }
  if (summary.created || summary.refilled) refresh();
  return { reread: summary, savedAt: Date.now() };
}

/** Starts reading an institution's programmes on ePanduan; the import tab shows the progress and then the result. */
export async function startEpanduanImport(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const locale = localeOf(form);
  const code = EpanduanInstitutions.find((x) => x.code === text(form, 'code'))?.code;
  if (!code) return { error: 'generic' };
  const token = await adminToken(locale);
  try {
    await api.startEpanduanRun(token, code);
  } catch (err) {
    // Already being read (for example from another tab): the tab simply shows that run.
    if (!(err instanceof api.AdminApiError && err.code === 'run_in_progress')) return { error: errorKey(err) };
  }
  refresh();
  return { savedAt: Date.now() };
}

/** Reads the Kolej Vokasional portal now, instead of waiting for the yearly reading. */
export async function readKvPortal(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const token = await adminToken(localeOf(form));
  try {
    await api.startKvReading(token);
  } catch (err) {
    // Already being read: the tab simply shows that reading.
    if (!(err instanceof api.AdminApiError && err.code === 'run_in_progress')) return { error: errorKey(err) };
  }
  refresh();
  return { savedAt: Date.now() };
}

/** Makes the drafts of Kolej Vokasional or the school packages from the newest official data. Nothing is published. */
export async function loadAfterForm3Drafts(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const source = text(form, 'source');
  if (source !== 'kv' && source !== 'kpm') return { error: 'generic' };
  const token = await adminToken(localeOf(form));
  try {
    const afterForm3 = await api.loadAfterForm3(token, source);
    refresh();
    return { savedAt: Date.now(), afterForm3 };
  } catch (err) {
    return { error: errorKey(err) };
  }
}

/** The admin read KPM's circulars for this year; the reminder goes until next July. */
export async function confirmPackagesChecked(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const token = await adminToken(localeOf(form));
  try {
    await api.markPackagesChecked(token);
  } catch (err) {
    return { error: errorKey(err) };
  }
  refresh();
  return { savedAt: Date.now() };
}

const FACT_KEYS = [
  'programCode',
  'internalCode',
  'faculty',
  'necCode',
  'studyMode',
  'campuses',
  'hasInterview',
  'isStem',
  'isTvet',
  'bumiputeraOnly',
  'jointDegree',
  'feeder',
  'careers',
  'fees',
  'note',
  'sourceUrl',
] as const;

/**
 * Accepts the chosen found programmes: a new one becomes a draft of this institution (with its average merit), a
 * changed one gets only its changed details (a draft directly, a published programme as a change). Everything is
 * worked out again here from the stored run and the catalogue, so only rows that may be accepted are saved. Nothing
 * reaches students before an admin publishes it. The import tab sends a few programmes at a time and shows how far it is.
 */
export async function acceptFoundProgrammes(locale: string, institutionId: string, codes: string[]): Promise<AdminFormState> {
  const chosen = new Set(codes);
  if (!institutionId || chosen.size === 0) return { error: 'generic' };
  const token = await adminToken(isLocale(locale) ? locale : 'ms');
  let comparison;
  let necField: Map<string, string | null>;
  try {
    const institution = await api.getInstitutionDetail(token, institutionId);
    if (!institution.epanduanCode) return { error: 'conflict' };
    const [{ run }, existing, nec] = await Promise.all([
      api.latestEpanduanRun(token, institution.epanduanCode),
      api.listInstitutionProgrammes(token, institutionId),
      api.listNecFields(token),
    ]);
    if (!run || run.status === 'running') return { error: 'conflict' };
    necField = new Map(nec.map((n) => [n.code, n.fieldId]));
    comparison = compareFound(run.programmes, existing, new Set(necField.keys()));
  } catch (err) {
    return { error: errorKey(err) };
  }

  const imported = { created: 0, updated: 0, failed: 0, failures: [] as Array<{ name: string; error: AdminErrorKey }> };
  // Each programme's requirements become drafts as soon as it is saved, so a long accept cut short (a timeout, a
  // restart) still leaves every saved programme with its drafts; the import tab fills any gaps when opened.
  const reading = await subjectsForReading().catch(() => null);
  await fewAtATime(comparison.rows.filter((r) => chosen.has(r.found.code) && acceptable(r)), async (row) => {
    try {
      let id: string;
      if (row.status === 'new') {
        ({ id } = await api.createProgramme(token, { ...draftFromFound(row.found, necField), institutionId }));
        imported.created += 1;
      } else if (onlyRoutesChanged(row)) {
        id = row.existing!.id;
        imported.updated += 1;
      } else {
        const detail = await api.getProgrammeDetail(token, row.existing!.id);
        const base = detail.pendingChanges ?? detail;
        const current = {
          name: base.name,
          durationSemesters: base.durationSemesters,
          fieldIds: base.fieldIds,
          ...Object.fromEntries(FACT_KEYS.map((k) => [k, base[k]])),
        } as api.ProgrammeBody;
        await api.updateProgramme(token, row.existing!.id, updateFromFound(current, row, necField));
        id = row.existing!.id;
        imported.updated += 1;
      }
      if (row.found.merit !== null && row.found.year) await api.recordAverageMerit(token, id, { intakeYear: row.found.year, averageMerit: row.found.merit });
      const routes = entryRoutesFromFound(row.found);
      if (routes.length) await api.setEntryRoutes(token, id, routes);
      if (reading) await syncEpanduanDrafts(token, id, reading).catch(() => null);
    } catch (err) {
      imported.failed += 1;
      imported.failures.push({ name: `${row.found.code} ${row.found.name}`, error: errorKey(err) });
      console.error(`ePanduan accept: ${row.found.code} not saved`, err);
    }
  });
  refresh();
  return { savedAt: Date.now(), imported };
}

/** Hides an institution's present ePanduan updates from the home page; later ones show again. */
export async function dismissEpanduanUpdates(locale: string, institutionId: string): Promise<{ ok: boolean }> {
  const token = await adminToken(isLocale(locale) ? locale : 'ms');
  try {
    await markInstitutionSeen(token, institutionId);
  } catch {
    return { ok: false };
  }
  refresh();
  return { ok: true };
}

/**
 * Starts reading Syarat Khas for the programmes about to be accepted, in the background, all in one go. Drafts made
 * before it is read take it in when reading finishes, or at the latest when they are published.
 */
export async function readSpecialFor(locale: string, institutionId: string, codes: string[]): Promise<void> {
  const token = await adminToken(isLocale(locale) ? locale : 'ms');
  try {
    const { epanduanCode } = await api.getInstitutionDetail(token, institutionId);
    for (let i = 0; epanduanCode && i < codes.length; i += 100) await api.readSpecialRequirements(token, epanduanCode, codes.slice(i, i + 100));
  } catch (err) {
    console.error('ePanduan: Syarat Khas not requested', err);
  }
}

export interface CopyRequirementState {
  doneAt?: number;
  created?: number;
  skipped?: Array<{ programId: string; reason: 'not_found' | 'same_programme' | 'other_institution' | 'draft_exists' }>;
  error?: AdminErrorKey;
}

/** "Use for other programmes": copies this requirement into the chosen programmes as new drafts. */
export async function copyRequirementToProgrammes(_prev: CopyRequirementState, form: FormData): Promise<CopyRequirementState> {
  const locale = localeOf(form);
  const id = text(form, 'id');
  const programIds = form.getAll('programIds').map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const part = text(form, 'part') === 'all' ? 'all' : 'general';
  if (!id || programIds.length === 0) return { error: 'generic' };
  const token = await adminToken(locale);
  try {
    const out = await api.copyRequirement(token, id, { programIds, part });
    refresh();
    return { doneAt: Date.now(), created: out.created.length, skipped: out.skipped };
  } catch (err) {
    return { error: errorKey(err) };
  }
}

export interface CatalogueDataState {
  doneAt?: number;
  /** What the action did, for the confirmation. */
  done?: { action: 'read_special' | 'create_drafts' | 'add_special'; count: number; updated?: number; failed?: number };
  error?: AdminErrorKey;
}

/**
 * Completes an institution's catalogue data in bulk:
 * - read_special: reads Syarat Khas again where it failed or was never read (in the background, politely);
 * - create_drafts: makes the missing requirement drafts from ePanduan (and gives untouched drafts their Syarat Khas);
 * - add_special: for requirements published with Syarat Am only, a new version draft with the Syarat Khas lines added
 *   to the published lines. Published versions stay until the drafts are published.
 */
export async function fixCatalogueData(_prev: CatalogueDataState, form: FormData): Promise<CatalogueDataState> {
  const locale = localeOf(form);
  const institutionId = text(form, 'institutionId');
  const action = text(form, 'action');
  if (!institutionId || !['read_special', 'create_drafts', 'add_special'].includes(action)) return { error: 'generic' };
  const token = await adminToken(locale);
  try {
    if (action === 'create_drafts') {
      const r = await refreshEpanduanDrafts(locale, institutionId);
      return { doneAt: Date.now(), done: { action, count: r.created, updated: r.updated } };
    }
    const report = await loadCatalogueData(token, institutionId);
    if (action === 'read_special') {
      const institution = await api.getInstitutionDetail(token, institutionId);
      if (!institution.epanduanCode) return { error: 'conflict' };
      const codes = [...new Set(report.slots.filter((s) => s.issues.includes('special_failed') || s.issues.includes('special_unread')).map((s) => s.programCode!))];
      let pending = 0;
      for (let i = 0; i < codes.length; i += 200) pending += (await api.readSpecialRequirements(token, institution.epanduanCode, codes.slice(i, i + 200))).pending;
      return { doneAt: Date.now(), done: { action, count: pending } };
    }
    const reading = await subjectsForReading();
    let count = 0;
    let failed = 0;
    for (const slot of report.slots.filter((s) => s.issues.includes('without_special') && s.group)) {
      try {
        const published = await api.getRequirementDetail(token, slot.publishedId!);
        const special = rulesFromGroup(slot.group!, reading.subjects, reading.validGrade).filter((r) => r.part === 'special');
        if (special.length === 0) continue;
        // The published lines stay as they are (an admin may have corrected them); Syarat Khas follows in new groups.
        const offset = Math.max(0, ...published.rules.map((r) => r.orGroup));
        const rules = [
          ...published.rules.map((r) => ({ ...r, officialText: r.officialText ?? '' })),
          ...special.map((r, i) => ({ ...r, orGroup: r.orGroup + offset, position: published.rules.length + i })),
        ];
        const { id } = await api.createRequirementDraft(token, { programId: slot.programId, entryRoute: slot.route, sourceCategory: slot.category });
        await api.saveRequirementDraft(token, id, { sourceUrl: published.sourceUrl ?? groupSourceUrl(slot.group!), sourceCategory: slot.category, rules });
        count += 1;
      } catch (err) {
        failed += 1;
        console.error(`catalogue data: Syarat Khas not added for ${slot.programCode} ${slot.route}`, err);
      }
    }
    refresh();
    return { doneAt: Date.now(), done: { action: 'add_special', count, failed } };
  } catch (err) {
    return { error: errorKey(err) };
  }
}
