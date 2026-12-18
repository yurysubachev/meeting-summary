/** Русское склонение после числительного: 1 знак, 2 знака, 5 знаков. */
export function plural(number: number, forms: [string, string, string]): string {
  const mod10 = number % 10;
  const mod100 = number % 100;

  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

/** Число с пробелами между разрядами: 2 000. */
export function formatCount(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatCountWithUnit(value: number, forms: [string, string, string]): string {
  return `${formatCount(value)} ${plural(value, forms)}`;
}
