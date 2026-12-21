import "katex/contrib/mhchem";

export const SITE_KATEX_MACROS: Record<string, string> = {
  "\\d": "\\mathrm{d}",
  "\\D": "\\mathrm{D}",
  "\\mat": "\\mathbf{#1}",
  "\\atanh": "\\operatorname{atanh}",
  "\\norm": "\\lVert{#1}\\rVert",
  "\\Norm": "\\left\\lVert{#1}\\right\\rVert",
  "\\tleq": "\\overset{\\tiny{\\mathbf{\\triangle}}}{\\leq}",
  "\\deq": "\\overset{\\text{d}}{=}",
  "\\eqas": "\\overset{\\text{a.s.}}{=}",
  "\\eqae": "\\overset{\\text{a.e.}}{=}",
  "\\iid": "\\overset{\\text{iid}}{\\sim}",
  "\\unitvec": "\\hat{\\mathbf{#1}}",
  "\\unitsym": "\\hat{\\boldsymbol{#1}}",
  "\\eqref": "\\href{###1}{(\\text{#1})}",
  "\\ref": "\\href{###1}{\\text{#1}}",
  "\\label": "\\htmlId{#1}{\\text{#1}}",
  "\\unit": "\\,\\mathrm{#1}",
  "\\tunit": "\\mathrm{#1}",
  "\\sinc": "\\operatorname{sinc}",
  "\\scinot": "#1 \\times 10^{#2}",
};

export function siteKatexTrust(context: { command: string }): boolean {
  return ["\\htmlId", "\\href"].includes(context.command);
}

export const SITE_KATEX_OPTIONS = {
  trust: siteKatexTrust,
  maxExpand: 10000,
  macros: SITE_KATEX_MACROS,
};
