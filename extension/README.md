# frikit for Chrome and Edge

Right-click an image, a link to a PDF, a video, an audio file, selected text or the page itself and open it in a frikit tool. The extension fetches the file from the site you are on and hands it to the frikit tab on the same computer. Nothing is sent anywhere else.

| Right-click on | Menu |
| --- | --- |
| An image | Remove background, Change format, Compress, Extract text, Other tool… |
| A link to a PDF | Compress PDF, Merge with other PDFs, Convert to Word, Edit PDF, Other tool… |
| A link to another file frikit opens | Open in frikit |
| A video | Convert, Convert to MP3, Other tool… |
| An audio file | Convert to MP3, Transcribe, Other tool… |
| Selected text | Count words, Change case, Clean up text |
| The page | Inspect site, SEO preview |

«Other tool…» opens the frikit home page with the file loaded, so it suggests every tool that takes it. If the file is not of a kind the chosen tool takes, the home page opens instead.

## Build

```sh
node scripts/extension.mjs
node scripts/extension.mjs --url http://127.0.0.1:5765
```

The first command builds for `https://frikit.app`; `--url` points the extension at another frikit, such as a local `PORT=5765 node scripts/serve.mjs`. Both write the unpacked extension to `build/extension/` and the store upload to `build/frikit-extension-<version>.zip`.

To try it, open `chrome://extensions` or `edge://extensions`, turn on developer mode and load `build/extension/` with «Load unpacked».

## How the file gets to frikit

1. The click opens a frikit tab at `/?extension=<random token>`.
2. The service worker downloads the file at the same time, up to 512 MB.
3. The content script on the frikit tab asks the service worker for the file with that token, gets it in pieces and posts it to the page with `window.postMessage`, only to the page's own origin.
4. The page checks that the message comes from its own window and origin and has the expected shape, then hands the file to the tool the same way a dropped file arrives. Text and the page address go to the tools that take them.

If the download fails or the file is too large, frikit says so and asks to download the file and drop it in. Without the extension, the token in the address is ignored.

## Permissions

| Permission | Why |
| --- | --- |
| `contextMenus` | Adds the right-click menu. |
| Content script on `https://frikit.app/*` | Only on frikit, to hand the file to the frikit tab. The browser shows it as access to your data on frikit.app. |
| Optional access to the site the file comes from (`https://*/*`, `http://*/*`, asked for one site at a time) | Needed to download a file from another site, as the site's own page did. Asked for the first time you use the menu on a file from that site, and only for that site. Text and the page address need nothing. |

It asks for nothing at install time besides the menu and frikit.app: no access to all sites, no tabs, history, downloads, storage or scripting. Access granted to a site can be removed in the extension's details, under «Site access».

## Privacy

- All code ships inside the extension. It loads no remote code.
- No analytics, no accounts, no tracking.
- The only request it makes is the download of the file you clicked, to the site that serves it. The file stays in memory until the frikit tab takes it and is dropped after five minutes if no tab does.
- Selected text and the page address go straight to the frikit tab.

## Store listing

**Name:** frikit

**Summary**

- es: Clic derecho en una imagen, un PDF, un video o un texto para abrirlo en frikit. Nada sale de tu equipo.
- pt: Clique com o botão direito em uma imagem, PDF, vídeo ou texto para abrir no frikit. Nada sai do seu aparelho.
- en: Right-click an image, PDF, video or text to open it in frikit. Nothing leaves your device.

**Description**

es:

> Abre lo que ves en la web con las herramientas de frikit, sin descargarlo antes.
>
> Clic derecho en una imagen para quitarle el fondo, comprimirla, cambiarle el formato o sacarle el texto. En un enlace a un PDF para comprimirlo, unirlo con otros, pasarlo a Word o editarlo. En un video o un audio para pasarlo a MP3. En un texto para contar palabras o cambiar mayúsculas. En la página para revisar el sitio o ver su vista previa SEO.
>
> Todo corre en tu navegador: el archivo pasa de la página a frikit en tu equipo y no se sube a ningún servidor. Solo pide acceso a un sitio cuando bajas un archivo de ahí, y solo a ese sitio.

pt:

> Abra o que você vê na web com as ferramentas do frikit, sem baixar antes.
>
> Clique com o botão direito em uma imagem para remover o fundo, comprimir, mudar o formato ou extrair o texto. Em um link para um PDF para comprimir, juntar com outros, passar para Word ou editar. Em um vídeo ou áudio para passar para MP3. Em um texto para contar palavras ou mudar maiúsculas. Na página para revisar o site ou ver a prévia de SEO.
>
> Tudo roda no seu navegador: o arquivo passa da página para o frikit no seu aparelho e não é enviado a nenhum servidor. Só pede acesso a um site quando você baixa um arquivo de lá, e só a esse site.

en:

> Open what you see on the web in frikit's tools, without downloading it first.
>
> Right-click an image to remove its background, compress it, change its format or extract its text. A link to a PDF to compress it, merge it with others, convert it to Word or edit it. A video or audio file to convert it to MP3. Selected text to count words or change case. The page to inspect the site or see its SEO preview.
>
> Everything runs in your browser: the file goes from the page to frikit on your device and is not uploaded to any server. It asks for access to a site only when you fetch a file from it, and only to that site.

**Single purpose:** open content from the current page in frikit, a set of tools that run in the browser.

**Permission justifications**

- `contextMenus`: shows the actions when the user right-clicks an image, link, video, audio, selected text or page.
- Host permissions: optional and requested at click time for the one site that serves the file, so the extension can download it and hand it to frikit. The content script only runs on frikit.app to receive it.
- Remote code: none.
- Data use: the extension collects no user data.
