// Renders the social share image, favicons and app icons from the game's own SVG art.
// Usage: npx vite-node scripts/make-assets.tsx  (needs TTF copies of the fonts in /tmp/fonts, see README)
import { writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { Resvg } from '@resvg/resvg-js';
import { PirateScene } from '../src/components/PirateScene';
import { LogoMark } from '../src/components/Icons';

const fonts = ['/tmp/fonts/pirata-one-latin-400-normal.ttf', '/tmp/fonts/lilita-one-latin-400-normal.ttf', '/tmp/fonts/nunito-latin-800-normal.ttf'];

const sceneHtml = renderToStaticMarkup(<PirateScene position={4} />);
const sceneSvg = sceneHtml.replace(/style="transform:[^"]*"/g, "").match(/<svg[\s\S]*<\/svg>/)![0]
  .replace('<svg', '<svg x="40" y="150" width="620" height="326"');

const logo = renderToStaticMarkup(<LogoMark size={64} />);

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#173b4a"/>
  <circle cx="1060" cy="110" r="190" fill="#218eac" opacity="0.25"/>
  <rect x="34" y="144" width="632" height="338" rx="24" fill="#352c27"/>
  ${sceneSvg}
  <g transform="translate(700 150)">
    <text x="0" y="78" font-family="Pirata One" font-size="112" fill="#ebc467" stroke="#352c27" stroke-width="6" paint-order="stroke">Plankillion</text>
    <text x="4" y="150" font-family="Lilita One" font-size="40" fill="#f6e7c4">Know your history</text>
    <text x="4" y="198" font-family="Lilita One" font-size="40" fill="#f6e7c4">or feed the sharks.</text>
    <text x="4" y="270" font-family="Nunito ExtraBold" font-size="28" fill="#75d1d5">Six guesses. One plank. No mercy.</text>
    <rect x="4" y="300" width="300" height="56" rx="14" fill="#b64d3d" stroke="#352c27" stroke-width="4"/>
    <text x="154" y="338" text-anchor="middle" font-family="Lilita One" font-size="28" fill="#fff">PLAY DAILY</text>
  </g>
  <g transform="translate(40 40) scale(1.2)">${logo.replace(/<svg[^>]*>/, '').replace('</svg>', '')}</g>
  <text x="130" y="100" font-family="Lilita One" font-size="34" fill="#f6e7c4">A daily history guessing game</text>
</svg>`;

function render(svg: string, width: number, out: string) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Nunito ExtraBold' } });
  writeFileSync(out, r.render().asPng());
  console.log('wrote', out);
}

writeFileSync('public/og-image.svg', og);
render(og, 1200, 'public/og-image.png');

const icon = logo.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
writeFileSync('public/favicon.svg', icon);
render(icon, 180, 'public/apple-touch-icon.png');
render(icon, 192, 'public/icon-192.png');
render(icon, 512, 'public/icon-512.png');
render(icon, 32, 'public/favicon-32.png');
