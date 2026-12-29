/** Drops the word "grade" before a Tahap Penguasaan: "At least grade TP3" reads "At least TP3". */
export const withoutGradeWord = (text: string) => {
  const plain = text.replace(/\b(?:gred|grade) (?=TP\d)/gi, '');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
};
