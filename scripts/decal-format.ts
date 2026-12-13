export const decalModes = {
  fast: "f",
  default: "d",
  inbetween: "i",
  shell: "s",
  pole: "pole",
} as const;

export const globToRegex = (pattern: string): RegExp => {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped.replace(/\*/g, "[^/]*")}$`);
};

export const pbrMetals: Readonly<Record<string, number>> = {
  iron: 230,
  gold: 231,
  aluminum: 232,
  chrome: 233,
  copper: 234,
  lead: 235,
  platinum: 236,
  silver: 237,
};
