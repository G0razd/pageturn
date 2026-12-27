export interface CjkFont {
  encoding: string;
  collection: "GB1" | "CNS1" | "Japan1" | "Korea1";
}

export function cjkPdfFile({ encoding, collection }: CjkFont, codes: string): Blob {
  const stream = `BT /F1 36 Tf 40 740 Td <${codes}> Tj ET`;
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    "2 0 obj<</Type/Pages/Kids[6 0 R]/Count 1>>endobj",
    `3 0 obj<</Type/Font/Subtype/Type0/BaseFont/Sample/Encoding/${encoding}/DescendantFonts[4 0 R]>>endobj`,
    `4 0 obj<</Type/Font/Subtype/CIDFontType0/BaseFont/Sample/CIDSystemInfo<</Registry(Adobe)/Ordering(${collection})/Supplement 2>>/DW 1000/FontDescriptor 5 0 R>>endobj`,
    "5 0 obj<</Type/FontDescriptor/FontName/Sample/Flags 4/FontBBox[0 -200 1000 900]/ItalicAngle 0/Ascent 880/Descent -120/CapHeight 700/StemV 80>>endobj",
    "6 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents 7 0 R>>endobj",
    `7 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`,
  ];
  return new Blob([`%PDF-1.4\n${objects.join("\n")}\ntrailer<</Size 8/Root 1 0 R>>\n%%EOF`]);
}
