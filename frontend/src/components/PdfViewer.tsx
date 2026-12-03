export default function PdfViewer({ src, title }: { src: string; title: string }) {
  return (
    <div className="pdf-viewer">
      <iframe src={src} title={title} />
      <p className="pdf-fallback">
        Documentul nu se afiseaza?{' '}
        <a href={src} target="_blank" rel="noreferrer">
          Deschide-l intr-un tab nou
        </a>
        .
      </p>
    </div>
  )
}
