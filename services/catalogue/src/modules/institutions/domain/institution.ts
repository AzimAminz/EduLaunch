import { AggregateRoot, DomainError } from '@edulaunch/ddd';
import { EPANDUAN_CODE_PATTERN, InstitutionTypes, MalaysianStates, type InstitutionType } from '@edulaunch/contracts';

export interface InstitutionDetails {
  name: string;
  shortName: string | null;
  type: string;
  websiteUrl: string | null;
  state?: string | null;
  /** Its ePanduan code (UC); left as it was when not given. */
  epanduanCode?: string | null;
}

interface InstitutionProps {
  name: string;
  shortName: string | null;
  type: InstitutionType;
  websiteUrl: string | null;
  state: string | null;
  epanduanCode: string | null;
}

/**
 * A university, polytechnic or college that offers programmes. Reference data: admins add and edit it directly.
 * Deleting removes everything under it, so the admin types its name to confirm.
 */
export class Institution extends AggregateRoot<string, InstitutionProps> {
  static create(id: string, details: InstitutionDetails): Institution {
    return new Institution(id, Institution.validated(details));
  }

  static restore(id: string, props: InstitutionProps): Institution {
    return new Institution(id, props);
  }

  get name(): string {
    return this.props.name;
  }

  /** What the admin types to confirm a delete: the short name when there is one, otherwise the full name. */
  get confirmationText(): string {
    return this.props.shortName ?? this.props.name;
  }

  update(details: InstitutionDetails): void {
    this.props = {
      ...this.props,
      ...Institution.validated({
        ...details,
        state: details.state === undefined ? this.props.state : details.state,
        epanduanCode: details.epanduanCode === undefined ? this.props.epanduanCode : details.epanduanCode,
      }),
    };
  }

  /** Checks what the admin typed before everything under the institution is deleted. */
  confirmDeletion(typed: string): void {
    if (typed.trim().toLocaleLowerCase() !== this.confirmationText.toLocaleLowerCase()) {
      throw new DomainError('confirmation_mismatch', `Type ${this.confirmationText} to confirm`);
    }
  }

  private static validated(d: InstitutionDetails): InstitutionProps {
    const name = d.name.trim();
    if (name.length < 3 || name.length > 160) throw new DomainError('invalid_institution', 'Name must be 3 to 160 characters');
    const shortName = d.shortName?.trim() || null;
    if (shortName && shortName.length > 20) throw new DomainError('invalid_institution', 'Short name must be at most 20 characters');
    if (!(InstitutionTypes as readonly string[]).includes(d.type)) throw new DomainError('invalid_institution', `Unknown institution type ${d.type}`);
    const websiteUrl = d.websiteUrl?.trim() || null;
    if (websiteUrl && (!/^https?:\/\/\S+$/.test(websiteUrl) || websiteUrl.length > 300)) {
      throw new DomainError('invalid_source', 'The website must be a web link (https://…)');
    }
    const state = d.state?.trim() || null;
    if (state && !(MalaysianStates as readonly string[]).includes(state)) throw new DomainError('invalid_institution', `Unknown state ${state}`);
    const epanduanCode = d.epanduanCode?.trim().toUpperCase() || null;
    if (epanduanCode && !EPANDUAN_CODE_PATTERN.test(epanduanCode)) throw new DomainError('invalid_institution', 'The ePanduan code has two letters, for example UC');
    return { name, shortName, type: d.type as InstitutionType, websiteUrl, state, epanduanCode };
  }
}
