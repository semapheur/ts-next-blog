//import { mystParser } from 'myst-parser'
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeCitation from "rehype-citation";
import rehypeImgSize from "rehype-img-size";
import rehypeKatex from "rehype-katex";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
//import sectionize from 'remark-sectionize'

import { rehypeFancyLists, rehypeMathref } from "lib/utils/rehype";
import { SITE_KATEX_OPTIONS } from "lib/utils/katexConfig";

export const remarkPlugins = [remarkGfm, remarkMath];
export const rehypePlugins = [
  rehypeSlug,
  rehypeAutolinkHeadings,
  [
    rehypeCitation,
    {
      bibliography: "content/data/references.bib",
      csl: "harvard1",
    },
  ],
  [rehypeImgSize, { dir: "public" }],
  rehypePrettyCode,
  [rehypeKatex, SITE_KATEX_OPTIONS],
  rehypeMathref,
  rehypeFancyLists,
];
