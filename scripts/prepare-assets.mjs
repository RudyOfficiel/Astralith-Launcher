// Prépare les images du lanceur :
// - le fond d'interface en WebP léger ;
// - l'icône source sans coins blancs (PNG transparent) pour `tauri icon` ;
// - la vignette 256 px utilisée dans l'interface.
import sharp from "sharp";

await sharp("public/brand/hero.jpg")
  .webp({ quality: 82, effort: 5 })
  .toFile("public/brand/hero.webp");

const size = 1024;
const mask = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="184" ry="184" fill="#ffffff"/></svg>`,
);
await sharp("src-tauri/icons/source.jpg")
  .resize(size, size)
  .composite([{ input: mask, blend: "dest-in" }])
  .png({ compressionLevel: 9 })
  .toFile("src-tauri/icons/source.png");

await sharp("src-tauri/icons/source.png")
  .resize(256, 256)
  .png()
  .toFile("public/brand/icon.png");

console.log(
  "Images prêtes : public/brand/hero.webp, public/brand/icon.png, src-tauri/icons/source.png",
);
