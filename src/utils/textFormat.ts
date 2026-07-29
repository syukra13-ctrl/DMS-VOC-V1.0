export function toProperCase(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .split(' ')
    .map(word => {
      if (!word) return '';
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

export function toUpperCaseText(text: string): string {
  if (!text) return '';
  return text.toUpperCase();
}
