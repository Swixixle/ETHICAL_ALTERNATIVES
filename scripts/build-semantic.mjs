// Build a fixed zero-shot vocabulary with the CLIP text tower. Only the image
// encoder, a small cosine index and WASM runtime ship to browsers.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Tokenizer } from '@huggingface/tokenizers';
import * as ort from 'onnxruntime-node';
import { embeddingSize, imageSize, unit } from '../client/src/utils/semanticScores.js';

const out = process.argv[2] || 'client/public/vision/clip-v1';
const revision = '6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d';
const root = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/' + revision + '/';
async function download(file, digest) {
  const r = await fetch(root + file, {signal: AbortSignal.timeout(90000)});
  if (!r.ok) throw new Error('CLIP ' + file + ' HTTP ' + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!digest) return JSON.parse(new TextDecoder().decode(bytes));
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw new Error('CLIP checksum failed: ' + file);
  return bytes;
}

// A brand label is a visual search candidate, never an ownership claim.
const groups = {
  sportswear: 'Nike|Jordan|Adidas|Reebok|Under Armour|Puma|Lululemon|Fila|New Balance|Asics|Skechers|Brooks|Hoka|On Running|Mizuno|Converse|Vans|Champion|Gymshark|Starter',
  clothing: "Patagonia|The North Face|Columbia|Carhartt|Dickies|Levi's|Wrangler|Gap|Old Navy|H&M|Zara|Uniqlo|Hollister|Abercrombie & Fitch|Ralph Lauren|Tommy Hilfiger|Lacoste|Calvin Klein|Supreme|Stussy|Oakley|Timberland|UGG|Crocs|Birkenstock|Dr. Martens|Hanes|Fruit of the Loom|American Eagle|Eddie Bauer|L.L.Bean|Arc'teryx",
  fashion: 'Gucci|Prada|Louis Vuitton|Chanel|Dior|Versace|Coach|Michael Kors|Hermès|Burberry|Tiffany & Co.|Rolex|Ray-Ban|Kate Spade|Fendi|Balenciaga',
  electronics: 'Apple|Samsung|Microsoft|Google|Dell|HP|Lenovo|Asus|Acer|Logitech|Razer|Motorola|Sony|Beats|Bose|JBL|Canon|Nikon|Fujifilm|Kodak|GoPro|Panasonic|LG|Philips|Intel|NVIDIA|AMD|Xiaomi|Huawei|OnePlus|Garmin|Fitbit|Nintendo|PlayStation|Xbox',
  beverage: 'Coca-Cola|Pepsi|Dr Pepper|Sprite|7UP|Mountain Dew|Fanta|Red Bull|Monster Energy|Gatorade|Powerade|Prime Hydration|Liquid Death|LaCroix|Evian|Fiji Water|Dasani|Aquafina|Arizona Iced Tea|Snapple|Tropicana|Minute Maid|Ocean Spray|Capri Sun|Kool-Aid|Keurig|Nespresso|Folgers',
  food: "Kellogg's|Cheerios|Quaker|General Mills|Kraft|Heinz|Campbell's|Nestlé|Hershey's|M&M's|Reese's|Snickers|KitKat|Twix|Skittles|Haribo|Oreo|Goldfish|Cheetos|Doritos|Lay's|Ruffles|Fritos|Pringles|Tostitos|Takis|Cheez-It|Ritz|Planters|Nutella|Jif|Skippy|Ben & Jerry's|Häagen-Dazs|Chobani|Oatly|Silk|Tyson|Oscar Mayer|KIND|Clif Bar",
  restaurant: "McDonald's|Burger King|Wendy's|KFC|Chick-fil-A|Taco Bell|Subway|Domino's|Pizza Hut|Papa John's|Chipotle|Panera Bread|Starbucks|Dunkin'|Tim Hortons|Popeyes|Dairy Queen|In-N-Out Burger|Arby's|Five Guys|Sonic Drive-In|Panda Express",
  retail: "Walmart|Target|Amazon|Costco|Kirkland Signature|Kroger|Aldi|Whole Foods Market|Trader Joe's|Publix|Safeway|Meijer|Sam's Club|Great Value|CVS|Walgreens|Best Buy|IKEA|Home Depot|Lowe's|7-Eleven|Shell|BP|Chevron|Exxon|Mobil|Speedway",
  household: 'Tide|Dawn|Gain|Downy|Clorox|Lysol|Bounty|Charmin|Kleenex|Pampers|Huggies|Duracell|Energizer|3M|Scotch|Dyson|KitchenAid|Stanley|YETI|Hydro Flask|Coleman|DeWalt|Milwaukee|Makita|Ryobi|Black & Decker|Bosch',
  toiletries: "Dove|Colgate|Crest|Oral-B|Gillette|Old Spice|Axe|Nivea|Vaseline|CeraVe|Neutrogena|Aveeno|L'Oréal|Maybelline|Garnier|Pantene|Head & Shoulders|Burt's Bees|Bath & Body Works",
  automotive: 'Ford|Chevrolet|Jeep|Dodge|Ram|Chrysler|Cadillac|GMC|Buick|Toyota|Honda|Nissan|Mazda|Lexus|Subaru|Hyundai|Kia|BMW|Mercedes-Benz|Audi|Volkswagen|Porsche|Volvo|Tesla|Harley-Davidson',
  toys: 'LEGO|Barbie|Disney|Hot Wheels|Mattel|Hasbro|Fisher-Price|Pokémon'
};
const prompts = [];
for (const [kind, list] of Object.entries(groups)) {
  for (const brand of list.split('|')) {
    prompts.push([brand, 'the ' + brand + ' logo', 'a photo of the ' + brand + ' ' + kind + ' brand on a product']);
  }
}
const brands = prompts.length;
if (new Set(prompts.map(p => p[0])).size !== brands) throw new Error('Repeated brand');
for (const item of [
  'a blank background', 'plain unbranded clothes', 'a generic pattern on fabric', 'a person',
  'ordinary writing on a sign', 'a barcode and nutrition facts', 'an unbranded shopping bag',
  'a room with furniture', 'food on a plate', 'an unbranded drink bottle', 'an unknown logo',
  'a plain geometric shape', 'a sticker with a drawing', 'a shelf of assorted products',
  ...Object.keys(groups).map(kind => 'a photo of generic ' + kind)
]) prompts.push([null, item, item]);

