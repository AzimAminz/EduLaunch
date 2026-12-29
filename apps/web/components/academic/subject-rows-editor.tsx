"use client";

import { useMemo, useState } from "react";
import { MASTERY_MAX, MAX_SUBJECTS_PER_RECORD } from "@edulaunch/contracts";
import {
  cleanSubjectName,
  matchOfficialSubject,
  sortRows,
  type SubjectOption,
  type SubjectRow,
} from "@/lib/profile/records";
import { format, type Dictionary, type Locale } from "@/lib/i18n/locale";
import { Dropdown } from "@/components/ui/dropdown";
import { Modal } from "@/components/ui/modal";

interface SubjectRowsEditorProps {
  locale: Locale;
  t: Dictionary["academic"];
  subjects: SubjectOption[];
  grades: readonly string[];
  rows: SubjectRow[];
  onChange: (update: (rows: SubjectRow[]) => SubjectRow[]) => void;
  gradeColumn: string;
  /** Form 1–3: also ask for each subject's Tahap Penguasaan (optional). */
  mastery?: boolean;
  /** Yellow grade fields, for SPM targets. */
  highlight?: boolean;
  /** Mark rows without a grade (after a failed save). */
  showMissing?: boolean;
  /** Rows read from a slip that need a look, with why (subject id → reason). */
  flagged?: ReadonlyMap<string, string>;
}

/**
 * The subject table shared by every results form: one row per subject with a grade (system dropdown),
 * × to remove, and "Add subject" that searches the official list or keeps a subject the student typed.
 */
