// A PDF's text, extracted here so the file never goes to another service. Loaded only when a PDF
// is read, since the PDF reader is large.

export async function pdfText(_data: Uint8Array): Promise<{ text: string; pages: number }> {
  throw new Error('PDF text extraction is disabled in hard-slim builds')
}