// Score the object independently of the brand. A familiar bag or shoe can
// be recognized even if its maker is unknown.
const itemStart = prompts.length;
const itemGroups = [
  'sweatshirt|hoodie|T-shirt|button-up shirt|polo shirt|sports jersey|sweater|cardigan|tank top|blouse|sports bra|jacket|blazer|winter coat|vest|dress|skirt|jeans|trousers|leggings|shorts|socks|swimsuit|scarf|gloves|necktie|belt|baseball cap|beanie|sun hat',
  'sneakers|boots|high heels|sandals|loafers|slippers|sunglasses|eyeglasses|watch|necklace|bracelet|ring|earrings',
  'shopping bag|handbag|backpack|duffel bag|suitcase|wallet|fanny pack|lunch box|umbrella|gift box|cardboard box|shipping envelope',
  'smartphone|tablet computer|laptop|computer monitor|computer keyboard|computer mouse|camera|headphones|earbuds|speaker|game controller|television|remote control|phone charger|power cable|battery|printer',
  'coffee cup|mug|drinking glass|water bottle|soda can|beverage bottle|milk carton|bag of chips|cereal box|chocolate bar|candy|jar of food|can of food|yogurt container|coffee bag|pizza box|takeout container|bread|fruit|vegetable|burger|sandwich',
  'shampoo bottle|lotion|perfume|lipstick|mascara|deodorant|toothbrush|toothpaste|razor|soap|detergent|spray bottle|tissue box|toilet paper|paper towels|diapers|medicine bottle|bandages|face mask',
  'plate|bowl|fork|spoon|kitchen knife|frying pan|cooking pot|kettle|coffee maker|blender|toaster|microwave|refrigerator|vacuum cleaner|fan|chair|table|sofa|lamp|pillow|blanket|towel|plant pot|vase|candle|picture frame',
  'book|notebook|pen|pencil|scissors|stuffed toy|doll|toy car|building blocks|board game|ball|tennis racket|bicycle|skateboard|helmet|guitar|drill|hammer|screwdriver|wrench|keys|car|pet food bag'
];
for (const group of itemGroups) for (const item of group.split('|')) {
  const noun = item === 'shopping bag' ? 'shopping bag or canvas tote bag with handles' : item;
  prompts.push([item, 'a photo of the ' + noun, 'a product photo of ' + noun + ' on a plain background']);
}
for (const negative of ['an unknown object', 'a logo', 'text', 'a face', 'a piece of fabric', 'a group of objects', 'a blank image']) {
  prompts.push([null, negative, 'a photo of ' + negative]);
}

