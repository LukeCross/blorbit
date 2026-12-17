// MONETIZED=false disables coffee links, video ads and related consent and policy text.
// ADS_TXT controls publication of the seller list independently.
export const MONETIZED = (process.env.MONETIZED ?? 'true').trim().toLowerCase() !== 'false';
