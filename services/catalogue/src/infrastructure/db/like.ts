/** The ILIKE pattern for "contains this text", with the text's own % and _ read as plain characters. */
export const containing = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