const [textBytes, imageBytes, tokenizerJson, tokenizerConfig] = await Promise.all([
  download('onnx/text_model_quantized.onnx', '73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'),
  download('onnx/vision_model_quantized.onnx', '583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299'),
  download('tokenizer.json'), download('tokenizer_config.json')
]);
const tokenizer = new Tokenizer(tokenizerJson, tokenizerConfig);
const options = {intraOpNumThreads: 2, interOpNumThreads: 1};
const text = await ort.InferenceSession.create(textBytes, options);
const index = new Float32Array(prompts.length * embeddingSize);
for (let start = 0; start < prompts.length; start += 8) {
  const rows = prompts.slice(start, start + 8).flatMap(p => p.slice(1).map(prompt => {
    const {ids} = tokenizer.encode(prompt.toLowerCase(), {add_special_tokens: true});
    if (ids[0] !== 49406 || ids.at(-1) !== 49407 || ids.length > 77) throw new Error('Invalid CLIP tokens');
    return ids;
  }));
  const width = Math.max(...rows.map(row => row.length));
  const tensor = f => new ort.Tensor('int64', BigInt64Array.from(
    rows.flatMap(row => Array.from({length: width}, (_, j) => BigInt(f(row, j))))
  ), [rows.length, width]);
  const feeds = {input_ids: tensor((row, j) => row[j] ?? 0)};
  if (text.inputNames.includes('attention_mask')) feeds.attention_mask = tensor((row,j) => Number(j < row.length));
  const {text_embeds} = await text.run(feeds, ['text_embeds']);
  const get = i => unit(text_embeds.data.subarray(i * embeddingSize, (i + 1) * embeddingSize));
  for (let i = 0; i < rows.length; i += 2) {
    const a = get(i), b = get(i+1);
    index.set(unit(a.map((x, j) => x + b[j])), (start + i/2) * embeddingSize);
  }
}
await text.release();
// Smoke-test image inference before publishing the manifest. No user images
// or network requests are involved in running either tower.
const vision = await ort.InferenceSession.create(imageBytes, options);
const pixel_values = new ort.Tensor('float32', new Float32Array(imageSize * imageSize * 3), [1, 3, imageSize, imageSize]);
unit((await vision.run({pixel_values}, ['image_embeds'])).image_embeds.data);
await vision.release();
await mkdir(out, {recursive: true});
const dist = fileURLToPath(new URL('../node_modules/onnxruntime-web/dist/', import.meta.url));
for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await copyFile(join(dist, file), join(out, file));
}
await writeFile(join(out, 'vision.onnx'), imageBytes);
await writeFile(join(out, 'labels.bin'), index.subarray(0,itemStart*embeddingSize));
await writeFile(join(out, 'items.bin'), index.subarray(itemStart*embeddingSize));
await writeFile(join(out, 'LICENSE.txt'), `OpenAI CLIP, Q8 conversion by Xenova
https://huggingface.co/Xenova/clip-vit-base-patch32/tree/${revision}
Copyright (c) 2021 OpenAI
ONNX Runtime Web, https://github.com/microsoft/onnxruntime
Copyright (c) Microsoft Corporation. All rights reserved.

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`);
await writeFile(join(out, 'manifest.json'), JSON.stringify({
  version: 1, bytes: imageBytes.byteLength, revision, brands, labels: prompts.slice(0,itemStart).map(p => p[0]),
  items: prompts.slice(itemStart).map(p => p[0])
}));
console.log('On-device CLIP ready:', brands, 'brand candidates');