export function SubjectRowsEditor({
  locale,
  t,
  subjects,
  grades,
  rows,
  onChange,
  gradeColumn,
  mastery,
  highlight,
  showMissing,
  flagged,
}: SubjectRowsEditorProps) {
  const byId = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );
  const [removing, setRemoving] = useState<{ subjectId: string; name: string } | null>(null);
  const available = subjects.filter(
    (s) => !rows.some((r) => r.subjectId === s.id),
  );
  const missing = rows.filter((r) => !r.grade).length;
  const gradeOptions = grades.map((g) => ({ value: g, label: g }));

  const nameOf = (row: SubjectRow) =>
    row.customName ?? byId.get(row.subjectId)?.name ?? "";
  const categoryOf = (row: SubjectRow) =>
    row.customName
      ? t.categories.custom
      : (t.categories[
          (byId.get(row.subjectId)?.category ??
            "other") as keyof typeof t.categories
        ] ?? t.categories.other);

  const setGrade = (subjectId: string, grade: string) =>
    onChange((all) =>
      all.map((r) => (r.subjectId === subjectId ? { ...r, grade } : r)),
    );
  const setMastery = (subjectId: string, level: string) =>
    onChange((all) =>
      all.map((r) =>
        r.subjectId === subjectId
          ? { ...r, masteryLevel: level ? Number(level) : null }
          : r,
      ),
    );
  // Highest first, and a way to leave it empty again.
  const masteryOptions = [
    ...Array.from({ length: MASTERY_MAX }, (_, i) => ({
      value: String(MASTERY_MAX - i),
      label: `TP${MASTERY_MAX - i}`,
    })),
    { value: "", label: "–" },
  ];
  const remove = (subjectId: string) =>
    onChange((all) => all.filter((r) => r.subjectId !== subjectId));
  const add = (row: SubjectRow) =>
    onChange((all) => sortRows([...all, row], subjects, locale));
  const addOfficial = (subjectId: string) => {
    if (subjectId && !rows.some((r) => r.subjectId === subjectId))
      add({ subjectId, grade: "" });
  };
  const addTyped = (typed: string) => {
    const name = cleanSubjectName(typed);
    if (!name) return;
    // "add maths" is the official Matematik Tambahan, not a new subject.
    const official = matchOfficialSubject(name, subjects);
    if (official) return addOfficial(official.id);
    if (
      rows.some(
        (r) => r.customName?.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    )
      return;
    add({ subjectId: crypto.randomUUID(), grade: "", customName: name });
  };

  return (
    <>
      <div className="rounded-[12px] border border-line">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th
                scope="col"
                className="rounded-tl-[12px] bg-bg px-3 py-2.5 font-medium sm:px-4"
              >
                {t.colSubject}
              </th>
              <th
                scope="col"
                className="hidden bg-bg px-3 py-2.5 font-medium sm:table-cell"
              >
                {t.colCategory}
              </th>
              <th scope="col" className="bg-bg px-3 py-2.5 font-medium">
                {gradeColumn}
              </th>
              {mastery && (
                <th scope="col" className="bg-bg px-1 py-2.5 font-medium sm:px-3">
                  {t.mastery.column}
                </th>
              )}
              <td className="w-10 rounded-tr-[12px] bg-bg" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const name = nameOf(row);
              return (
                <tr key={row.subjectId} className={`border-t border-line ${flagged?.has(row.subjectId) ? "bg-cream" : ""}`}>
                  <th scope="row" className="px-3 py-2 font-semibold sm:px-4">
                    {name}
                    {flagged?.has(row.subjectId) && (
                      <span className="block text-[12px] font-normal text-[#8a6100]">{flagged.get(row.subjectId)}</span>
                    )}
                  </th>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    <span
                      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs ${row.customName ? "bg-cream text-navy" : "bg-bg text-muted"}`}
                    >
                      {categoryOf(row)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <Dropdown
                      className={mastery ? "w-[76px] sm:w-[96px]" : "w-[96px]"}
                      size="sm"
                      label={format(t.gradeFor, { subject: name })}
                      hideLabel
                      value={row.grade}
                      onChange={(grade) => setGrade(row.subjectId, grade)}
                      options={gradeOptions}
                      placeholder={t.chooseGrade}
                      noMatchesLabel={t.noMatches}
                      searchable={false}
                      highlight={highlight}
                      invalid={showMissing && !row.grade}
                    />
                  </td>
                  {mastery && (
                    <td className="px-1 py-2 sm:px-3">
                      <Dropdown
                        className="w-[72px] sm:w-[96px]"
                        size="sm"
                        label={format(t.mastery.levelFor, { subject: name })}
                        hideLabel
                        value={row.masteryLevel ? String(row.masteryLevel) : ""}
                        onChange={(level) => setMastery(row.subjectId, level)}
                        options={masteryOptions}
                        placeholder="TP"
                        noMatchesLabel={t.noMatches}
                        searchable={false}
                      />
                    </td>
                  )}
                  <td className="pr-2 text-right">
                    <button
                      type="button"
                      onClick={() => setRemoving({ subjectId: row.subjectId, name })}
                      aria-label={format(t.remove, { subject: name })}
                      className="rounded-md px-2 py-1 text-lg leading-none text-muted hover:bg-bg hover:text-navy"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rows.length >= MAX_SUBJECTS_PER_RECORD ? (
        <p className="rounded-[10px] bg-cream px-4 py-3 text-[13px]">
          {format(t.limitReached, { max: MAX_SUBJECTS_PER_RECORD })}
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Dropdown
            label={t.addSubject}
            hideLabel
            value=""
            onChange={addOfficial}
            options={available.map((s) => ({
              value: s.id,
              label: s.name,
              keywords: s.keywords,
            }))}
            placeholder={t.addPlaceholder}
            noMatchesLabel={t.noMatches}
            createLabel={(name) => format(t.addCreate, { name })}
            onCreate={addTyped}
            resetAfterChoice
          />
          <p className="text-xs text-muted">{t.addHint}</p>
        </div>
      )}

      {/* Only what the student needs to act on. */}
      {missing > 0 && (
        <p className="text-[13px] text-muted">
          {format(t.check, { count: rows.length })} ·{" "}
          {format(t.checkMissing, { count: missing })}
        </p>
      )}
      {rows.some((r) => r.customName) && (
        <p className="text-[13px] text-muted">{t.customHint}</p>
      )}

      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        alert
        tone="danger"
        title={t.popups.removeTitle}
        description={removing ? format(t.popups.removeBody, { subject: removing.name }) : undefined}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        }
        footer={
          <>
            <button
              type="button"
              data-autofocus
              onClick={() => setRemoving(null)}
              className="inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50"
            >
              {t.popups.removeCancel}
            </button>
            <button
              type="button"
              onClick={() => {
                if (removing) remove(removing.subjectId);
                setRemoving(null);
              }}
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[#b33a35] px-4 text-sm font-semibold text-white hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
            >
              {t.popups.removeConfirm}
            </button>
          </>
        }
      />
    </>
  );
}
