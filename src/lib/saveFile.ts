import { isNative } from './platform'

/** In the app a report goes to Android's share sheet; on the website it downloads. */
export const SAVE_IS_SHARE = isNative
export const SAVE_PDF_LABEL = isNative ? 'Share PDF' : 'Download PDF'

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/**
 * Saves a generated file. In the Android app it is written to the app's cache and handed to the
 * share sheet (Drive, WhatsApp, Files, print…); in a browser it downloads.
 * Resolves to false if the person closed the share sheet.
 */
export async function saveFile(blob: Blob, fileName: string): Promise<boolean> {
  if (isNative) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ])
    const { uri } = await Filesystem.writeFile({
      path: `reports/${fileName}`,
      data: await blobToBase64(blob),
      directory: Directory.Cache,
      recursive: true,
    })
    try {
      await Share.share({ title: fileName, files: [uri], dialogTitle: 'Share your report' })
      return true
    } catch (err) {
      if (/cancel/i.test(String((err as Error)?.message ?? err))) return false
      throw err
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return true
}
