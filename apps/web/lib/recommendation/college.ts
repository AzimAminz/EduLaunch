/** A course at a Kolej Vokasional: by its institution, or by its name when it is a general entry without one. */
export const isCollegeCourse = (item: { programName: string; details: { institutionId: string | null } }, isCollege: (institutionId: string | null) => boolean) =>
  item.details.institutionId ? isCollege(item.details.institutionId) : /kolej vokasional|vocational college/i.test(item.programName);
