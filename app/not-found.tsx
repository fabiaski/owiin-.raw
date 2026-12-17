import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[#8F001A] bg-[#540012]/40 p-8 text-center space-y-4">
        <p className="font-mono text-xs text-[#FF6B7A]">404 · owiin.raw</p>
        <h1 className="text-2xl font-bold">Página no encontrada</h1>
        <p className="text-sm text-[#FFE7EA]/75">
          El enlace que buscas no existe o fue movido.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-lg bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
        >
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
