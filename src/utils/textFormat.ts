export function toUpperCaseText(text: string): string {
  if (!text) return '';
  return text.toUpperCase();
}

export function toProperCase(text: string): string {
  if (!text) return '';
  return text.toUpperCase(); // Fallback to uppercase per requirements
}

