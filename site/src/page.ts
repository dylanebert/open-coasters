import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { boundedPath } from './paths';
import { Marked } from 'marked';
import { githubIcon, styles, themeScript } from './chrome';
import { recipeControls } from './recipe-controls';
export const base = '/open-coasters/';
const repo = 'https://github.com/dylanebert/open-coasters';
const slug = (s: string) => s.toLowerCase().replace(/<[^>]*>/g,'').replace(/[^\w\s-]/g,'').replace(/\s/g,'-');
const headingAnchor = / <a name="([\w-]+)"><\/a>$/;
const inlineAnchor = /^<span id="([\w-]+)">$/;
const headingId = (text: string) => headingAnchor.exec(text)?.[1] ?? slug(text);
export function render(root: string, sourceRef = 'main') {
  const source = `${repo}/blob/${sourceRef}/`;
  const spec = readFileSync(boundedPath(root,'spec.md'),'utf8');
  const parser = new Marked();
  const tokens = parser.lexer(spec);
  // Contents is useful in Markdown and llms.txt, but omitted from the site.
  const at = tokens.findIndex(t=>t.type==='heading' && t.text.toLowerCase()==='contents');
  if(at<0) throw Error('Missing Contents');
  const outline = tokens[at+1]?.type==='space' ? at+2 : at+1;
  if(tokens[outline]?.type!=='list') throw Error('Missing Contents list');
  tokens.splice(at,outline-at+1);
  const ids = new Set<string>();
  parser.walkTokens(tokens,t=>{
    const id = t.type==='heading' ? headingId(t.text) : t.type==='html' ? inlineAnchor.exec(t.text)?.[1] : undefined;
    if(!id) return;
    if(ids.has(id)) throw Error(`Duplicate anchor: ${id}`);
    ids.add(id);
  });
  const assets = new Set<string>();
  function url(value: string): string {
    if(value.startsWith('https://dylanebert.com/open-coasters/')) return base+value.slice('https://dylanebert.com/open-coasters/'.length);
    if(/^(https?:|mailto:)/.test(value)) return value;
    const [path='',hash] = value.split('#');
    const file = path ? relative(resolve(root), boundedPath(root,path)) : 'spec.md';
    if(file==='spec.md') {
      if(hash && !ids.has(hash)) throw Error(`Missing anchor: spec.md#${hash}`);
      return '#'+(hash || 'open-coasters');
    }
    if(!existsSync(resolve(root,file))) throw Error(`Missing local target: ${file}`);
    if(/\.(png|jpg|svg)$/.test(file)) {assets.add(file); return base+file;}
    return source+file+(hash?'#'+hash:'');
  }
  const rewriteAttributes = (text: string, link: (value: string) => string) =>
    text.replace(/(src|srcset|href)="([^"]+)"/g,(_,attr,value)=>`${attr}="${link(value)}"`);
  const renderer = new parser.Renderer();
  renderer.heading = function({text,depth,tokens}) {
    const label = headingAnchor.test(text) ? tokens.slice(0,-2) : tokens;
    return `<h${depth} id="${headingId(text)}">${this.parser.parseInline(label).trimEnd()}</h${depth}>\n`;
  };
  renderer.link = function({href,tokens}) { return `<a href="${url(href)}">${this.parser.parseInline(tokens)}</a>`; };
  renderer.image = ({href,text}) => `<img src="${url(href)}" alt="${text.replaceAll('"','&quot;')}">`;
  renderer.html = ({text}) => rewriteAttributes(text,url);
  parser.use({renderer});
  const body = recipeControls(parser.parser(tokens));
  // Keep the complete narrative, including reference disclosures and figure descriptions.
  const publicUrl = (value: string) => url(value).replace(/^#/,base+'#');
  const llms = rewriteAttributes(spec,publicUrl)
    .replace(/\]\(([^)]+)\)/g,(_,value)=>`](${publicUrl(value)})`)
    .replace(/ <a name="[\w-]+"><\/a>$/gm,'')
    .replace(/<img[^>]*src="([^"]+)"[^>]*alt="([^"]*)"[^>]*>/g,(_,src,alt)=>`![${alt}](${src})`)
    .replace(/<a href="([^"]+)">([^<]+)<\/a>/g,'[$2]($1)')
    .replace(/<source[^>]*>/g,'').replace(/<\/?(?:figure|figcaption|picture|details|summary|span)[^>]*>/g,'')+'\n';
  const css = styles(base);
  return {assets, llms, html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Open Coasters</title><link rel="alternate" type="text/plain" href="${base}llms.txt"><style>${css}</style></head><body><header><a class="icon" href="${repo}/" aria-label="GitHub" title="GitHub">${githubIcon}</a><button class="toggle" hidden data-toggle type="button" aria-label="Toggle light and dark" title="Toggle light and dark">◐</button></header><main>${body}</main><footer><a href="${base}llms.txt">llms.txt</a><a href="${repo}">github</a><a href="${source}LICENSE">license</a></footer><script>${themeScript}</script><script type="module" src="${base}recipes/controls.js"></script>
<script data-goatcounter="https://dylanebert.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script></body></html>`};
}
