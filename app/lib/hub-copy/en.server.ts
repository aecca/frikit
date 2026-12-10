import type { HubCopy } from "./types";

export const en: HubCopy<"en"> = {
  home: {
    title: "frikit: free online tools that never upload your files",
    description:
      "Free tools that run in your browser: PDF, images, video, audio, text, calculators and Latin American documents. Open source, and nothing gets uploaded.",
  },
  formats: {
    jpg: {
      title: "JPG: convert, compress and edit photos for free",
      description:
        "Free JPG tools: JPG to PDF, PDF to JPG, compress, crop, resize and remove backgrounds. No account needed, and your photos are never uploaded.",
      h1: "JPG photo tools",
      lead: "Turn JPG photos into a PDF, shrink their file size, crop them or remove the background. It all happens in your browser, so your photos aren't uploaded anywhere.",
      faqs: [
        {
          question: "Are my photos uploaded to a server?",
          answer:
            "No. frikit works with your photos inside your browser, so they never leave your device. Once the page is open, it also works offline.",
        },
        {
          question: "How do I turn several JPG photos into one PDF?",
          answer:
            "Open JPG to PDF and drop in your photos. Each photo goes on its own page, and you download a single PDF.",
        },
        {
          question: "How do I shrink a photo's file size without it looking worse?",
          answer:
            "Use Compress images: choose the quality or a max size, like 500 KB, and see how big the file is before you download.",
        },
      ],
    },
    png: {
      title: "PNG: remove backgrounds, convert, compress for free",
      description:
        "Free PNG tools: remove backgrounds, PNG to JPG, compress, SVG to PNG, PDF to PNG and resize. It all runs in your browser, with nothing uploaded.",
      h1: "PNG tools",
      lead: "Remove the background and download a transparent PNG, convert PNG to JPG or WebP, or shrink its file size. No account needed, and your images aren't uploaded.",
      faqs: [
        {
          question: "How do I get a PNG with no background?",
          answer:
            "Open Remove image background and drop in your photo. An AI model erases the background on your device, and you download a transparent PNG.",
        },
        {
          question: "Can I convert a PNG to JPG or WebP?",
          answer:
            "Yes, with Convert images. If the PNG has transparent areas, you pick the background color when you convert it to JPG.",
        },
        {
          question: "Are my images uploaded?",
          answer: "No. Everything happens in your browser, and your images never leave your device.",
        },
      ],
    },
    webp: {
      title: "WebP: convert to JPG or PNG and back",
      description:
        "Convert WebP to JPG or PNG, and JPG or PNG to WebP. You can also compress, crop and resize WebP images. Free, and your files are never uploaded.",
      h1: "WebP tools",
      lead: "Turn WebP images into JPG or PNG to open them in any app, or convert your photos to WebP so your website loads faster.",
      faqs: [
        {
          question: "How do I convert a WebP image to JPG?",
          answer:
            "Open Convert images, drop in your WebP files and choose JPG. You can convert one or many at once and download them as a ZIP.",
        },
        {
          question: "Why use WebP on my website?",
          answer:
            "A photo in WebP is usually quite a bit smaller than in JPG at similar quality, so your page loads faster.",
        },
        {
          question: "Do I lose quality when converting?",
          answer:
            "When you convert to JPG or WebP, you choose the quality. PNG doesn't lose quality, but the file is bigger.",
        },
      ],
    },
    heic: {
      title: "HEIC: convert iPhone photos to JPG for free",
      description:
        "Convert iPhone HEIC photos to JPG, PNG or PDF. You can also compress, crop and remove the background from HEIC photos. Free, no account, no uploads.",
      h1: "iPhone HEIC photos",
      lead: "Turn iPhone HEIC photos into JPG or PDF, compress them or crop them. They open in your browser, with nothing to install or upload.",
      faqs: [
        {
          question: "What is a HEIC file?",
          answer:
            "It's the format the iPhone saves photos in. It takes up little space, but many apps and websites can't open it, so it's worth converting to JPG.",
        },
        {
          question: "Can I convert many HEIC photos at once?",
          answer: "Yes. Open HEIC to JPG, drop in all your photos and download them together as a ZIP.",
        },
        {
          question: "Are my photos uploaded?",
          answer: "No. The photos are converted in your browser and never leave your device.",
        },
      ],
    },
    svg: {
      title: "SVG: convert to PNG and optimize for free",
      description:
        "Convert SVG to PNG, JPG or WebP, optimize its code, and make favicons, QR codes and barcodes in SVG. Free and in your browser, with no file uploads.",
      h1: "SVG tools",
      lead: "Turn an SVG into a high-res PNG, JPG or WebP, clean up its code, or make favicons, QR codes and barcodes in SVG.",
      faqs: [
        {
          question: "How do I convert an SVG to PNG?",
          answer: "Open SVG converter & optimizer, paste or drop in your SVG, pick the scale and download the PNG.",
        },
        {
          question: "What is an SVG?",
          answer:
            "It's an image made of shapes instead of pixels, so it stays sharp at any size. It's ideal for logos, icons and QR codes.",
        },
        {
          question: "Can I download a QR code as SVG?",
          answer: "Yes. In both the QR code generator and the barcode generator, you can download a PNG or an SVG.",
        },
      ],
    },
    mp4: {
      title: "MP4: compress, trim and convert videos for free",
      description:
        "Free MP4 tools: compress, trim, merge and convert videos, video to MP3, video to GIF and transcription. All in your browser.",
      h1: "MP4 video tools",
      lead: "Compress a video to send it on WhatsApp, trim it, pull out the audio as MP3 or turn it into text. All without uploading it anywhere.",
      faqs: [
        {
          question: "How do I make a video smaller for WhatsApp?",
          answer: "Open Compress video, drop in your video and download a smaller version to send on WhatsApp or by email.",
        },
        {
          question: "Can I convert an iPhone MOV video to MP4?",
          answer:
            "Yes, with Video converter. It turns MOV, MKV or WebM videos into MP4 so you can watch them on any device.",
        },
        {
          question: "Does my video get uploaded?",
          answer:
            "No. The video is processed in your browser and never leaves your device. A long video can take longer, depending on how powerful your device is.",
        },
      ],
    },
    mp3: {
      title: "MP3: convert, trim and merge audio for free",
      description:
        "Free MP3 tools: video to MP3, WhatsApp voice notes to MP3, trim, merge, remove noise and transcribe audio to text. No file uploads.",
      h1: "MP3 audio tools",
      lead: "Get the MP3 from a video, convert WhatsApp voice notes to MP3, trim a song or turn audio into text.",
      faqs: [
        {
          question: "How do I convert a WhatsApp voice note to MP3?",
          answer: "Open Audio converter, drop in the voice note and choose MP3.",
        },
        {
          question: "Can I extract the audio from a video?",
          answer: "Yes. Video to MP3 saves your video's audio as MP3, M4A or WAV.",
        },
        {
          question: "How do I turn audio into text?",
          answer:
            "Open Transcribe audio to text. It uses an AI model that runs on your device, and you can copy the text or download SRT and VTT subtitles.",
        },
      ],
    },
    json: {
      title: "JSON: format, validate and convert for free",
      description:
        "Free JSON tools: format and validate, JSON to CSV, CSV to JSON, JSON to YAML or TOML, and decode JWTs. Your data never leaves your device.",
      h1: "JSON tools",
      lead: "Format and validate JSON, turn it into CSV for Excel or into YAML, or see what a JWT says. Your data stays in your browser.",
      faqs: [
        {
          question: "How do I find the error in a JSON file?",
          answer: "Paste your JSON into JSON formatter. If it isn't valid, it tells you which line the error is on.",
        },
        {
          question: "Can I convert JSON to Excel?",
          answer: "Yes, with CSV and JSON converter. It turns your JSON into a CSV that's ready to open in Excel.",
        },
        {
          question: "Is it safe to paste private data?",
          answer: "Yes. Everything is processed in your browser and nothing is sent to a server, not even tokens or keys.",
        },
      ],
    },
    csv: {
      title: "CSV and Excel: open, filter and convert for free",
      description:
        "Open CSV and Excel files in your browser: filter, sort, remove duplicates and export to Excel, CSV or JSON. Free, and your data is never uploaded.",
      h1: "CSV and Excel",
      lead: "Open a CSV or Excel file, filter it, sort it and remove duplicate rows, or turn it into JSON. No need to install Excel, and your data isn't uploaded.",
      faqs: [
        {
          question: "Can I open a CSV without Excel?",
          answer:
            "Yes. The CSV & Excel viewer opens it in your browser so you can filter it, sort it and remove duplicate rows.",
        },
        {
          question: "How do I convert a CSV to JSON?",
          answer: "Open CSV and JSON converter, paste your CSV or choose the file, then copy or download the JSON.",
        },
        {
          question: "Does it work with Excel files?",
          answer: "Yes. It opens XLSX files, even ones with several sheets, and exports them to CSV, Excel or JSON.",
        },
      ],
    },
    qr: {
      title: "QR codes: create and scan QR codes for free",
      description:
        "Create free QR codes for links, Wi-Fi and WhatsApp as PNG or SVG, scan QR codes with your camera or from an image, and make barcodes.",
      h1: "QR codes",
      lead: "Create QR codes for links, Wi-Fi or WhatsApp, scan them with your camera or from a photo, and make barcodes.",
      faqs: [
        {
          question: "Do frikit QR codes expire?",
          answer:
            "No. The QR code stores your link or text inside the code itself, without going through any server, so it works forever.",
        },
        {
          question: "How do I make a QR code for my Wi-Fi?",
          answer:
            "In the QR code generator, choose Wi-Fi, type the network name and password, and download the QR code. Scanning it connects the phone to the network.",
        },
        {
          question: "Can I scan a QR code from a photo?",
          answer: "Yes. The QR code scanner reads QR codes and barcodes with your camera or from an image.",
        },
      ],
    },
    word: {
      title: "Word & DOCX: convert PDF to Word and Word to PDF",
      description:
        "Convert PDF to editable Word (.docx) and Word documents to PDF right in your browser. Also run PDF OCR and edit PDFs with zero uploads.",
      h1: "Word & DOCX documents",
      lead: "Turn any text PDF into an editable Word (.docx) document or convert Word files to A4 PDF locally in your browser with no uploads.",
      faqs: [
        {
          question: "How do I convert a PDF to editable Word?",
          answer: "Open PDF to Word & Word to PDF, drop your PDF file, and download an editable .docx compatible with Word and Google Docs.",
        },
        {
          question: "What if my PDF is a scanned photo?",
          answer: "Run it through Scanned PDF OCR first to recognize the text locally and create a searchable PDF.",
        },
        {
          question: "Are my Word documents uploaded anywhere?",
          answer: "No. Both .docx parsing and PDF conversion happen entirely inside your browser on your own device.",
        },
      ],
    },
  },
  topics: {
    video: {
      title: "Video tools: compress, trim and convert for free",
      description:
        "Free video tools in your browser: compress, trim, merge, convert to MP4, turn into a GIF or MP3, and record your screen. Nothing gets uploaded.",
      h1: "Video tools",
      lead: "Compress a video for WhatsApp, trim it, merge it with others or pull out the audio. It all happens in your browser, so your videos aren't uploaded anywhere.",
      faqs: [
        {
          question: "Can I edit videos without installing anything?",
          answer:
            "Yes. Open the tool you need, drop in your video and download the result. It works in your computer's or phone's browser.",
        },
        {
          question: "How do I combine several videos into one?",
          answer: "Open Merge videos, drop in your files, put them in the order you want and download a single video.",
        },
        {
          question: "Can I record my screen with my voice?",
          answer: "Yes. Screen recorder records the whole screen, a window or a tab, with or without your microphone.",
        },
      ],
    },
    audio: {
      title: "Audio tools: convert, trim and merge audio for free",
      description:
        "Free audio tools: convert to MP3, trim and merge audio, remove background noise, record your voice and turn audio into text. All in your browser.",
      h1: "Audio tools",
      lead: "Turn WhatsApp voice notes into MP3, trim a song, merge several clips or clean up the noise. Your audio never leaves your device.",
      faqs: [
        {
          question: "How do I remove background noise from audio?",
          answer:
            "Open Remove noise from audio and drop in your file. An AI model cleans up the noise on your device, and you download the clean audio.",
        },
        {
          question: "Can I record my voice and download it as MP3?",
          answer: "Yes. Voice recorder uses your device's microphone and saves the recording as MP3 or M4A.",
        },
        {
          question: "Is my audio uploaded?",
          answer: "No. Everything is processed in your browser, and your audio never leaves your device.",
        },
      ],
    },
    excel: {
      title: "Free Excel tools: open, convert to PDF, pull tables",
      description:
        "Open Excel and CSV files without installing anything, save them as PDF, pull tables from a PDF into Excel and turn XML e-invoices into sheets. Free.",
      h1: "Excel tools",
      lead: "Open and filter an Excel file in your browser, save it as a PDF, pull the tables out of a PDF into Excel, or turn your XML invoices into a spreadsheet.",
      faqs: [
        {
          question: "Can I open an Excel file without Excel?",
          answer:
            "Yes. The CSV & Excel viewer opens XLSX files in your browser, even ones with several sheets, so you can filter, sort and export them.",
        },
        {
          question: "How do I convert a PDF bank statement to Excel?",
          answer: "Open PDF to Excel & CSV and drop in your PDF. It finds the tables on each page, and you download an .xlsx or CSV file.",
        },
        {
          question: "How do I convert an Excel file to PDF?",
          answer: "Open Excel to PDF, pick the sheets and the paper size, and download the PDF. It all happens in your browser, so your files never leave your device.",
        },
      ],
    },
    factura: {
      title: "Invoices: view XML e-invoices and make PDF invoices",
      description:
        "Open SUNAT, SAT (CFDI), DIAN, NF-e, SII and SRI XML e-invoices as PDF, make quotes and receipts as PDF, and write amounts in words. Free.",
      h1: "Invoice tools",
      lead: "Open an XML e-invoice and save it as PDF or Excel, make a quote or a receipt as PDF, and write the amount in words.",
      faqs: [
        {
          question: "How do I convert an XML invoice to PDF?",
          answer:
            "Open E-invoice XML viewer and drop in the file. It works with SUNAT, SAT (CFDI), DIAN, NF-e, SII and SRI invoices, and you download a PDF or an Excel file.",
        },
        {
          question: "Can I make an invoice as a PDF?",
          answer:
            "Yes. PDF invoice & quote maker builds quotes, receipts and invoices with your logo and taxes. It doesn't replace your country's official e-invoice.",
        },
        {
          question: "How do I write an amount in words?",
          answer: "Use Number to words: type the amount, pick the currency and copy the text, ready for an invoice or a check.",
        },
      ],
    },
    password: {
      title: "Passwords: make strong passwords and protect PDFs",
      description:
        "Create strong, random passwords, add a password to a PDF or remove one you know. Free and in your browser: nothing is sent over the internet.",
      h1: "Password tools",
      lead: "Generate a strong password of any length, lock a PDF with a password, or remove the password from one of your own PDFs.",
      faqs: [
        {
          question: "Are the passwords I generate saved anywhere?",
          answer: "No. They're created in your browser with a secure random generator and are never sent to or stored on a server.",
        },
        {
          question: "How do I add a password to a PDF?",
          answer: "Open Protect PDF, drop in your file and type the password twice. The PDF you download asks for that password to open.",
        },
        {
          question: "Can I remove the password from a PDF?",
          answer:
            "Yes, if you know it. Unlock PDF removes the password or the copy and print restrictions, and the password never leaves your browser.",
        },
      ],
    },
    whatsapp: {
      title: "WhatsApp tools: links, voice notes to MP3 and more",
      description:
        "Create a direct WhatsApp link and QR code, turn voice notes into MP3 or text, and compress videos before sending them. Free, with no uploads.",
      h1: "WhatsApp tools",
      lead: "Build a wa.me link with a message, turn a voice note into MP3 or text, and shrink a video before you send it.",
      faqs: [
        {
          question: "How do I create a direct link to my WhatsApp?",
          answer:
            "Open WhatsApp link & QR, pick your country and type your number. Add a message if you like. Copy the wa.me link or download the QR code.",
        },
        {
          question: "Can I turn a WhatsApp voice note into text?",
          answer: "Yes. Transcribe audio to text turns voice notes into text with an AI model that runs on your device.",
        },
        {
          question: "How do I send a large video on WhatsApp?",
          answer: "Open Compress video, drop in your video and download a lighter version that sends faster.",
        },
      ],
    },
    "peru-igv": {
      title: "Peru IGV: add or remove 18% and open SUNAT XML",
      description:
        "Add or remove Peru's 18% IGV, open SUNAT XML invoices, price with IGV for your margin and see when your monthly return is due. Free, in your browser.",
      h1: "IGV in Peru",
      lead: "Work out the IGV on a price, make a quote with IGV, open an e-invoice XML and check when your monthly return is due by RUC.",
      faqs: [
        {
          question: "How do I add or remove IGV from an amount?",
          answer:
            "Open the VAT calculator, pick Peru in “Country” and choose “Add IGV” or “Remove IGV”. At 18%, 100 becomes 118, and 118 with IGV leaves 100 before tax.",
        },
        {
          question: "Is Peru's IGV 18% or 16%?",
          answer:
            "The general rate is 18%, and it combines IGV and the Municipal Promotion Tax (IPM). Under Law 32387 the IPM rises half a point a year until it reaches 4% in 2029 and IGV drops by the same amount, so the total stays at 18%.",
        },
        {
          question: "When is my monthly return due?",
          answer:
            "It depends on the last digit of your RUC. Open SUNAT due dates, pick it in “Last digit of your RUC” and see your “Next return”. You can also add the dates to your calendar.",
        },
      ],
    },
    "mexico-iva": {
      title: "Mexico IVA: add or remove 16% and open CFDI",
      description:
        "Add or remove Mexico's 16% IVA, open CFDI XML invoices and turn them into PDF, make quotes with IVA and price for your margin. Free, in your browser.",
      h1: "IVA in Mexico",
      lead:
        "Work out the IVA on a price, open your CFDI and turn it into PDF or Excel, make a quote with IVA and find the price for the margin you want.",
      faqs: [
        {
          question: "How do I add or remove IVA from an amount?",
          answer:
            "Open the VAT calculator, pick Mexico in “Country” and choose “Add IVA” or “Remove IVA”. At 16%, 100 becomes 116, and 116 with IVA leaves 100 before tax.",
        },
        {
          question: "What is Mexico's IVA rate?",
          answer: "The general rate is 16%, set in article 1 of the IVA law. If your sale takes another rate, such as 0%, type it in “Rate”.",
        },
        {
          question: "Can I turn a CFDI into a PDF?",
          answer:
            "Yes. Open the E-invoice XML viewer and drop the XML. It reads CFDI 4.0 and 3.3, including payment CFDI, and you download a PDF or an Excel file. The PDF is a readable copy, not an official document.",
        },
      ],
    },
    "us-visa-photo": {
      title: "US visa photo: 600 × 600 px JPEG up to 240 KB",
      description:
        "Crop your US visa photo to a square, give it a white background and save a 600 × 600 px JPEG up to 240 KB for the DS-160 form. Free, in your browser.",
      h1: "US visa photo",
      lead: "Get the DS-160 digital photo ready: square, in color, on a white background and in a JPEG of up to 240 KB.",
      faqs: [
        {
          question: "What size is the digital visa photo?",
          answer:
            "It's square, from 600 × 600 to 1200 × 1200 px, in color and a JPEG of up to 240 KB. Some embassies accept larger files: check your embassy's page.",
        },
        {
          question: "How do I crop my visa photo?",
          answer:
            "Open Passport and ID photo and pick “US visa and passport” in “Size”. Adjust the crop until the head fills the oval, choose “White” under “Background” and “Just the photo” under “Format”: you get a 600 × 600 px JPEG.",
        },
        {
          question: "What if the photo is over 240 KB?",
          answer:
            "Open Ready to submit and pick “Visa photo (DS-160)” under “Procedure”: the photo comes out square, 600 × 600 px and under 240 KB, compressed no more than 20:1. It doesn't check the background, pose or glasses: that's up to you.",
        },
      ],
    },
  },
  categories: {
    pdf: { title: "PDF: merge, compress and edit PDFs for free", h1: "PDF tools" },
    images: { title: "Images: compress, crop, remove backgrounds for free", h1: "Image tools" },
    media: { title: "Video & audio: compress, trim and convert for free", h1: "Video and audio tools" },
    text: { title: "Text: count words, compare and clean up for free", h1: "Text tools" },
    data: { title: "Data and files: free CSV, Excel, JSON and ZIP tools", h1: "Data and file tools" },
    calculators: { title: "Calculators for percentages, VAT and loans", h1: "Online calculators" },
    documents: { title: "Documents: check RUC, RFC, CURP and make receipts", h1: "Documents and validators" },
    generators: { title: "Generators for QR codes, barcodes and passwords", h1: "Online generators" },
    dev: { title: "Developer tools: JSON, JWT, Base64", h1: "Developer tools" },
  },
};
