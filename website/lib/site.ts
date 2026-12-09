export const REPO = "Rudrasamadhiya/onepeek";
export const PKG = "onepeek";
export const VERSION = "0.3.0";
export const GITHUB = `https://github.com/${REPO}`;
export const NPM = `https://www.npmjs.com/package/${PKG}`;
export const DOCS = `${GITHUB}#readme`;

export const asset = (p: string) => `${process.env.NEXT_PUBLIC_BASE ?? ""}${p}`;
