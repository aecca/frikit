type Credit = { name: string; url: string; license: string; packages?: string[]; vendor?: string[] };

export type CreditGroup = "pdf" | "images" | "media" | "models" | "codes" | "interface";

export const creditGroups: { id: CreditGroup; credits: Credit[] }[] = [
  {
    id: "pdf",
    credits: [
      { name: "pdf-lib", url: "https://pdf-lib.js.org", license: "MIT", packages: ["pdf-lib"] },
      { name: "PDF.js", url: "https://mozilla.github.io/pdf.js/", license: "Apache-2.0", packages: ["pdfjs-dist"] },
      { name: "MuPDF", url: "https://mupdf.com", license: "AGPL-3.0-or-later", packages: ["mupdf"] },
    ],
  },
  {
    id: "images",
    credits: [
      {
        name: "jSquash",
        url: "https://github.com/jamsinclair/jSquash",
        license: "Apache-2.0",
        packages: ["@jsquash/avif", "@jsquash/jpeg", "@jsquash/oxipng", "@jsquash/resize", "@jsquash/webp"],
      },
      { name: "MozJPEG", url: "https://github.com/mozilla/mozjpeg", license: "BSD-3-Clause, IJG" },
      { name: "libwebp", url: "https://chromium.googlesource.com/webm/libwebp", license: "BSD-3-Clause" },
      { name: "libavif", url: "https://github.com/AOMediaCodec/libavif", license: "BSD-2-Clause" },
      { name: "OxiPNG", url: "https://github.com/shssoichiro/oxipng", license: "MIT" },
      {
        name: "libimagequant",
        url: "https://github.com/ImageOptim/libimagequant",
        license: "GPL-3.0-or-later",
        packages: ["@squoosh-kit/imagequant"],
      },
      { name: "heic-to", url: "https://github.com/hoppergee/heic-to", license: "LGPL-3.0", packages: ["heic-to"] },
      { name: "libheif", url: "https://github.com/strukturag/libheif", license: "LGPL-3.0" },
      { name: "libde265", url: "https://github.com/strukturag/libde265", license: "LGPL-3.0" },
    ],
  },
  {
    id: "media",
    credits: [
      {
        name: "Mediabunny",
        url: "https://mediabunny.dev",
        license: "MPL-2.0",
        packages: ["mediabunny", "@mediabunny/aac-encoder", "@mediabunny/mp3-encoder"],
      },
      { name: "LAME", url: "https://lame.sourceforge.io", license: "LGPL-2.0-or-later" },
      { name: "FFmpeg", url: "https://ffmpeg.org", license: "LGPL-2.1-or-later" },
      { name: "gifski", url: "https://gif.ski", license: "AGPL-3.0-or-later", packages: ["gifski-wasm"] },
      { name: "GTCRN", url: "https://github.com/Xiaobin-Rong/gtcrn", license: "MIT", packages: ["@sapphi-red/gtcrn-wasm"] },
    ],
  },
  {
    id: "models",
    credits: [
      {
        name: "ONNX Runtime Web",
        url: "https://onnxruntime.ai",
        license: "MIT",
        packages: ["onnxruntime-web"],
        vendor: ["onnxruntime-web"],
      },
      {
        name: "Transformers.js",
        url: "https://huggingface.co/docs/transformers.js",
        license: "Apache-2.0",
        packages: ["@huggingface/transformers"],
      },
      { name: "eSearch-OCR", url: "https://github.com/xushengfeng/eSearch-OCR", license: "Apache-2.0", packages: ["esearch-ocr"] },
      {
        name: "PaddleOCR",
        url: "https://github.com/PaddlePaddle/PaddleOCR",
        license: "Apache-2.0",
        vendor: ["ppocr-v6-tiny-det", "ppocr-v5-latin-rec"],
      },
      { name: "IS-Net (DIS)", url: "https://github.com/xuebinqin/DIS", license: "Apache-2.0", vendor: ["isnet-general-use-int8"] },
      {
        name: "Whisper",
        url: "https://github.com/openai/whisper",
        license: "MIT",
        vendor: ["whisper-base-timestamped", "whisper-base-timestamped-onnx"],
      },
      {
        name: "Swin2SR",
        url: "https://github.com/mv-lab/swin2sr",
        license: "Apache-2.0",
        vendor: ["swin2sr-lightweight-x2-64", "swin2sr-compressed-sr-x4-48"],
      },
      {
        name: "YuNet",
        url: "https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet",
        license: "MIT",
        vendor: ["face-detection-yunet"],
      },
    ],
  },
  {
    id: "codes",
    credits: [
      { name: "zxing-wasm", url: "https://github.com/Sec-ant/zxing-wasm", license: "MIT", packages: ["zxing-wasm"] },
      { name: "ZXing C++", url: "https://github.com/zxing-cpp/zxing-cpp", license: "Apache-2.0" },
      { name: "node-qrcode", url: "https://github.com/soldair/node-qrcode", license: "MIT", packages: ["qrcode"] },
      { name: "hash-wasm", url: "https://github.com/Daninet/hash-wasm", license: "MIT", packages: ["hash-wasm"] },
      { name: "fflate", url: "https://github.com/101arrowz/fflate", license: "MIT", packages: ["fflate"] },
      { name: "sql.js", url: "https://sql.js.org", license: "MIT", packages: ["sql.js"], vendor: ["sql.js"] },
      { name: "SQLite", url: "https://sqlite.org", license: "Public Domain" },
      { name: "Pele", url: "https://pele.run", license: "MIT", packages: ["pele"] },
      { name: "Mermaid", url: "https://mermaid.js.org", license: "MIT" },
    ],
  },
  {
    id: "interface",
    credits: [
      { name: "React", url: "https://react.dev", license: "MIT", packages: ["react", "react-dom"] },
      { name: "React Router", url: "https://reactrouter.com", license: "MIT", packages: ["react-router"] },
      { name: "UI SDK", url: "https://ui-sdk.dev", license: "Apache-2.0", packages: ["@ui-sdk/core", "@ui-sdk/react"] },
      { name: "shadcn/ui", url: "https://ui.shadcn.com", license: "MIT", packages: ["shadcn", "cn"] },
      {
        name: "Class Variance Authority",
        url: "https://cva.style",
        license: "Apache-2.0",
        packages: ["class-variance-authority"],
      },
      { name: "Tailwind CSS", url: "https://tailwindcss.com", license: "MIT" },
      { name: "tw-animate-css", url: "https://github.com/Wombosvideo/tw-animate-css", license: "MIT", packages: ["tw-animate-css"] },
      { name: "Phosphor Icons", url: "https://phosphoricons.com", license: "MIT" },
      { name: "KaTeX", url: "https://katex.org", license: "MIT", packages: ["katex"] },
      {
        name: "Instrument Sans",
        url: "https://github.com/Instrument/instrument-sans",
        license: "OFL-1.1",
        packages: ["@fontsource-variable/instrument-sans"],
      },
    ],
  },
];
